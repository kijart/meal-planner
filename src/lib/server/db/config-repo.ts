import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
	COOKING_MODES,
	DEFAULT_CONFIG,
	LANGUAGES,
	PROTEIN_TAGS,
	REQUIREMENT_TAGS,
	TAG_CONCEPTS
} from '../../core/types';
import type { HouseholdConfig } from '../../core/types';

const allDistinct = (keys: string[]) => new Set(keys).size === keys.length;
// Validation messages are keys of the `errors` dictionary, translated where they are shown.
export const DUPLICATE_TAG = 'duplicateTag';
export const DUPLICATE_SLOT = 'duplicateSlot';
export const NO_MEALS = 'noMeals';

export const householdConfigSchema = z
	.object({
		language: z.enum(LANGUAGES),
		cookingMode: z.enum(COOKING_MODES),
		mealie: z.object({
			mainCategory: z.string().nullable(),
			tags: z.object(
				Object.fromEntries(TAG_CONCEPTS.map((c) => [c, z.string().nullable()])) as Record<
					(typeof TAG_CONCEPTS)[number],
					z.ZodNullable<z.ZodString>
				>
			)
		}),
		members: z
			.array(z.object({ name: z.string().trim().min(1), factor: z.number().positive() }))
			.min(1),
		// Duplicates would render as duplicate Svelte keys (a 500), so they are rejected here.
		quotas: z
			.array(
				z.object({
					tag: z.enum(PROTEIN_TAGS),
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
		requirements: z.array(z.enum(REQUIREMENT_TAGS)).refine(allDistinct)
	})
	// Day to day hides the second session day and keeps it as stored, whatever the first day is.
	.refine((c) => c.cookingMode === 'daily' || c.secondSessionDay !== c.mainSessionDay, {
		message: 'sameSessionDay',
		path: ['secondSessionDay']
	})
	.superRefine((c, ctx) => {
		if (c.quotas.reduce((sum, q) => sum + q.count, 0) !== c.plannedMeals.length) {
			ctx.addIssue({
				code: 'custom',
				message: 'quotasSum',
				path: ['quotas']
			});
		}
	});

export function getConfig(db: DatabaseSync): HouseholdConfig {
	const row = db.prepare('SELECT json FROM config WHERE id = 1').get() as
		{ json: string } | undefined;
	return row ? (JSON.parse(row.json) as HouseholdConfig) : DEFAULT_CONFIG;
}

export function saveConfig(db: DatabaseSync, c: HouseholdConfig): void {
	const valid = householdConfigSchema.parse(c);
	db.prepare(
		'INSERT INTO config (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json'
	).run(JSON.stringify(valid));
}
