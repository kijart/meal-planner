import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { DEFAULT_CONFIG, LANGUAGES, LEGACY_SLOTS, REQUIREMENT_TAGS } from '../../core/types';
import type { HouseholdConfig, MealTime, Slot, Weekday } from '../../core/types';

const allDistinct = (keys: string[]) => new Set(keys).size === keys.length;
export const DUPLICATE_TAG = 'Hay etiquetas repetidas en el reparto';
export const DUPLICATE_SLOT = 'Comida repetida';
export const NO_MEALS = 'Marca al menos una comida';

export const householdConfigSchema = z
	.object({
		language: z.enum(LANGUAGES),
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
		plannedMeals: z
			.array(
				z.object({
					weekday: z.number().int().min(0).max(6),
					meal: z.enum(['lunch', 'dinner'])
				})
			)
			.min(1, { message: NO_MEALS })
			.refine((ms) => allDistinct(ms.map((m) => `${m.weekday}-${m.meal}`)), {
				message: DUPLICATE_SLOT
			}),
		mainSessionDay: z.number().int().min(0).max(6),
		secondSessionDay: z.number().int().min(0).max(6).nullable(),
		varietyWeeks: z.number().int().min(0),
		favoriteWeight: z.number().positive(),
		repeatWeight: z.number().positive(),
		requirements: z
			.array(z.enum(REQUIREMENT_TAGS))
			.refine(allDistinct)
			.default([...DEFAULT_CONFIG.requirements])
	})
	.refine((c) => c.secondSessionDay !== c.mainSessionDay, {
		message: 'La segunda sesión no puede ser el día de la principal',
		path: ['secondSessionDay']
	})
	.superRefine((c, ctx) => {
		if (c.quotas.reduce((sum, q) => sum + q.count, 0) !== c.plannedMeals.length) {
			ctx.addIssue({
				code: 'custom',
				message: `Las cuotas deben sumar ${c.plannedMeals.length}`,
				path: ['quotas']
			});
		}
	});

interface LegacyConfig {
	freeSlots?: Slot[];
	midweekSessionDay?: Weekday;
}

// Configs saved before planned meals existed: the old 9 meals minus free slots, Sunday main day.
export function upgradeConfig(raw: unknown): unknown {
	if (typeof raw !== 'object' || raw === null) return raw;
	if (!('freeSlots' in raw) && !('midweekSessionDay' in raw)) return raw;
	const { freeSlots = [], midweekSessionDay = 3, ...rest } = raw as LegacyConfig;
	const plannedMeals: MealTime[] = LEGACY_SLOTS.filter(
		(s) => !freeSlots.some((f) => f.day === s.day && f.meal === s.meal)
	).map((s) => ({ weekday: s.day, meal: s.meal }));
	return { ...rest, plannedMeals, mainSessionDay: 0, secondSessionDay: midweekSessionDay };
}

export function getConfig(db: DatabaseSync): HouseholdConfig {
	const row = db.prepare('SELECT json FROM config WHERE id = 1').get() as
		{ json: string } | undefined;
	if (!row) return DEFAULT_CONFIG;
	// Configs saved before requirements existed keep the original apto-bebe rule.
	const stored = upgradeConfig(JSON.parse(row.json)) as HouseholdConfig;
	return {
		...stored,
		language: stored.language ?? 'es',
		requirements: stored.requirements ?? DEFAULT_CONFIG.requirements
	};
}

export function deleteConfig(db: DatabaseSync): void {
	db.prepare('DELETE FROM config').run();
}

export function saveConfig(db: DatabaseSync, c: HouseholdConfig): void {
	const valid = householdConfigSchema.parse(c);
	db.prepare(
		'INSERT INTO config (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json'
	).run(JSON.stringify(valid));
}
