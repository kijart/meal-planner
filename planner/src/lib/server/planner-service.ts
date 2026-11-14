import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { addDays, addMonths, slotDate } from '../core/dates';
import { householdFactor } from '../core/portions';
import { generateWeek, swapSlot, type GenerateInput } from '../core/generate';
import { createRng } from '../core/random';
import { buildForecast, type Forecast } from '../core/forecast';
import { buildSessions, type WeekSessions } from '../core/sessions';
import { ALL_SLOTS } from '../core/types';
import type {
	FreezerItem,
	HouseholdConfig,
	Recipe,
	RecipeIssue,
	Slot,
	WeekPlan
} from '../core/types';
import { transaction } from './db/db';
import {
	DUPLICATE_SLOT,
	DUPLICATE_TAG,
	getConfig,
	householdConfigSchema,
	saveConfig
} from './db/config-repo';
import {
	addFreezerItem,
	listFreezer,
	releaseWeek,
	removeFreezerItem,
	reserveItem,
	updatePortions
} from './db/freezer-repo';
import {
	getWeek,
	markConfirmed,
	markUnconfirmed,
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
	config: HouseholdConfig,
	today: string
): void {
	const { weekStart } = week;
	// Slots before today were already consumed (or are consumed by the next listing): don't reserve them again.
	const isPast = (slot: Slot) => slotDate(weekStart, slot) < today;
	const keptExtras = releaseWeek(db, weekStart);
	for (const p of week.plan.slots) {
		if (p.kind === 'recipe' && p.freezerItemId !== null && !isPast(p.slot)) {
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
				if (isPast(slot)) continue; // eaten already: a reserved item would only be consumed again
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

	if (week.mealie) {
		// From here on Mealie no longer matches the stored week: if anything below fails, the week
		// must show as unconfirmed rather than keep a stale confirmation.
		markUnconfirmed(db, weekStart);
		await deleteRefs(client, week.mealie);
	}
	const refs = await pushWeek(client, week, sessions, recipesById, config);

	const confirmedAt = new Date().toISOString();
	try {
		transaction(db, () => {
			applyFreezer(db, week, sessions, recipesById, config, deps.today);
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
	mealieError: MealieError | null;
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
		mealieError: list.status === 'rejected' ? (list.reason as MealieError) : null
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
	// R23: only items that still feed the whole household and are good on the week's first day.
	const factor = householdFactor(config.members);
	const freezer = listFreezer(deps.db, deps.today, factor).filter(
		(i) =>
			i.frozenOn < weekStart &&
			i.portions >= factor &&
			i.bestBefore >= weekStart &&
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

/**
 * Re-picks the recipe of one unpinned slot and stores the draft. When nothing else fits the week is
 * kept as it is and `swapped` is false.
 */
export async function swapDraftSlot(
	deps: PlannerDeps,
	weekStart: string,
	slot: Slot,
	seed: number
): Promise<{ week: StoredWeek; swapped: boolean }> {
	const week = requireWeek(deps, weekStart);
	const input = await generateInput(deps, weekStart, []);
	const plan = swapSlot(week.plan, slot, input, createRng(seed));
	if (plan === week.plan) return { week, swapped: false };
	return { week: saveAndGet(deps, weekStart, plan, week.cookDouble), swapped: true };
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
	mealieError: MealieError | null;
}

/** The week's cooking sessions and ingredient forecasts. Mealie failures are reported, never thrown. */
export async function loadSessions(deps: PlannerDeps, weekStart: string): Promise<SessionsView> {
	const week = getWeek(deps.db, weekStart);
	let recipes: Recipe[] = [];
	let mealieError: MealieError | null = null;
	try {
		recipes = (await deps.client.listRecipes()).recipes;
	} catch (e) {
		if (!(e instanceof MealieError)) throw e;
		mealieError = e;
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

export interface FreezerView {
	items: FreezerItem[];
	recipes: { id: string; name: string; freezerMonths: number | null }[] | null; // null when Mealie failed
	mealieError: MealieError | null;
}

/** The freezer inventory plus the recipes the add form offers. Mealie failures are reported, never thrown. */
export async function loadFreezer(deps: PlannerDeps): Promise<FreezerView> {
	const items = listFreezer(deps.db, deps.today, householdFactor(getConfig(deps.db).members));
	try {
		const { recipes } = await deps.client.listRecipes();
		return {
			items,
			recipes: recipes.map((r) => ({ id: r.id, name: r.name, freezerMonths: r.freezerMonths })),
			mealieError: null
		};
	} catch (e) {
		if (!(e instanceof MealieError)) throw e;
		return { items, recipes: null, mealieError: e };
	}
}

export type FreezerErrors = Partial<Record<'dish' | 'portions' | 'frozenOn', string>>;
export type FreezerResult = { ok: true } | { ok: false; errors: FreezerErrors };

const MISSING_PORTIONS = 'Indica las raciones';
const NEGATIVE_PORTIONS = 'Las raciones no pueden ser negativas';

/** NaN (not a number) and negatives are rejected; `allowZero` lets zero through (it removes an item). */
const portionsSchema = (allowZero: boolean) =>
	z
		.number({ error: MISSING_PORTIONS })
		.refine((n) => !Number.isNaN(n) && Number.isFinite(n), MISSING_PORTIONS)
		.refine((n) => Number.isNaN(n) || n >= 0, NEGATIVE_PORTIONS)
		.refine((n) => allowZero || n !== 0, MISSING_PORTIONS);

const isoDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((d) => {
		const [y, m, day] = d.split('-').map(Number);
		const t = new Date(Date.UTC(y, m - 1, day));
		return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
	});

const addSchema = z
	.object({
		recipeId: z.string().trim().optional(),
		name: z.string().trim().optional(),
		portions: portionsSchema(false),
		frozenOn: z.union([z.literal(''), isoDate]).optional()
	})
	.superRefine((v, ctx) => {
		if (!v.recipeId && !v.name)
			ctx.addIssue({ code: 'custom', path: ['dish'], message: 'Indica el plato' });
	});

function firstErrors(error: z.ZodError): FreezerErrors {
	const errors: FreezerErrors = {};
	for (const issue of error.issues) {
		const key = issue.path[0] === 'name' || issue.path[0] === 'recipeId' ? 'dish' : issue.path[0];
		if (key !== 'dish' && key !== 'portions' && key !== 'frozenOn') continue;
		errors[key] ??= key === 'frozenOn' ? 'Fecha no válida' : issue.message;
	}
	return errors;
}

export interface FreezerInput {
	recipeId?: string;
	name?: string;
	portions: number;
	frozenOn?: string;
}

/** Adds a freezer item for a Mealie recipe or a free-text dish. Invalid input returns field errors. */
export async function addToFreezer(deps: PlannerDeps, input: FreezerInput): Promise<FreezerResult> {
	const parsed = addSchema.safeParse(input);
	if (!parsed.success) return { ok: false, errors: firstErrors(parsed.error) };
	const { recipeId, name, portions } = parsed.data;
	const frozenOn = parsed.data.frozenOn || deps.today;
	let recipeName = name ?? '';
	let months = 3; // R7: free text gets the default
	let id = ''; // R17: free text has no recipe id
	if (recipeId) {
		const recipe = (await deps.client.listRecipes()).recipes.find((r) => r.id === recipeId);
		if (!recipe) return { ok: false, errors: { dish: 'Indica el plato' } };
		id = recipe.id;
		recipeName = recipe.name;
		months = recipe.freezerMonths ?? 3;
	}
	addFreezerItem(deps.db, {
		recipeId: id,
		recipeName,
		portions,
		frozenOn,
		bestBefore: addMonths(frozenOn, months),
		reservedFor: null
	});
	return { ok: true };
}

/** Sets an item's portions; zero removes it. Invalid input returns field errors. */
export function setFreezerPortions(deps: PlannerDeps, id: number, portions: number): FreezerResult {
	const parsed = portionsSchema(true).safeParse(portions);
	if (!parsed.success) return { ok: false, errors: { portions: parsed.error.issues[0].message } };
	updatePortions(deps.db, id, portions);
	return { ok: true };
}

export function removeFromFreezer(deps: PlannerDeps, id: number): void {
	removeFreezerItem(deps.db, id);
}

export interface SettingsView {
	config: HouseholdConfig;
	mealie: { ok: true; groupSlug: string } | { ok: false; status: number | null };
}

/** The stored config plus the Mealie connection status. A Mealie failure is reported, never thrown. */
export async function loadSettings(deps: PlannerDeps): Promise<SettingsView> {
	const config = getConfig(deps.db);
	try {
		const { groupSlug } = await deps.client.ping();
		return { config, mealie: { ok: true, groupSlug } };
	} catch (e) {
		if (!(e instanceof MealieError)) throw e;
		return { config, mealie: { ok: false, status: e.status } };
	}
}

export type SettingsResult =
	{ ok: true } | { ok: false; errors: Record<string, string>; formError?: string };

const INTEGER_ERROR = 'Indica un número entero (0 o más)';
const POSITIVE_ERROR = 'Indica un número mayor que 0';

/** Maps a zod issue to the form field key and its Spanish message. */
function settingsIssue(
	{ path, message }: { path: PropertyKey[]; message: string },
	quotaTags: string[]
): [string, string] | null {
	const [head, index, leaf] = path;
	if (message === DUPLICATE_TAG) return ['total', DUPLICATE_TAG];
	if (message === DUPLICATE_SLOT) return ['freeSlots', DUPLICATE_SLOT];
	switch (head) {
		case 'members':
			if (leaf === 'name') return [`members.${String(index)}.name`, 'Indica el nombre'];
			if (leaf === 'factor') return [`members.${String(index)}.factor`, POSITIVE_ERROR];
			return ['members', 'Añade al menos un miembro'];
		case 'quotas':
			if (typeof index === 'number') return [`quota.${quotaTags[index]}`, INTEGER_ERROR];
			return null; // the total is computed separately
		case 'freeSlots':
			return ['freeSlots', 'Hueco no válido'];
		case 'varietyWeeks':
			return ['varietyWeeks', INTEGER_ERROR];
		case 'favoriteWeight':
		case 'repeatWeight':
			return [head, POSITIVE_ERROR];
		case 'midweekSessionDay':
			return ['midweekSessionDay', 'Elige un día de lunes a viernes'];
		default:
			return null;
	}
}

/** Validates and stores the config. Zero-count quotas are dropped. Invalid input returns field errors. */
export function saveSettings(deps: PlannerDeps, input: HouseholdConfig): SettingsResult {
	const errors: Record<string, string> = {};
	const tags = input.quotas.map((q) => q.tag);
	const parsed = householdConfigSchema.safeParse(input);
	if (!parsed.success)
		for (const issue of parsed.error.issues) {
			const mapped = settingsIssue(issue, tags);
			if (mapped) errors[mapped[0]] ??= mapped[1];
		}
	const total =
		input.quotas.reduce((sum, q) => sum + (Number.isFinite(q.count) ? q.count : 0), 0) +
		input.freeSlots.length;
	if (total !== ALL_SLOTS.length)
		errors.total = `El reparto debe sumar ${ALL_SLOTS.length} comidas (ahora ${total})`;
	if (!parsed.success || errors.total) return { ok: false, errors };
	const valid = parsed.data as HouseholdConfig;
	saveConfig(deps.db, { ...valid, quotas: valid.quotas.filter((q) => q.count > 0) });
	return { ok: true };
}

/** Replaces the config with an exported file's content. */
export function importSettings(deps: PlannerDeps, jsonText: string): SettingsResult {
	const invalid = {
		ok: false as const,
		errors: {},
		formError: 'Archivo de configuración no válido'
	};
	let raw: unknown;
	try {
		raw = JSON.parse(jsonText);
	} catch {
		return invalid;
	}
	const parsed = householdConfigSchema.safeParse(raw);
	if (!parsed.success) return invalid;
	saveConfig(deps.db, parsed.data as HouseholdConfig);
	return { ok: true };
}
