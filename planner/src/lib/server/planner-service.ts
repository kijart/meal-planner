import type { DatabaseSync } from 'node:sqlite';
import { addDays, addMonths } from '../core/dates';
import { householdFactor } from '../core/portions';
import { buildSessions, type WeekSessions } from '../core/sessions';
import type { HouseholdConfig, Recipe } from '../core/types';
import { transaction } from './db/db';
import { getConfig } from './db/config-repo';
import { addFreezerItem, releaseWeek, reserveItem } from './db/freezer-repo';
import { getWeek, markConfirmed, type MealieRefs, type StoredWeek } from './db/weeks-repo';
import { MealieError, type MealieClient } from './mealie/client';
import { pushWeek } from './mealie/push';

export interface PlannerDeps {
	db: DatabaseSync;
	client: MealieClient;
	today: string;
}

const inFlight = new Map<string, Promise<StoredWeek>>();

async function ignoreNotFound(p: Promise<void>): Promise<void> {
	try {
		await p;
	} catch (e) {
		if (!(e instanceof MealieError && e.status === 404)) throw e;
	}
}

async function deleteRefs(client: MealieClient, refs: MealieRefs): Promise<void> {
	for (const id of refs.planEntryIds) await ignoreNotFound(client.deletePlanEntry(id));
	for (const id of refs.shoppingListIds) await ignoreNotFound(client.deleteShoppingList(id));
}

/** Re-applies this week's freezer usage: reservations for freezer slots, new items for what gets frozen. */
function applyFreezer(
	db: DatabaseSync,
	week: StoredWeek,
	sessions: WeekSessions,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig
): void {
	const { weekStart } = week;
	const keptExtras = releaseWeek(db, weekStart);
	for (const p of week.plan.slots) {
		if (p.kind === 'recipe' && p.freezerItemId !== null) {
			reserveItem(db, p.freezerItemId, { weekStart, slot: p.slot });
		}
	}
	const factor = householdFactor(config.members);
	for (const s of [sessions.sunday, sessions.midweek]) {
		if (!s) continue;
		const frozenOn = addDays(weekStart, s.day);
		for (const item of s.items) {
			const recipe = recipesById.get(item.recipeId)!;
			const base = {
				recipeId: recipe.id,
				recipeName: recipe.name,
				frozenOn,
				bestBefore: addMonths(frozenOn, recipe.freezerMonths ?? 3)
			};
			for (const slot of item.freezeSlots) {
				addFreezerItem(
					db,
					{ ...base, portions: factor, reservedFor: { weekStart, slot } },
					weekStart
				);
			}
			// An extra already reserved by a later week survived the release: don't freeze it twice.
			if (item.extraFrozenPortions > 0 && !keptExtras.has(item.recipeId)) {
				addFreezerItem(
					db,
					{ ...base, portions: item.extraFrozenPortions, reservedFor: null },
					weekStart
				);
			}
		}
	}
}

async function doConfirm(deps: PlannerDeps, weekStart: string): Promise<StoredWeek> {
	const { db, client } = deps;
	const week = getWeek(db, weekStart);
	if (!week) throw new Error(`No hay semana guardada para ${weekStart}`);
	const config = getConfig(db);
	const { recipes } = await client.listRecipes();
	const recipesById = new Map(recipes.map((r) => [r.id, r]));
	const sessions = buildSessions(week.plan, recipesById, config, new Set(week.cookDouble));

	if (week.mealie) await deleteRefs(client, week.mealie);
	const refs = await pushWeek(client, week, sessions, recipesById, config);

	const confirmedAt = new Date().toISOString();
	try {
		transaction(db, () => {
			applyFreezer(db, week, sessions, recipesById, config);
			markConfirmed(db, weekStart, refs, confirmedAt);
		});
	} catch (e) {
		// Don't leave Mealie entries the database doesn't know about.
		await deleteRefs(client, refs).catch(() => {});
		throw e;
	}
	return { ...week, mealie: refs, confirmedAt };
}

/**
 * Pushes a stored week to Mealie and records its freezer usage. Concurrent calls for the same week
 * share one run. If Mealie fails, the database is left untouched.
 */
export function confirmWeek(deps: PlannerDeps, weekStart: string): Promise<StoredWeek> {
	const running = inFlight.get(weekStart);
	if (running) return running;
	const p = (async () => {
		try {
			return await doConfirm(deps, weekStart);
		} finally {
			inFlight.delete(weekStart);
		}
	})();
	inFlight.set(weekStart, p);
	return p;
}
