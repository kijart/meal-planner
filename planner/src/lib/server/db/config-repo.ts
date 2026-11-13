import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { ALL_SLOTS, DEFAULT_CONFIG } from '../../core/types';
import type { HouseholdConfig } from '../../core/types';

const TOTAL_SLOTS = ALL_SLOTS.length; // 9

const isPlannerSlot = (s: { day: number; meal: string }) =>
	ALL_SLOTS.some((a) => a.day === s.day && a.meal === s.meal);

export const householdConfigSchema = z
	.object({
		members: z
			.array(z.object({ name: z.string().trim().min(1), factor: z.number().positive() }))
			.min(1),
		quotas: z.array(
			z.object({
				tag: z.enum(['legumbre', 'pescado', 'pescado-azul', 'huevo', 'carne', 'carne-blanca']),
				count: z.number().int().min(0)
			})
		),
		freeSlots: z.array(
			z
				.object({ day: z.number().int().min(0).max(6), meal: z.enum(['lunch', 'dinner']) })
				.refine(isPlannerSlot, { message: 'Hueco no válido' })
		),
		varietyWeeks: z.number().int().min(0),
		favoriteWeight: z.number().positive(),
		repeatWeight: z.number().positive(),
		midweekSessionDay: z.number().int().min(1).max(5)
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
	return row ? (JSON.parse(row.json) as HouseholdConfig) : DEFAULT_CONFIG;
}

/** Validates and stores the config. Throws a ZodError when invalid. */
export function saveConfig(db: DatabaseSync, c: HouseholdConfig): void {
	const valid = householdConfigSchema.parse(c);
	db.prepare(
		'INSERT INTO config (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json'
	).run(JSON.stringify(valid));
}
