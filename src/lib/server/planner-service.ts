import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { addDays, addMonths, slotDate, weekdayOf } from '../core/dates';
import { householdFactor, round2 } from '../core/portions';
import { generateWeek, swapSlot, type GenerateInput } from '../core/generate';
import { createRng } from '../core/random';
import { sameSlot } from '../core/slot-key';
import { dishIngredients, type DishIngredients } from '../core/forecast';
import { buildSessions, type WeekSessions } from '../core/sessions';
import { meetsRequirements } from '../core/requirements';
import {
	resolveTagMap,
	unresolvedConcepts,
	type Organizers,
	type ResolvedTags
} from '../core/tag-map';
import { plannedSlots, secondDay } from '../core/week-days';
import { TAG_CONCEPTS, defaultConfig } from '../core/types';
import { messagesFor, type Messages } from '../i18n';
import type {
	CookingMode,
	FreezerItem,
	HouseholdConfig,
	Quota,
	Recipe,
	RecipeIssue,
	Slot,
	TagConcept,
	WeekPlan
} from '../core/types';
import { transaction } from './db/db';
import {
	DUPLICATE_SLOT,
	DUPLICATE_TAG,
	NO_MEALS,
	getConfig,
	householdConfigSchema,
	saveConfig
} from './db/config-repo';
import {
	addFreezerItem,
	countFreezerItems,
	deleteAllFreezerItems,
	getPortions,
	listFreezer,
	releaseAllReservations,
	releaseItem,
	releaseWeek,
	removeFreezerItem,
	reserveItem,
	updatePortions
} from './db/freezer-repo';
import {
	deleteAllWeeks,
	getWeek,
	listWeeks,
	markConfirmed,
	markUnconfirmed,
	recentRecipeIds,
	saveDraft,
	type MealieRefs,
	type StoredWeek
} from './db/weeks-repo';
import { MealieError, type MealieClient } from './mealie/client';
import { pushWeek } from './mealie/push';
import { recipesForMode } from './mealie/map';

export interface PlannerDeps {
	db: DatabaseSync;
	client: MealieClient;
	today: string;
}

export class NoWeekError extends Error {
	constructor(weekStart: string) {
		super(`No week stored for ${weekStart}`);
		this.name = 'NoWeekError';
	}
}

export class HistoryWeekError extends Error {
	constructor(weekStart: string) {
		super(`Week ${weekStart} does not start on the main session day`);
		this.name = 'HistoryWeekError';
	}
}

function requireCurrentStart(deps: PlannerDeps, weekStart: string): void {
	if (weekdayOf(weekStart) !== getConfig(deps.db).mainSessionDay)
		throw new HistoryWeekError(weekStart);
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
		if (p.freezerItemId !== null && !isPast(p.slot)) {
			reserveItem(db, p.freezerItemId, { weekStart, slot: p.slot });
		}
	}
	const factor = householdFactor(config.members);
	for (const s of [sessions.main, sessions.second]) {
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
				if (isPast(slot)) continue;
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
	const { recipes } = await householdRecipes(deps);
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

// Concurrent calls for the same week share one run.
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
	sessions: WeekSessions | null;
	quotas: Quota[];
	babyNotes: boolean;
	/** Concepts with no Mealie tag: the week cannot use them until Settings maps them. */
	unresolved: (TagConcept | 'mainCategory')[];
	/** Mealie rejected the favourites query: the week is planned without preferring them. */
	favoritesFailed: boolean;
}

const babyNotes = (config: HouseholdConfig) => config.requirements.includes('baby-safe');

/**
 * Recipes as the household tags them in Mealie, with the tags that were resolved. `recipes` has
 * every usable one, for weeks planned in either mode; `issues` follow the household's cooking
 * mode, and `list` is what `recipesForMode` splits for a given mode.
 */
async function householdRecipes(deps: PlannerDeps) {
	const config = getConfig(deps.db);
	const resolved = resolveTagMap(config.mealie, await deps.client.listOrganizers());
	const list = await deps.client.listRecipes(resolved);
	const { issues } = recipesForMode(list, config.cookingMode);
	return { list, recipes: list.recipes, issues, resolved };
}

