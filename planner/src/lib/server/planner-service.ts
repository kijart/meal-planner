import type { DatabaseSync } from 'node:sqlite';
import { addDays, addMonths } from '../core/dates';
import { householdFactor } from '../core/portions';
import { generateWeek, swapSlot, type GenerateInput } from '../core/generate';
import { createRng } from '../core/random';
import { buildForecast, type Forecast } from '../core/forecast';
import { buildSessions, type WeekSessions } from '../core/sessions';
import type { HouseholdConfig, Recipe, RecipeIssue, Slot, WeekPlan } from '../core/types';
import { transaction } from './db/db';
import { getConfig } from './db/config-repo';
import { addFreezerItem, listFreezer, releaseWeek, reserveItem } from './db/freezer-repo';
import {
	getWeek,
	markConfirmed,
	recentRecipeIds,
	saveDraft,
	type MealieRefs,
	type StoredWeek
} from './db/weeks-repo';
import { MealieError, type MealieClient } from './mealie/client';
import { pushWeek } from './mealie/push';

export interface PlannerDeps {
	db: DatabaseSync;
	client: MealieClient;
	today: string;
}

/** Thrown when an action needs a stored week and there is none. */
export class NoWeekError extends Error {
	constructor(weekStart: string) {
		super(`No hay semana guardada para ${weekStart}`);
		this.name = 'NoWeekError';
	}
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
	if (!week) throw new NoWeekError(weekStart);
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

export interface WeekView {
	week: StoredWeek | null;
	recipes: Recipe[];
	issues: RecipeIssue[];
	groupSlug: string | null; // null when Mealie's user endpoint failed
	mealieError: string | null;
}

/** The stored week plus what Mealie knows. Mealie failures are reported, never thrown. */
export async function loadWeek(deps: PlannerDeps, weekStart: string): Promise<WeekView> {
	const week = getWeek(deps.db, weekStart);
	const [list, ping] = await Promise.allSettled([deps.client.listRecipes(), deps.client.ping()]);
	for (const r of [list, ping]) {
		if (r.status === 'rejected' && !(r.reason instanceof MealieError)) throw r.reason;
	}
	return {
		week,
		recipes: list.status === 'fulfilled' ? list.value.recipes : [],
		issues: list.status === 'fulfilled' ? list.value.issues : [],
		groupSlug: ping.status === 'fulfilled' ? ping.value.groupSlug : null,
		mealieError: list.status === 'rejected' ? (list.reason as MealieError).message : null
	};
}

const sameSlot = (a: Slot, b: Slot) => a.day === b.day && a.meal === b.meal;

function requireWeek(deps: PlannerDeps, weekStart: string): StoredWeek {
	const week = getWeek(deps.db, weekStart);
	if (!week) throw new NoWeekError(weekStart);
	return week;
}

/** Saves a new plan for the week (keeping cook-double choices still in it) and returns it. */
function saveAndGet(
	deps: PlannerDeps,
	weekStart: string,
	plan: WeekPlan,
	cookDouble: string[]
): StoredWeek {
	const inPlan = new Set(plan.slots.flatMap((s) => (s.kind === 'recipe' ? [s.recipeId] : [])));
	saveDraft(deps.db, { weekStart, plan, cookDouble: cookDouble.filter((id) => inPlan.has(id)) });
	return getWeek(deps.db, weekStart)!;
}

async function generateInput(
	deps: PlannerDeps,
	weekStart: string,
	pinned: WeekPlan['slots']
): Promise<GenerateInput> {
	const { recipes } = await deps.client.listRecipes();
	const config = getConfig(deps.db);
	const pinnedItems = new Set(
		pinned.flatMap((s) =>
			s.kind === 'recipe' && s.freezerItemId !== null ? [s.freezerItemId] : []
		)
	);
	// R3 (amended): items frozen before this week, unreserved or reserved for this week (re-confirming
	// releases those). This week's own extras are excluded, and a pinned item can't be placed twice.
	const freezer = listFreezer(deps.db, deps.today).filter(
		(i) =>
			i.frozenOn < weekStart &&
			(i.reservedFor === null || i.reservedFor.weekStart === weekStart) &&
			!pinnedItems.has(i.id)
	);
	return {
		weekStart,
		recipes,
		config,
		recentRecipeIds: recentRecipeIds(deps.db, weekStart, config.varietyWeeks),
		freezer,
		pinned
	};
}

/** Generates and stores a draft for the week, keeping the pinned slots of an existing draft. */
export async function generateDraft(
	deps: PlannerDeps,
	weekStart: string,
	seed: number
): Promise<StoredWeek> {
	const existing = getWeek(deps.db, weekStart);
	const pinned = existing?.plan.slots.filter((s) => s.pinned) ?? [];
	const input = await generateInput(deps, weekStart, pinned);
	const plan = generateWeek(input, createRng(seed));
	return saveAndGet(deps, weekStart, plan, existing?.cookDouble ?? []);
}

/** Re-picks the recipe of one unpinned slot and stores the draft (unchanged if nothing fits). */
export async function swapDraftSlot(
	deps: PlannerDeps,
	weekStart: string,
	slot: Slot,
	seed: number
): Promise<StoredWeek> {
	const week = requireWeek(deps, weekStart);
	const input = await generateInput(deps, weekStart, []);
	const plan = swapSlot(week.plan, slot, input, createRng(seed));
	if (plan === week.plan) return week; // nothing else fits: keep the week as it is
	return saveAndGet(deps, weekStart, plan, week.cookDouble);
}

/** Pins or unpins a recipe slot so regenerating keeps it. Free slots are left alone. */
export async function togglePin(
	deps: PlannerDeps,
	weekStart: string,
	slot: Slot
): Promise<StoredWeek> {
	const week = requireWeek(deps, weekStart);
	if (!week.plan.slots.some((s) => s.kind === 'recipe' && sameSlot(s.slot, slot))) return week;
	const slots = week.plan.slots.map((s) =>
		s.kind === 'recipe' && sameSlot(s.slot, slot) ? { ...s, pinned: !s.pinned } : s
	);
	return saveAndGet(deps, weekStart, { ...week.plan, slots }, week.cookDouble);
}

export interface SessionsView {
	week: StoredWeek | null;
	sessions: WeekSessions | null;
	forecasts: { sunday: Forecast; midweek: Forecast | null } | null;
	recipesById: Map<string, Recipe>;
	mealieError: string | null;
}

/** The week's cooking sessions and ingredient forecasts. Mealie failures are reported, never thrown. */
export async function loadSessions(deps: PlannerDeps, weekStart: string): Promise<SessionsView> {
	const week = getWeek(deps.db, weekStart);
	let recipes: Recipe[] = [];
	let mealieError: string | null = null;
	try {
		recipes = (await deps.client.listRecipes()).recipes;
	} catch (e) {
		if (!(e instanceof MealieError)) throw e;
		mealieError = e.message;
	}
	const recipesById = new Map(recipes.map((r) => [r.id, r]));
	if (!week) return { week, sessions: null, forecasts: null, recipesById, mealieError };
	const sessions = buildSessions(
		week.plan,
		recipesById,
		getConfig(deps.db),
		new Set(week.cookDouble)
	);
	const forecasts = {
		sunday: buildForecast(sessions.sunday, recipesById),
		midweek: sessions.midweek ? buildForecast(sessions.midweek, recipesById) : null
	};
	return { week, sessions, forecasts, recipesById, mealieError };
}

/** Toggles "cook double to freeze" for a recipe of the week; like every edit it unconfirms it. */
export async function toggleCookDouble(
	deps: PlannerDeps,
	weekStart: string,
	recipeId: string
): Promise<StoredWeek> {
	const week = requireWeek(deps, weekStart);
	const cookDouble = week.cookDouble.includes(recipeId)
		? week.cookDouble.filter((id) => id !== recipeId)
		: [...week.cookDouble, recipeId];
	return saveAndGet(deps, weekStart, week.plan, cookDouble);
}
