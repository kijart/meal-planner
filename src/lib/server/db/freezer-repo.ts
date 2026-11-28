import type { DatabaseSync } from 'node:sqlite';
import { slotDate } from '../../core/dates';
import { round2 } from '../../core/portions';
import type { Day, FreezerItem, Meal } from '../../core/types';

interface FreezerRow {
	id: number;
	recipe_id: string;
	recipe_name: string;
	portions: number;
	frozen_on: string;
	best_before: string;
	reserved_week: string | null;
	reserved_day: number | null;
	reserved_meal: string | null;
}

function toItem(r: FreezerRow): FreezerItem {
	return {
		id: r.id,
		recipeId: r.recipe_id,
		recipeName: r.recipe_name,
		portions: r.portions,
		frozenOn: r.frozen_on,
		bestBefore: r.best_before,
		reservedFor:
			r.reserved_week === null
				? null
				: {
						weekStart: r.reserved_week,
						slot: { day: r.reserved_day as Day, meal: r.reserved_meal as Meal }
					}
	};
}

// Items reserved for a slot before `today` were eaten: consume one household portion first.
export function listFreezer(db: DatabaseSync, today: string, factor: number): FreezerItem[] {
	const reserved = db
		.prepare('SELECT * FROM freezer_items WHERE reserved_week IS NOT NULL')
		.all() as unknown as FreezerRow[];
	const del = db.prepare('DELETE FROM freezer_items WHERE id = ?');
	const consume = db.prepare(
		`UPDATE freezer_items
		 SET portions = ?, reserved_week = NULL, reserved_day = NULL, reserved_meal = NULL
		 WHERE id = ?`
	);
	for (const item of reserved.map(toItem)) {
		const r = item.reservedFor!;
		if (slotDate(r.weekStart, r.slot) >= today) continue;
		const left = round2(item.portions - factor);
		if (left < 0.01) del.run(item.id);
		else consume.run(left, item.id);
	}
	const rows = db
		.prepare('SELECT * FROM freezer_items ORDER BY best_before, id')
		.all() as unknown as FreezerRow[];
	return rows.map(toItem);
}

/** Adds an item. `createdByWeek` marks items a week confirmation created, so re-confirming can replace them. */
export function addFreezerItem(
	db: DatabaseSync,
	i: Omit<FreezerItem, 'id'>,
	createdByWeek: string | null = null
): number {
	const r = i.reservedFor;
	const res = db
		.prepare(
			`INSERT INTO freezer_items (recipe_id, recipe_name, portions, frozen_on, best_before,
			   reserved_week, reserved_day, reserved_meal, created_by_week)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			i.recipeId,
			i.recipeName,
			i.portions,
			i.frozenOn,
			i.bestBefore,
			r?.weekStart ?? null,
			r?.slot.day ?? null,
			r?.slot.meal ?? null,
			createdByWeek
		);
	return Number(res.lastInsertRowid);
}

export function getPortions(db: DatabaseSync, id: number): number | null {
	const row = db.prepare('SELECT portions FROM freezer_items WHERE id = ?').get(id) as
		{ portions: number } | undefined;
	return row ? row.portions : null;
}

export function updatePortions(db: DatabaseSync, id: number, portions: number): void {
	if (portions <= 0) removeFreezerItem(db, id);
	else db.prepare('UPDATE freezer_items SET portions = ? WHERE id = ?').run(portions, id);
}

export function removeFreezerItem(db: DatabaseSync, id: number): void {
	db.prepare('DELETE FROM freezer_items WHERE id = ?').run(id);
}

export function countFreezerItems(db: DatabaseSync): number {
	return (db.prepare('SELECT COUNT(*) AS n FROM freezer_items').get() as { n: number }).n;
}

export function deleteAllFreezerItems(db: DatabaseSync): void {
	db.prepare('DELETE FROM freezer_items').run();
}

/** Frees every item from the weeks. Items of sessions after `today` were never cooked: they go. */
export function releaseAllReservations(db: DatabaseSync, today: string): void {
	db.prepare('DELETE FROM freezer_items WHERE created_by_week IS NOT NULL AND frozen_on > ?').run(
		today
	);
	db.prepare(
		`UPDATE freezer_items SET reserved_week = NULL, reserved_day = NULL, reserved_meal = NULL,
		   created_by_week = NULL`
	).run();
}

// Returns the recipe ids of created items kept because another week reserves them.
export function releaseWeek(db: DatabaseSync, weekStart: string): Set<string> {
	db.prepare(
		`DELETE FROM freezer_items
		 WHERE created_by_week = ? AND (reserved_week IS NULL OR reserved_week = ?)`
	).run(weekStart, weekStart);
	db.prepare(
		`UPDATE freezer_items SET reserved_week = NULL, reserved_day = NULL, reserved_meal = NULL
		 WHERE reserved_week = ?`
	).run(weekStart);
	const kept = db
		.prepare('SELECT DISTINCT recipe_id FROM freezer_items WHERE created_by_week = ?')
		.all(weekStart) as { recipe_id: string }[];
	return new Set(kept.map((r) => r.recipe_id));
}

export function releaseItem(db: DatabaseSync, id: number, weekStart: string): void {
	db.prepare(
		`UPDATE freezer_items SET reserved_week = NULL, reserved_day = NULL, reserved_meal = NULL
		 WHERE id = ? AND reserved_week = ?`
	).run(id, weekStart);
}

export function reserveItem(
	db: DatabaseSync,
	id: number,
	reservedFor: NonNullable<FreezerItem['reservedFor']>
): boolean {
	const res = db
		.prepare(
			'UPDATE freezer_items SET reserved_week = ?, reserved_day = ?, reserved_meal = ? WHERE id = ?'
		)
		.run(reservedFor.weekStart, reservedFor.slot.day, reservedFor.slot.meal, id);
	return Number(res.changes) > 0;
}