export async function loadWeek(deps: PlannerDeps, weekStart: string): Promise<WeekView> {
	const week = getWeek(deps.db, weekStart);
	const [list, ping] = await Promise.allSettled([householdRecipes(deps), deps.client.ping()]);
	for (const r of [list, ping]) {
		if (r.status === 'rejected' && !(r.reason instanceof MealieError)) throw r.reason;
	}
	const recipes = list.status === 'fulfilled' ? list.value.recipes : [];
	const config = getConfig(deps.db);
	const sessions = week
		? buildSessions(
				week.plan,
				new Map(recipes.map((r) => [r.id, r])),
				config,
				new Set(week.cookDouble)
			)
		: null;
	return {
		week,
		recipes,
		sessions,
		quotas: config.quotas,
		issues:
			list.status === 'fulfilled'
				? list.value.issues.filter((i) => meetsRequirements(i, config.requirements))
				: [],
		babyNotes: babyNotes(config),
		unresolved: list.status === 'fulfilled' ? unresolvedConcepts(list.value.resolved, config) : [],
		favoritesFailed: list.status === 'fulfilled' && list.value.list.favoritesFailed,
		groupSlug: ping.status === 'fulfilled' ? ping.value.groupSlug : null,
		mealieError: list.status === 'rejected' ? (list.reason as MealieError) : null
	};
}

function requireWeek(deps: PlannerDeps, weekStart: string): StoredWeek {
	const week = getWeek(deps.db, weekStart);
	if (!week) throw new NoWeekError(weekStart);
	return week;
}

function saveAndGet(
	deps: PlannerDeps,
	weekStart: string,
	plan: WeekPlan,
	cookDouble: string[]
): StoredWeek {
	const inPlan = new Set(plan.slots.map((s) => s.recipeId));
	saveDraft(deps.db, { weekStart, plan, cookDouble: cookDouble.filter((id) => inPlan.has(id)) });
	return getWeek(deps.db, weekStart)!;
}

