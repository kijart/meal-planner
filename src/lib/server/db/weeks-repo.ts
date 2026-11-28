import type { DatabaseSync } from 'node:sqlite';
import { addDays } from '../../core/dates';
import type { WeekPlan } from '../../core/types';

export interface MealieRefs {
	planEntryIds: string[];
	shoppingListIds: string[];
}
export interface StoredWeek {
	weekStart: string;
	plan: WeekPlan;
	cookDouble: string[];
	mealie: MealieRefs | null;
	confirmedAt: string | null;
}

interface WeekRow {
	week_start: string;
	plan_json: string;
	cook_double_json: string;
	mealie_json: string | null;
	confirmed_at: string | null;
}

function toWeek(r: WeekRow): StoredWeek {
	return {
		weekStart: r.week_start,
		plan: JSON.parse(r.plan_json) as WeekPlan,
		cookDouble: JSON.parse(r.cook_double_json) as string[],
		mealie: r.mealie_json === null ? null : (JSON.parse(r.mealie_json) as MealieRefs),
		confirmedAt: r.confirmed_at
	};
}

export function getWeek(db: DatabaseSync, weekStart: string): StoredWeek | null {
	const row = db.prepare('SELECT * FROM weeks WHERE week_start = ?').get(weekStart) as
		WeekRow | undefined;
	return row ? toWeek(row) : null;
}

export function listWeeks(db: DatabaseSync): StoredWeek[] {
	const rows = db.prepare('SELECT * FROM weeks ORDER BY week_start').all() as unknown as WeekRow[];
	return rows.map(toWeek);
}

/** A batch week that started in the last seven days: the week being cooked may still need it. */
export function hasRecentBatchWeek(db: DatabaseSync, today: string): boolean {
	return (
		db
			.prepare(
				`SELECT 1 FROM weeks WHERE week_start > ? AND week_start <= ?
				 AND json_extract(plan_json, '$.mode') = 'batch' LIMIT 1`
			)
			.get(addDays(today, -7), today) !== undefined
	);
}

export function deleteAllWeeks(db: DatabaseSync): void {
	db.prepare('DELETE FROM weeks').run();
}

// Editing unconfirms the week but keeps its Mealie refs so the next confirmation can replace them.
export function saveDraft(db: DatabaseSync, w: Omit<StoredWeek, 'mealie' | 'confirmedAt'>): void {
	db.prepare(
		`INSERT INTO weeks (week_start, plan_json, cook_double_json) VALUES (?, ?, ?)
		 ON CONFLICT (week_start) DO UPDATE SET
		   plan_json = excluded.plan_json, cook_double_json = excluded.cook_double_json,
		   confirmed_at = NULL`
	).run(w.weekStart, JSON.stringify(w.plan), JSON.stringify(w.cookDouble));
}

export function markUnconfirmed(db: DatabaseSync, weekStart: string): void {
	db.prepare('UPDATE weeks SET confirmed_at = NULL WHERE week_start = ?').run(weekStart);
}

export function markConfirmed(
	db: DatabaseSync,
	weekStart: string,
	refs: MealieRefs,
	confirmedAt: string
): void {
	db.prepare('UPDATE weeks SET mealie_json = ?, confirmed_at = ? WHERE week_start = ?').run(
		JSON.stringify(refs),
		confirmedAt,
		weekStart
	);
}

// Includes a confirmed week starting a few days later: after a change of main day the two overlap.
export function recentRecipeIds(db: DatabaseSync, weekStart: string, weeks: number): Set<string> {
	const rows = db
		.prepare(
			`SELECT plan_json FROM weeks
			 WHERE confirmed_at IS NOT NULL AND week_start >= ? AND week_start < ? AND week_start != ?`
		)
		.all(addDays(weekStart, -7 * weeks), addDays(weekStart, 7), weekStart) as {
		plan_json: string;
	}[];
	const ids = new Set<string>();
	for (const r of rows) {
		for (const s of (JSON.parse(r.plan_json) as WeekPlan).slots) ids.add(s.recipeId);
	}
	return ids;
}
