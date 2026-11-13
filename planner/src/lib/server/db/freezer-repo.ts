import type { DatabaseSync } from 'node:sqlite';
import { slotDate } from '../../core/dates';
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

/** Lists the inventory by best-before, first consuming items reserved for a slot before `today`. */
export function listFreezer(db: DatabaseSync, today: string): FreezerItem[] {
	const reserved = db
		.prepare('SELECT * FROM freezer_items WHERE reserved_week IS NOT NULL')
		.all() as unknown as FreezerRow[];
	const del = db.prepare('DELETE FROM freezer_items WHERE id = ?');
	for (const item of reserved.map(toItem)) {
		const r = item.reservedFor!;
		if (slotDate(r.weekStart, r.slot) < today) del.run(item.id);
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

/** Sets an item's portions; zero or less removes it. */
export function updatePortions(db: DatabaseSync, id: number, portions: number): void {
	if (portions <= 0) removeFreezerItem(db, id);
	else db.prepare('UPDATE freezer_items SET portions = ? WHERE id = ?').run(portions, id);
}

export function removeFreezerItem(db: DatabaseSync, id: number): void {
	db.prepare('DELETE FROM freezer_items WHERE id = ?').run(id);
}

/**
 * Undoes a week's previous confirmation: drops the items it created that no other week reserves,
 * then frees its reservations. Returns the recipe ids of the created items kept because another
 * week reserves them.
 */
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

/** Reserves an existing item for a slot. Returns false if the item no longer exists. */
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