// `mode` is the week's when swapping one of its dishes, the household's when generating.
async function generateInput(
	deps: PlannerDeps,
	weekStart: string,
	pinned: WeekPlan['slots'],
	mode: CookingMode = getConfig(deps.db).cookingMode
): Promise<GenerateInput> {
	const config = getConfig(deps.db);
	const { list } = await householdRecipes(deps);
	const recipes = recipesForMode(list, mode).recipes.filter((r) =>
		meetsRequirements(r, config.requirements)
	);
	const pinnedItems = new Set(
		pinned.flatMap((s) => (s.freezerItemId !== null ? [s.freezerItemId] : []))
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
	const daily = mode === 'daily';
	return {
		weekStart,
		recipes,
		config,
		recentRecipeIds: recentRecipeIds(deps.db, weekStart, config.varietyWeeks),
		freezer: daily ? [] : freezer,
		pinned,
		meals: plannedSlots(config),
		secondSessionDay: daily ? null : secondDay(config),
		mode
	};
}

export async function generateDraft(
	deps: PlannerDeps,
	weekStart: string,
	seed: number
): Promise<StoredWeek> {
	requireCurrentStart(deps, weekStart);
	const existing = getWeek(deps.db, weekStart);
	const meals = plannedSlots(getConfig(deps.db));
	// Pins on meals no longer planned are dropped, freeing their freezer items.
	const pins = existing?.plan.slots.filter((s) => s.pinned) ?? [];
	const pinned = pins.filter((s) => meals.some((m) => sameSlot(m, s.slot)));
	for (const s of pins) {
		if (!pinned.includes(s) && s.freezerItemId !== null)
			releaseItem(deps.db, s.freezerItemId, weekStart);
	}
	const input = await generateInput(deps, weekStart, pinned);
	const plan = generateWeek(input, createRng(seed));
	return saveAndGet(deps, weekStart, plan, existing?.cookDouble ?? []);
}

export async function swapDraftSlot(
	deps: PlannerDeps,
	weekStart: string,
	slot: Slot,
	seed: number
): Promise<{ week: StoredWeek; swapped: boolean }> {
	const week = requireWeek(deps, weekStart);
	requireCurrentStart(deps, weekStart);
	const input = await generateInput(deps, weekStart, [], week.plan.mode);
	const plan = swapSlot(week.plan, slot, input, createRng(seed));
	if (plan === week.plan) return { week, swapped: false };
	return { week: saveAndGet(deps, weekStart, plan, week.cookDouble), swapped: true };
}

export async function togglePin(
	deps: PlannerDeps,
	weekStart: string,
	slot: Slot
): Promise<StoredWeek> {
	const week = requireWeek(deps, weekStart);
	requireCurrentStart(deps, weekStart);
	if (!week.plan.slots.some((s) => sameSlot(s.slot, slot))) return week;
	const slots = week.plan.slots.map((s) =>
		sameSlot(s.slot, slot) ? { ...s, pinned: !s.pinned } : s
	);
	return saveAndGet(deps, weekStart, { ...week.plan, slots }, week.cookDouble);
}

export interface SessionsView {
	week: StoredWeek | null;
	sessions: WeekSessions | null;
	dishes: { main: DishIngredients[]; second: DishIngredients[] | null } | null;
	recipesById: Map<string, Recipe>;
	mealieError: MealieError | null;
	babyNotes: boolean;
}

export async function loadSessions(deps: PlannerDeps, weekStart: string): Promise<SessionsView> {
	const week = getWeek(deps.db, weekStart);
	let recipes: Recipe[] = [];
	let mealieError: MealieError | null = null;
	try {
		recipes = (await householdRecipes(deps)).recipes;
	} catch (e) {
		if (!(e instanceof MealieError)) throw e;
		mealieError = e;
	}
	const recipesById = new Map(recipes.map((r) => [r.id, r]));
	const config = getConfig(deps.db);
	const notes = babyNotes(config);
	if (!week)
		return { week, sessions: null, dishes: null, recipesById, mealieError, babyNotes: notes };
	const sessions = buildSessions(week.plan, recipesById, config, new Set(week.cookDouble));
	const dishes = {
		main: dishIngredients(sessions.main, recipesById),
		second: sessions.second ? dishIngredients(sessions.second, recipesById) : null
	};
	return { week, sessions, dishes, recipesById, mealieError, babyNotes: notes };
}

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

export async function loadFreezer(deps: PlannerDeps): Promise<FreezerView> {
	const items = listFreezer(deps.db, deps.today, householdFactor(getConfig(deps.db).members));
	try {
		const { recipes } = await householdRecipes(deps);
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

// Schema messages are keys of the `errors` dictionary.
const MISSING_PORTIONS = 'missingPortions';
const NEGATIVE_PORTIONS = 'negativePortions';
type ErrorKey = keyof Messages['errors'];
const errorText = (deps: PlannerDeps, key: string) =>
	messagesFor(getConfig(deps.db).language).errors[key as ErrorKey] as string;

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
			ctx.addIssue({ code: 'custom', path: ['dish'], message: 'missingDish' });
	});

function firstErrors(deps: PlannerDeps, error: z.ZodError): FreezerErrors {
	const errors: FreezerErrors = {};
	for (const issue of error.issues) {
		const key = issue.path[0] === 'name' || issue.path[0] === 'recipeId' ? 'dish' : issue.path[0];
		if (key !== 'dish' && key !== 'portions' && key !== 'frozenOn') continue;
		errors[key] ??= errorText(deps, key === 'frozenOn' ? 'invalidDate' : issue.message);
	}
	return errors;
}

export interface FreezerInput {
	recipeId?: string;
	name?: string;
	portions: number;
	frozenOn?: string;
}

export async function addToFreezer(deps: PlannerDeps, input: FreezerInput): Promise<FreezerResult> {
	const parsed = addSchema.safeParse(input);
	if (!parsed.success) return { ok: false, errors: firstErrors(deps, parsed.error) };
	const { recipeId, name, portions } = parsed.data;
	const frozenOn = parsed.data.frozenOn || deps.today;
	let recipeName = name ?? '';
	let months = 3; // R7: free text gets the default
	let id = ''; // R17: free text has no recipe id
	if (recipeId) {
		const recipe = (await householdRecipes(deps)).recipes.find((r) => r.id === recipeId);
		if (!recipe) return { ok: false, errors: { dish: errorText(deps, 'missingDish') } };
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

export function setFreezerPortions(deps: PlannerDeps, id: number, portions: number): FreezerResult {
	const parsed = portionsSchema(true).safeParse(portions);
	if (!parsed.success)
		return { ok: false, errors: { portions: errorText(deps, parsed.error.issues[0].message) } };
	updatePortions(deps.db, id, portions);
	return { ok: true };
}

export function stepFreezerPortions(deps: PlannerDeps, id: number, delta: 1 | -1): FreezerResult {
	const current = getPortions(deps.db, id);
	if (current === null)
		return { ok: false, errors: { portions: errorText(deps, 'goneFromFreezer') } };
	updatePortions(deps.db, id, round2(current + delta));
	return { ok: true };
}

export function removeFromFreezer(deps: PlannerDeps, id: number): void {
	removeFreezerItem(deps.db, id);
}

export interface SettingsView {
	config: HouseholdConfig;
	mealie: { ok: true; groupSlug: string } | { ok: false; status: number | null };
	/** Mealie's tags and categories to choose from, and what each concept resolves to; null offline. */
	organizers: Organizers | null;
	resolved: ResolvedTags | null;
}

export async function loadSettings(deps: PlannerDeps): Promise<SettingsView> {
	const config = getConfig(deps.db);
	const [ping, list] = await Promise.allSettled([
		deps.client.ping(),
		deps.client.listOrganizers({ fresh: true })
	]);
	for (const r of [ping, list])
		if (r.status === 'rejected' && !(r.reason instanceof MealieError)) throw r.reason;
	const organizers = list.status === 'fulfilled' ? list.value : null;
	return {
		config,
		mealie:
			ping.status === 'fulfilled'
				? { ok: true, groupSlug: ping.value.groupSlug }
				: { ok: false, status: (ping.reason as MealieError).status },
		organizers,
		resolved: organizers && resolveTagMap(config.mealie, organizers)
	};
}

export type SettingsResult =
	{ ok: true } | { ok: false; errors: Record<string, string>; formError?: string };

const conceptName = (m: Messages, c: TagConcept) =>
	c in m.tags
		? m.tags[c as keyof Messages['tags']]
		: m.requirements[c as keyof Messages['requirements']];

function settingsIssue(
	{ path, message }: { path: PropertyKey[]; message: string },
	quotaTags: string[]
): [string, ErrorKey] | null {
	const [head, index, leaf] = path;
	if (message === DUPLICATE_TAG) return ['total', 'duplicateTag'];
	if (message === DUPLICATE_SLOT || message === NO_MEALS)
		return ['plannedMeals', message as ErrorKey];
	switch (head) {
		case 'members':
			if (leaf === 'name') return [`members.${String(index)}.name`, 'memberName'];
			if (leaf === 'factor') return [`members.${String(index)}.factor`, 'positive'];
			return ['members', 'noMembers'];
		case 'quotas':
			if (typeof index === 'number') return [`quota.${quotaTags[index]}`, 'integer'];
			return null; // the total is computed separately
		case 'plannedMeals':
			return ['plannedMeals', 'invalidMeal'];
		case 'language':
			return ['language', 'pickLanguage'];
		case 'cookingMode':
			return ['cookingMode', 'pickCookingMode'];
		case 'mainSessionDay':
			return ['mainSessionDay', 'pickDay'];
		case 'secondSessionDay':
			return ['secondSessionDay', 'pickOtherDay'];
		case 'varietyWeeks':
			return ['varietyWeeks', 'integer'];
		case 'favoriteWeight':
		case 'repeatWeight':
			return [head, 'positive'];
		case 'requirements':
			return ['requirements', 'invalidRequirement'];
		default:
			return null;
	}
}

export function saveSettings(deps: PlannerDeps, input: HouseholdConfig): SettingsResult {
	const errors: Record<string, string> = {};
	const tags = input.quotas.map((q) => q.tag);
	// A failed save keeps the page in the stored language, so its errors must match it.
	const m = messagesFor(getConfig(deps.db).language);
	const parsed = householdConfigSchema.safeParse(input);
	if (!parsed.success)
		for (const issue of parsed.error.issues) {
			const mapped = settingsIssue(issue, tags);
			if (mapped) errors[mapped[0]] ??= m.errors[mapped[1]] as string;
		}
	const total = input.quotas.reduce((sum, q) => sum + (Number.isFinite(q.count) ? q.count : 0), 0);
	if (total !== input.plannedMeals.length)
		errors.total = m.errors.total(input.plannedMeals.length, total);
	const usedBy = new Map<string, TagConcept>();
	for (const c of TAG_CONCEPTS) {
		const id = input.mealie?.tags?.[c];
		if (!id) continue;
		const first = usedBy.get(id);
		if (first) errors[`mealie.${c}`] ??= m.errors.duplicateMealieTag(conceptName(m, first));
		else usedBy.set(id, c);
	}
	if (!parsed.success || Object.keys(errors).length > 0) return { ok: false, errors };
	const valid = parsed.data as HouseholdConfig;
	saveConfig(deps.db, { ...valid, quotas: valid.quotas.filter((q) => q.count > 0) });
	return { ok: true };
}

export function importSettings(deps: PlannerDeps, jsonText: string): SettingsResult {
	const invalid = {
		ok: false as const,
		errors: {},
		formError: messagesFor(getConfig(deps.db).language).errors.invalidFile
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

export const CLEAR_TARGETS = ['weeks', 'freezer', 'config'] as const;
export type ClearTarget = (typeof CLEAR_TARGETS)[number];

export interface ClearSummary {
	weeks: number | null;
	confirmedWeeks: number;
	freezerItems: number | null;
	config: boolean;
}

export function clearSummary(deps: PlannerDeps, targets: ClearTarget[]): ClearSummary {
	const weeks = targets.includes('weeks') ? listWeeks(deps.db) : null;
	return {
		weeks: weeks?.length ?? null,
		confirmedWeeks: weeks?.filter((w) => w.confirmedAt !== null).length ?? 0,
		freezerItems: targets.includes('freezer') ? countFreezerItems(deps.db) : null,
		config: targets.includes('config')
	};
}

/** Deletes in Mealie first: if that fails, nothing in the planner is deleted. */
export async function clearData(deps: PlannerDeps, targets: ClearTarget[]): Promise<void> {
	const { db } = deps;
	const weeks = targets.includes('weeks');
	// A confirmation still pushing would store refs and freezer items after the weeks are gone.
	await Promise.allSettled(inFlight.values());
	if (weeks) {
		for (const w of listWeeks(db)) {
			if (!w.mealie) continue;
			// Its Mealie entries go now: if a later week fails, this one must not look confirmed.
			markUnconfirmed(db, w.weekStart);
			await deleteRefs(deps.client, w.mealie);
		}
		// Take off the portions already eaten before their reservations go.
		listFreezer(db, deps.today, householdFactor(getConfig(db).members));
	}
	transaction(db, () => {
		if (weeks) {
			deleteAllWeeks(db);
			releaseAllReservations(db, deps.today);
		}
		if (targets.includes('freezer')) deleteAllFreezerItems(db);
		// The defaults keep the household language: clearing settings must not switch it.
		if (targets.includes('config')) saveConfig(db, defaultConfig(getConfig(db).language));
	});
}
