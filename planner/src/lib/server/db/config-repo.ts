import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { ALL_SLOTS, DEFAULT_CONFIG, REQUIREMENT_TAGS } from '../../core/types';
import type { HouseholdConfig } from '../../core/types';

const TOTAL_SLOTS = ALL_SLOTS.length;

const isPlannerSlot = (s: { day: number; meal: string }) =>
	ALL_SLOTS.some((a) => a.day === s.day && a.meal === s.meal);

const allDistinct = (keys: string[]) => new Set(keys).size === keys.length;
export const DUPLICATE_TAG = 'Hay etiquetas repetidas en el reparto';
export const DUPLICATE_SLOT = 'Hueco repetido';

export const householdConfigSchema = z
	.object({
		members: z
			.array(z.object({ name: z.string().trim().min(1), factor: z.number().positive() }))
			.min(1),
		// Duplicates would render as duplicate Svelte keys (a 500), so they are rejected here.
		quotas: z
			.array(
				z.object({
					tag: z.enum(['legumbre', 'pescado', 'pescado-azul', 'huevo', 'carne', 'carne-blanca']),
					count: z.number().int().min(0)
				})
			)
			.refine((qs) => allDistinct(qs.map((q) => q.tag)), { message: DUPLICATE_TAG }),
		freeSlots: z
			.array(
				z
					.object({ day: z.number().int().min(0).max(6), meal: z.enum(['lunch', 'dinner']) })
					.refine(isPlannerSlot, { message: 'Hueco no válido' })
			)
			.refine((ss) => allDistinct(ss.map((s) => `${s.day}-${s.meal}`)), {
				message: DUPLICATE_SLOT
			}),
		varietyWeeks: z.number().int().min(0),
		favoriteWeight: z.number().positive(),
		repeatWeight: z.number().positive(),
		midweekSessionDay: z.number().int().min(1).max(5),
		requirements: z
			.array(z.enum(REQUIREMENT_TAGS))
			.refine(allDistinct)
			.default([...DEFAULT_CONFIG.requirements])
	})
	.refine(
		(c) => c.quotas.reduce((sum, q) => sum + q.count, 0) + c.freeSlots.length === TOTAL_SLOTS,
		{
			message: `Las cuotas más los huecos libres deben sumar ${TOTAL_SLOTS}`,
			path: ['quotas']
		}
	);

export function getConfig(db: DatabaseSync): HouseholdConfig {
	const row = db.prepare('SELECT json FROM config WHERE id = 1').get() as
		{ json: string } | undefined;
	if (!row) return DEFAULT_CONFIG;
	// Configs saved before requirements existed keep the original apto-bebe rule.
	const stored = JSON.parse(row.json) as HouseholdConfig;
	return { ...stored, requirements: stored.requirements ?? DEFAULT_CONFIG.requirements };
}

export function saveConfig(db: DatabaseSync, c: HouseholdConfig): void {
	const valid = householdConfigSchema.parse(c);
	db.prepare(
		'INSERT INTO config (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json'
	).run(JSON.stringify(valid));
}
