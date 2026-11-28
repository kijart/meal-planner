import { describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { LIBRARY } from '../core/generate.fixtures';
import type { Day, Meal, PlannedSlot, Recipe, RecipeIssue, Slot, WeekPlan } from '../core/types';
import { openDb } from './db/db';
import { getConfig, saveConfig } from './db/config-repo';
import { defaultConfig } from '../core/types';
import type { HouseholdConfig } from '../core/types';
import { addFreezerItem, listFreezer } from './db/freezer-repo';
import { getWeek, markConfirmed, recentRecipeIds, saveDraft } from './db/weeks-repo';
import { sessionSecret } from './db/secrets-repo';
import { MealieError, type MealieClient, type PlanEntryInput } from './mealie/client';
import {
	confirmWeek,
	generateDraft,
	NoWeekError,
	loadFreezer,
	loadSessions,
	loadSettings,
	saveSettings,
	importSettings,
	addToFreezer,
	removeFromFreezer,
	setFreezerPortions,
	stepFreezerPortions,
	loadWeek,
	swapDraftSlot,
	toggleCookDouble,
	togglePin,
	HistoryWeekError,
	clearData,
	clearSummary
} from './planner-service';
import { resolveWeek } from './week-context';
import { resolveTagMap, type Organizers } from '../core/tag-map';

const SPANISH: HouseholdConfig = { ...defaultConfig('es'), cookingMode: 'batch' };
const WEEK = '2026-11-15';
const TODAY = '2026-11-14';
const FACTOR = 3.1;

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
	id,
	slug: id,
	name: `Receta ${id}`,
	servings: 2,
	tags: ['legumes'],
	fridgeDays: 3,
	freezable: true,
	freezerMonths: 3,
	toddlerNotes: null,
	requirements: ['baby-safe'],
	favorite: false,
	ingredients: [],
	baseRecipeIds: [],
	hasImage: false,
	...over
});
const RECIPES = [
	recipe('r1'),
	recipe('r2'),
	recipe('r3'),
	recipe('r4'),
	recipe('r5', { freezerMonths: null }), // frozen for Thursday
	recipe('r6', { freezable: false }), // Friday, needs the mid-week session
	recipe('r7')
];

const rs = (day: Day, meal: Meal, recipeId: string, freezerItemId: number | null = null) =>
	({
		slot: { day, meal },
		kind: 'recipe',
		recipeId,
		quotaTag: 'legumes',
		pinned: false,
		freezerItemId
	}) satisfies PlannedSlot;

const MEALS: Slot[] = [
	{ day: 0, meal: 'lunch' },
	{ day: 0, meal: 'dinner' },
	{ day: 1, meal: 'dinner' },
	{ day: 2, meal: 'dinner' },
	{ day: 3, meal: 'dinner' },
	{ day: 4, meal: 'dinner' },
	{ day: 5, meal: 'dinner' },
	{ day: 6, meal: 'lunch' }
];

function weekPlan(freezerItemId: number): WeekPlan {
	return {
		weekStart: WEEK,
		slots: [
			rs(0, 'lunch', 'r1'),
			rs(0, 'dinner', 'r2'),
			rs(1, 'dinner', 'r3'),
			rs(2, 'dinner', 'r1'),
			rs(3, 'dinner', 'r4'),
			rs(4, 'dinner', 'r5'),
			rs(5, 'dinner', 'r6'),
			rs(6, 'lunch', 'r7', freezerItemId)
		],
		unmet: [],
		meals: MEALS,
		secondSessionDay: 3,
		mode: 'batch'
	};
}

interface FakeOptions {
	failPlanEntryAt?: number; // 1-based create call that fails
	failDelete?: boolean; // every delete fails with a 500
	recipes?: Recipe[];
	issues?: RecipeIssue[];
	listError?: Error;
	pingError?: Error;
	organizers?: Organizers;
	favoritesFailed?: boolean;
}

// Every concept found by name, as in a household tagged like the planner expects.
const ALL_ORGANIZERS: Organizers = {
	tags: [
		'legumbre',
		'pescado',
		'pescado-azul',
		'huevo',
		'carne',
		'carne-blanca',
		'apto-bebe',
		'bajo-en-sal'
	].map((slug) => ({ id: slug, name: slug, slug })),
	categories: [{ id: 'plato-principal', name: 'plato-principal', slug: 'plato-principal' }]
};

function fakeClient(opts: FakeOptions = {}) {
	const log: string[] = [];
	const entries: PlanEntryInput[] = [];
	const lists: { name: string; items: { recipeId: string; scale: number }[] }[] = [];
	let nextId = 1;
	let creates = 0;
	const client: MealieClient = {
		async ping() {
			if (opts.pingError) throw opts.pingError;
			return { groupSlug: 'home' };
		},
		async listOrganizers() {
			if (opts.listError) throw opts.listError;
			return opts.organizers ?? ALL_ORGANIZERS;
		},
		async listRecipes() {
			if (opts.listError) throw opts.listError;
			return {
				favoritesFailed: opts.favoritesFailed ?? false,
				recipes: opts.recipes ?? RECIPES,
				issues: opts.issues ?? [
					{
						slug: 'rota',
						name: 'Receta rota',
						requirements: ['baby-safe'],
						problems: ['fridgeDays']
					}
				]
			};
		},
		async listAllRecipeSlugs() {
			return [];
		},
		async getRecipeRaw() {
			throw new Error('not used');
		},
		async favoriteRecipeIds() {
			return new Set<string>();
		},
		async createPlanEntry(e) {
			await Promise.resolve();
			creates++;
			if (creates === opts.failPlanEntryAt) throw new MealieError('boom', 500);
			const id = `e${nextId++}`;
			log.push(`create-entry ${id}`);
			entries.push(e);
			return id;
		},
		async deletePlanEntry(id) {
			log.push(`delete-entry ${id}`);
			if (opts.failDelete) throw new MealieError('delete failed', 500);
			if (id === 'gone') throw new MealieError('not found', 404);
		},
		async createShoppingList(name, items) {
			const id = `l${nextId++}`;
			log.push(`create-list ${id}`);
			lists.push({ name, items });
			return id;
		},
		async deleteShoppingList(id) {
			log.push(`delete-list ${id}`);
		}
	};
	return { client, log, entries, lists };
}

// The household is Spanish, so texts match the original Spanish-only planner.
function spanishDb() {
	const db = openDb(':memory:');
	saveConfig(db, SPANISH);
	return db;
}

function setup() {
	const db = spanishDb();
	const frozenId = addFreezerItem(db, {
		recipeId: 'r7',
		recipeName: 'Receta r7',
		portions: 3.1,
		frozenOn: '2026-10-01',
		bestBefore: '2027-01-01',
		reservedFor: null
	});
	saveDraft(db, { weekStart: WEEK, plan: weekPlan(frozenId), cookDouble: ['r2'] });
	return { db, frozenId };
}

const freezerSnapshot = (db: DatabaseSync) =>
	listFreezer(db, TODAY, FACTOR).map(({ id: _id, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars

describe('confirmWeek', () => {
	it('throws when no week is stored', async () => {
		const { client } = fakeClient();
		await expect(confirmWeek({ db: spanishDb(), client, today: TODAY }, WEEK)).rejects.toThrow();
	});

	it('pushes 8 entries plus thaw reminders and one list per session', async () => {
		const { db, frozenId } = setup();
		const fake = fakeClient();
		const week = await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);

		expect(fake.entries).toHaveLength(10);
		expect(fake.entries[0]).toEqual({
			date: '2026-11-15',
			entryType: 'lunch',
			recipeId: 'r1',
			recipeScale: 1.55
		});
		expect(fake.entries.slice(8)).toEqual([
			{ date: '2026-11-18', entryType: 'side', title: 'Descongelar: Receta r5' },
			{ date: '2026-11-20', entryType: 'side', title: 'Descongelar: Receta r7' }
		]);
		expect(fake.lists.map((l) => l.name)).toEqual([
			'Compra domingo 15/11',
			'Compra miércoles 18/11'
		]);
		expect(fake.lists[1].items).toEqual([{ recipeId: 'r6', scale: 1.55 }]);

		expect(week.confirmedAt).not.toBeNull();
		expect(week.mealie?.planEntryIds).toHaveLength(10);
		expect(week.mealie?.shoppingListIds).toHaveLength(2);
		expect(getWeek(db, WEEK)).toEqual(week);

		const freezer = listFreezer(db, TODAY, FACTOR);
		expect(freezer).toHaveLength(3);
		expect(freezer.find((i) => i.id === frozenId)?.reservedFor).toEqual({
			weekStart: WEEK,
			slot: { day: 6, meal: 'lunch' }
		});
		expect(freezer.filter((i) => i.id !== frozenId)).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					recipeId: 'r5',
					recipeName: 'Receta r5',
					portions: 3.1,
					frozenOn: '2026-11-15',
					bestBefore: '2027-02-15',
					reservedFor: { weekStart: WEEK, slot: { day: 4, meal: 'dinner' } }
				}),
				expect.objectContaining({ recipeId: 'r2', portions: 3.1, reservedFor: null })
			])
		);
	});

	it('writes the Mealie notes and list names in the household language', async () => {
		const { db, frozenId } = setup();
		saveConfig(db, { ...getConfig(db), language: 'en' });
		const plan = weekPlan(frozenId);
		plan.slots = plan.slots.filter((s) => !(s.slot.day === 1 && s.slot.meal === 'dinner'));
		saveDraft(db, { weekStart: WEEK, plan, cookDouble: [] });
		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);
		expect(fake.entries[2].title).toBe('No dish');
		expect(fake.entries.filter((e) => e.entryType === 'side').map((e) => e.title)).toEqual([
			'Thaw: Receta r5',
			'Thaw: Receta r7'
		]);
		expect(fake.lists.map((l) => l.name)).toEqual([
			'Shopping Sunday 15/11',
			'Shopping Wednesday 18/11'
		]);
	});

	it('pushes a "Sin plato" note for a slot missing from the plan', async () => {
		const { db, frozenId } = setup();
		const plan = weekPlan(frozenId);
		plan.slots = plan.slots.filter((s) => !(s.slot.day === 1 && s.slot.meal === 'dinner'));
		saveDraft(db, { weekStart: WEEK, plan, cookDouble: [] });
		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);
		expect(fake.entries.filter((e) => e.entryType !== 'side')).toHaveLength(8);
		expect(fake.entries[2]).toEqual({
			date: '2026-11-16',
			entryType: 'dinner',
			title: 'Sin plato'
		});
	});

	it('pushes a "Receta no disponible" note for a recipe missing from Mealie', async () => {
		const { db } = setup();
		const fake = fakeClient({ recipes: RECIPES.filter((r) => r.id !== 'r3') });
		await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);
		expect(fake.entries[2]).toEqual({
			date: '2026-11-16',
			entryType: 'dinner',
			title: 'Receta no disponible'
		});
		expect(fake.entries.some((e) => e.recipeId === 'r3')).toBe(false);
	});

	it('returns the same promise for concurrent calls (double tap)', async () => {
		const { db } = setup();
		const fake = fakeClient();
		const deps = { db, client: fake.client, today: TODAY };
		const [a, b] = await Promise.all([confirmWeek(deps, WEEK), confirmWeek(deps, WEEK)]);
		expect(a).toEqual(b);
		expect(fake.entries).toHaveLength(10);
		expect(fake.lists).toHaveLength(2);
		expect(listFreezer(db, TODAY, FACTOR)).toHaveLength(3);
	});

	it('re-confirm deletes the old refs first and does not duplicate freezer items', async () => {
		const { db } = setup();
		const first = fakeClient();
		const old = await confirmWeek({ db, client: first.client, today: TODAY }, WEEK);
		const before = freezerSnapshot(db);

		const second = fakeClient();
		await confirmWeek({ db, client: second.client, today: TODAY }, WEEK);
		const deletes = [
			...old.mealie!.planEntryIds.map((id) => `delete-entry ${id}`),
			...old.mealie!.shoppingListIds.map((id) => `delete-list ${id}`)
		];
		expect(second.log.slice(0, deletes.length)).toEqual(deletes);
		expect(second.log.slice(deletes.length).every((l) => l.startsWith('create-'))).toBe(true);
		expect(freezerSnapshot(db)).toEqual(before);
	});

	it('re-confirm mid-week does not consume a past freezer slot twice', async () => {
		const { db, frozenId } = setup();
		db.prepare('UPDATE freezer_items SET portions = 7 WHERE id = ?').run(frozenId);
		const plan = weekPlan(frozenId);
		plan.slots = plan.slots.map((s) =>
			s.kind === 'recipe' && s.freezerItemId === frozenId ? { ...s, freezerItemId: null } : s
		);
		plan.slots[0] = { ...plan.slots[0], freezerItemId: frozenId } as PlannedSlot;
		saveDraft(db, { weekStart: WEEK, plan, cookDouble: ['r2'] });
		const portionsOf = (today: string) =>
			listFreezer(db, today, FACTOR).find((i) => i.id === frozenId)?.portions;

		await confirmWeek({ db, client: fakeClient().client, today: TODAY }, WEEK);
		expect(portionsOf('2026-11-17')).toBe(3.9); // day 0 has passed: consumed once

		await confirmWeek({ db, client: fakeClient().client, today: '2026-11-18' }, WEEK);
		expect(portionsOf('2026-11-18')).toBe(3.9);
	});

	it('re-confirm does not re-create reserved items for freeze slots that have passed', async () => {
		const { db } = setup();
		await confirmWeek({ db, client: fakeClient().client, today: TODAY }, WEEK);
		listFreezer(db, '2026-11-20', FACTOR); // r5 was frozen for day 4 (2026-11-19): consumed
		expect(listFreezer(db, TODAY, FACTOR).some((i) => i.recipeId === 'r5')).toBe(false);

		await confirmWeek({ db, client: fakeClient().client, today: '2026-11-20' }, WEEK);
		expect(listFreezer(db, TODAY, FACTOR).some((i) => i.recipeId === 'r5')).toBe(false);
	});

	it('re-confirm keeps an extra item another week reserved, with no duplicate', async () => {
		const { db } = setup();
		const deps = { db, client: fakeClient().client, today: TODAY };
		await confirmWeek(deps, WEEK);
		const extra = listFreezer(db, TODAY, FACTOR).find((i) => i.recipeId === 'r2')!;
		expect(extra.reservedFor).toBeNull();

		const weekB = '2026-11-22';
		saveDraft(db, {
			weekStart: weekB,
			plan: {
				weekStart: weekB,
				slots: [rs(1, 'dinner', 'r2', extra.id)],
				unmet: [],
				meals: MEALS,
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});
		await confirmWeek(deps, weekB);
		await confirmWeek(deps, WEEK);

		const r2Items = listFreezer(db, TODAY, FACTOR).filter((i) => i.recipeId === 'r2');
		expect(r2Items).toEqual([
			{ ...extra, reservedFor: { weekStart: weekB, slot: { day: 1, meal: 'dinner' } } }
		]);
	});

	it('editing a confirmed week unconfirms it and keeps refs for the next confirm', async () => {
		const { db } = setup();
		const old = await confirmWeek({ db, client: fakeClient().client, today: TODAY }, WEEK);
		saveDraft(db, { weekStart: WEEK, plan: old.plan, cookDouble: [] });
		const edited = getWeek(db, WEEK)!;
		expect(edited.confirmedAt).toBeNull();
		expect(edited.mealie).toEqual(old.mealie);
		expect(recentRecipeIds(db, '2026-11-22', 3)).toEqual(new Set());

		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);
		for (const id of old.mealie!.planEntryIds) expect(fake.log).toContain(`delete-entry ${id}`);
		for (const id of old.mealie!.shoppingListIds) expect(fake.log).toContain(`delete-list ${id}`);
		expect(getWeek(db, WEEK)!.confirmedAt).not.toBeNull();
	});

	it('a failed re-confirm leaves the week unconfirmed', async () => {
		const { db } = setup();
		await confirmWeek({ db, client: fakeClient().client, today: TODAY }, WEEK);
		const fake = fakeClient({ failDelete: true });
		await expect(confirmWeek({ db, client: fake.client, today: TODAY }, WEEK)).rejects.toThrow(
			'delete failed'
		);
		expect(getWeek(db, WEEK)!.confirmedAt).toBeNull();
	});

	it('ignores 404s when deleting old refs', async () => {
		const { db } = setup();
		await confirmWeek({ db, client: fakeClient().client, today: TODAY }, WEEK);
		const w = getWeek(db, WEEK)!;
		db.prepare('UPDATE weeks SET mealie_json = ? WHERE week_start = ?').run(
			JSON.stringify({ ...w.mealie, planEntryIds: ['gone', ...w.mealie!.planEntryIds] }),
			WEEK
		);
		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);
		expect(fake.entries).toHaveLength(10);
	});

	it('a Mealie failure during push cleans up and leaves the week and freezer untouched', async () => {
		const { db } = setup();
		const before = listFreezer(db, TODAY, FACTOR);
		const fake = fakeClient({ failPlanEntryAt: 5 });
		await expect(confirmWeek({ db, client: fake.client, today: TODAY }, WEEK)).rejects.toThrow(
			'boom'
		);
		expect(fake.log).toEqual([
			'create-entry e1',
			'create-entry e2',
			'create-entry e3',
			'create-entry e4',
			'delete-entry e1',
			'delete-entry e2',
			'delete-entry e3',
			'delete-entry e4'
		]);
		const w = getWeek(db, WEEK)!;
		expect(w.confirmedAt).toBeNull();
		expect(w.mealie).toBeNull();
		expect(listFreezer(db, TODAY, FACTOR)).toEqual(before);
	});
});

describe('week page service', () => {
	const libraryDeps = (opts: FakeOptions = {}) => ({
		db: spanishDb(),
		client: fakeClient({ recipes: LIBRARY, ...opts }).client,
		today: TODAY
	});
	const recipeSlots = (plan: WeekPlan) => plan.slots;

	it('loadWeek returns no week, the recipes, issues and group slug', async () => {
		const view = await loadWeek(libraryDeps(), WEEK);
		expect(view.week).toBeNull();
		expect(view.recipes).toHaveLength(LIBRARY.length);
		expect(view.issues.map((i) => i.slug)).toEqual(['rota']);
		expect(view.groupSlug).toBe('home');
		expect(view.mealieError).toBeNull();
	});

	it('loadWeek reports a Mealie failure instead of throwing and still returns the week', async () => {
		const deps = libraryDeps({
			listError: new MealieError('nope', 401),
			pingError: new MealieError('nope', 401)
		});
		saveDraft(deps.db, { weekStart: WEEK, plan: weekPlan(1), cookDouble: [] });
		const view = await loadWeek(deps, WEEK);
		expect(view.mealieError).toMatchObject({ message: 'nope', status: 401 });
		expect(view.recipes).toEqual([]);
		expect(view.issues).toEqual([]);
		expect(view.groupSlug).toBeNull();
		expect(view.week?.plan.slots).toHaveLength(8);
	});

	it('loadWeek drops the group slug when only ping fails', async () => {
		const view = await loadWeek(libraryDeps({ pingError: new MealieError('x', null) }), WEEK);
		expect(view.groupSlug).toBeNull();
		expect(view.mealieError).toBeNull();
		expect(view.recipes).toHaveLength(LIBRARY.length);
	});

	it('loadWeek lists the concepts the household needs and has no Mealie tag for', async () => {
		const view = await loadWeek(
			libraryDeps({ organizers: { tags: ALL_ORGANIZERS.tags.slice(1), categories: [] } }),
			WEEK
		);
		expect(view.unresolved).toEqual(['mainCategory', 'legumes']);
		expect((await loadWeek(libraryDeps(), WEEK)).unresolved).toEqual([]);
	});

	it('loadWeek rethrows non-Mealie errors', async () => {
		await expect(loadWeek(libraryDeps({ listError: new Error('bug') }), WEEK)).rejects.toThrow(
			'bug'
		);
	});

	const ADULT = LIBRARY.map((r) => ({ ...r, id: `adult-${r.id}`, requirements: [] }));
	const setRequirements = (
		deps: { db: DatabaseSync },
		requirements: HouseholdConfig['requirements']
	) => saveConfig(deps.db, { ...SPANISH, requirements });

	it('generateDraft uses only recipes that meet the household requirements', async () => {
		const deps = libraryDeps({ recipes: [...LIBRARY, ...ADULT] });
		const week = await generateDraft(deps, WEEK, 7);
		expect(recipeSlots(week.plan).some((s) => s.recipeId.startsWith('adult-'))).toBe(false);

		const salty = {
			...LIBRARY[0],
			id: 'salty',
			requirements: ['baby-safe', 'low-salt'] as const
		};
		const saltDeps = libraryDeps({
			recipes: [...LIBRARY, { ...salty, requirements: [...salty.requirements] }]
		});
		setRequirements(saltDeps, ['low-salt']);
		const salted = await generateDraft(saltDeps, WEEK, 7);
		expect(recipeSlots(salted.plan).every((s) => s.recipeId === 'salty')).toBe(true);
		expect(salted.plan.unmet).not.toEqual([]);
	});

	it('generateDraft uses every main dish when no requirement is set', async () => {
		const deps = libraryDeps({ recipes: ADULT });
		setRequirements(deps, []);
		const week = await generateDraft(deps, WEEK, 7);
		expect(week.plan.unmet).toEqual([]);
		expect(recipeSlots(week.plan)).toHaveLength(8);
	});

	it('loadWeek filters issues by the requirements', async () => {
		const issues: RecipeIssue[] = [
			{ slug: 'a', name: 'A', requirements: [], problems: ['freezable'] },
			{ slug: 'b', name: 'B', requirements: ['baby-safe'], problems: ['freezable'] }
		];
		const deps = libraryDeps({ issues });
		expect((await loadWeek(deps, WEEK)).issues.map((i) => i.slug)).toEqual(['b']);
		setRequirements(deps, []);
		expect((await loadWeek(deps, WEEK)).issues.map((i) => i.slug)).toEqual(['a', 'b']);
	});

	it('loadWeek keeps recipes that miss the requirements for display', async () => {
		const view = await loadWeek(libraryDeps({ recipes: [...LIBRARY, ...ADULT] }), WEEK);
		expect(view.recipes.map((r) => r.id)).toContain(ADULT[0].id);
	});

	it('babyNotes follows "Aptas para bebé"', async () => {
		const deps = libraryDeps();
		expect((await loadWeek(deps, WEEK)).babyNotes).toBe(true);
		expect((await loadSessions(deps, WEEK)).babyNotes).toBe(true);
		setRequirements(deps, ['low-salt']);
		expect((await loadWeek(deps, WEEK)).babyNotes).toBe(false);
		expect((await loadSessions(deps, WEEK)).babyNotes).toBe(false);
	});

	it('generateDraft stores a full draft of the planned meals', async () => {
		const deps = libraryDeps();
		const week = await generateDraft(deps, WEEK, 42);
		expect(week.plan.slots).toHaveLength(8);
		expect(week.plan.meals).toEqual(MEALS);
		expect(week.plan.secondSessionDay).toBe(3);
		expect(week.plan.unmet).toEqual([]);
		expect(getWeek(deps.db, WEEK)).toEqual(week);
	});

	it('generateDraft keeps pinned slots and unconfirms the week', async () => {
		const deps = libraryDeps();
		const first = await generateDraft(deps, WEEK, 1);
		await togglePin(deps, WEEK, { day: 1, meal: 'dinner' });
		markConfirmed(deps.db, WEEK, { planEntryIds: ['e1'], shoppingListIds: [] }, 'now');
		const pinned = first.plan.slots.find((s) => s.slot.day === 1 && s.slot.meal === 'dinner')!;

		for (const seed of [2, 3, 4, 5]) {
			const again = await generateDraft(deps, WEEK, seed);
			expect(again.plan.slots.find((s) => s.slot.day === 1 && s.slot.meal === 'dinner')).toEqual({
				...pinned,
				pinned: true
			});
			expect(again.confirmedAt).toBeNull();
			expect(again.mealie).toEqual({ planEntryIds: ['e1'], shoppingListIds: [] });
		}
	});

	it('generateDraft avoids recipes from recent confirmed weeks', async () => {
		const deps = libraryDeps();
		const legumbres = LIBRARY.filter((r) => r.tags.includes('legumes')).map((r) => r.id);
		const recent = legumbres.slice(1);
		const prev = '2026-11-08';
		saveDraft(deps.db, {
			weekStart: prev,
			plan: {
				weekStart: prev,
				slots: recent.map((id, i) => rs(i as Day, 'dinner', id)),
				unmet: [],
				meals: MEALS,
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});
		markConfirmed(deps.db, prev, { planEntryIds: [], shoppingListIds: [] }, 'then');

		const week = await generateDraft(deps, WEEK, 7);
		const used = recipeSlots(week.plan).map((s) => s.recipeId);
		for (const id of recent) expect(used).not.toContain(id);
	});

	it('generateDraft skips freezer items reserved by other weeks or already pinned', async () => {
		const deps = libraryDeps();
		const item = (recipeId: string, reservedFor: FreezerItemInput['reservedFor'] = null) =>
			addFreezerItem(deps.db, {
				recipeId,
				recipeName: recipeId,
				portions: FACTOR,
				frozenOn: '2026-10-01',
				bestBefore: '2027-01-01',
				reservedFor
			});
		const free = item('lentejas');
		const reserved = item('potaje', { weekStart: '2026-11-22', slot: { day: 1, meal: 'dinner' } });
		const pinnedItem = item('alubias-blancas');
		saveDraft(deps.db, {
			weekStart: WEEK,
			plan: {
				weekStart: WEEK,
				slots: [{ ...rs(2, 'dinner', 'alubias-blancas', pinnedItem), pinned: true }],
				unmet: [],
				meals: MEALS,
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});

		const week = await generateDraft(deps, WEEK, 3);
		const ids = recipeSlots(week.plan).map((s) => s.freezerItemId);
		expect(ids.filter((id) => id === free)).toHaveLength(1);
		expect(ids).not.toContain(reserved);
		expect(ids.filter((id) => id === pinnedItem)).toHaveLength(1);
	});

	it("generateDraft never places the week's own extras (frozen on or after weekStart)", async () => {
		const deps = libraryDeps();
		const own = addFreezerItem(
			deps.db,
			{
				recipeId: 'lentejas',
				recipeName: 'lentejas',
				portions: 3,
				frozenOn: WEEK,
				bestBefore: '2027-02-15',
				reservedFor: null
			},
			WEEK
		);
		for (const seed of [1, 2, 3, 4, 5]) {
			const week = await generateDraft(deps, WEEK, seed);
			expect(recipeSlots(week.plan).map((s) => s.freezerItemId)).not.toContain(own);
		}
	});

	it('generateDraft offers an item an earlier confirm reserved for this same week', async () => {
		const deps = libraryDeps();
		const mine = addFreezerItem(deps.db, {
			recipeId: 'potaje',
			recipeName: 'potaje',
			portions: FACTOR,
			frozenOn: '2026-10-01',
			bestBefore: '2027-01-01',
			reservedFor: { weekStart: WEEK, slot: { day: 4, meal: 'dinner' } }
		});
		const week = await generateDraft(deps, WEEK, 9);
		expect(recipeSlots(week.plan).filter((s) => s.freezerItemId === mine)).toHaveLength(1);
	});

	it('generateDraft offers only items that feed the household and are not expired', async () => {
		const deps = libraryDeps();
		const add = (portions: number, bestBefore: string) =>
			addFreezerItem(deps.db, {
				recipeId: 'lentejas',
				recipeName: 'lentejas',
				portions,
				frozenOn: '2026-10-01',
				bestBefore,
				reservedFor: null
			});
		const onePortion = add(1, '2027-01-01');
		const expired = add(6, '2026-11-14');
		for (const seed of [1, 2, 3, 4, 5]) {
			const ids = recipeSlots((await generateDraft(deps, WEEK, seed)).plan).map(
				(s) => s.freezerItemId
			);
			expect(ids).not.toContain(onePortion);
			expect(ids).not.toContain(expired);
		}
		const good = add(FACTOR, WEEK); // best-before on the first day still counts
		const ids = recipeSlots((await generateDraft(deps, WEEK, 1)).plan).map((s) => s.freezerItemId);
		expect(ids).toContain(good);
	});

	it('generateDraft lets a Mealie failure propagate and stores nothing', async () => {
		const deps = libraryDeps({ listError: new MealieError('down', null) });
		await expect(generateDraft(deps, WEEK, 1)).rejects.toBeInstanceOf(MealieError);
		expect(getWeek(deps.db, WEEK)).toBeNull();
	});

	it('swapDraftSlot changes only that slot and unconfirms the week', async () => {
		const deps = libraryDeps();
		const before = await generateDraft(deps, WEEK, 11);
		markConfirmed(deps.db, WEEK, { planEntryIds: [], shoppingListIds: [] }, 'now');
		const target = { day: 1, meal: 'dinner' } as const;
		const { week: after, swapped } = await swapDraftSlot(deps, WEEK, target, 12);
		expect(swapped).toBe(true);

		const at = (w: typeof before) =>
			w.plan.slots.find((s) => s.slot.day === 1 && s.slot.meal === 'dinner');
		expect(at(after)).not.toEqual(at(before));
		expect(after.plan.slots.filter((s) => s !== at(after))).toEqual(
			before.plan.slots.filter((s) => s !== at(before))
		);
		expect(getWeek(deps.db, WEEK)).toEqual(after);
		expect(after.confirmedAt).toBeNull();
	});

	it('swapDraftSlot reports when no other recipe fits and keeps the week', async () => {
		const deps = { db: spanishDb(), client: fakeClient().client, today: TODAY };
		const plan: WeekPlan = {
			weekStart: WEEK,
			slots: [rs(1, 'dinner', 'r1')],
			unmet: [],
			meals: [{ day: 1, meal: 'dinner' }],
			secondSessionDay: 3,
			mode: 'batch'
		};
		saveDraft(deps.db, { weekStart: WEEK, plan, cookDouble: [] });
		const before = getWeek(deps.db, WEEK)!;
		const deps1 = { ...deps, client: fakeClient({ recipes: [recipe('r1')] }).client };
		const result = await swapDraftSlot(deps1, WEEK, { day: 1, meal: 'dinner' }, 1);
		expect(result).toEqual({ week: before, swapped: false });
	});

	it('swapDraftSlot and togglePin throw without a stored week', async () => {
		const deps = libraryDeps();
		await expect(swapDraftSlot(deps, WEEK, { day: 1, meal: 'dinner' }, 1)).rejects.toThrow(
			NoWeekError
		);
		await expect(togglePin(deps, WEEK, { day: 1, meal: 'dinner' })).rejects.toThrow(NoWeekError);
	});

	it('togglePin flips a recipe slot and leaves an unplanned meal alone', async () => {
		const deps = libraryDeps();
		await generateDraft(deps, WEEK, 5);
		const slot = { day: 3, meal: 'dinner' } as const;
		const pinnedOf = (w: { plan: WeekPlan }) =>
			w.plan.slots.find((s) => s.slot.day === 3 && s.slot.meal === 'dinner')!.pinned;

		expect(pinnedOf(await togglePin(deps, WEEK, slot))).toBe(true);
		expect(pinnedOf(getWeek(deps.db, WEEK)!)).toBe(true);
		expect(pinnedOf(await togglePin(deps, WEEK, slot))).toBe(false);

		const freeBefore = getWeek(deps.db, WEEK)!;
		const freeAfter = await togglePin(deps, WEEK, { day: 6, meal: 'dinner' });
		expect(freeAfter.plan).toEqual(freeBefore.plan);
	});
});

type FreezerItemInput = Parameters<typeof addFreezerItem>[1];

describe('sessions page service', () => {
	const deps = (opts: FakeOptions = {}) => ({
		db: spanishDb(),
		client: fakeClient({ recipes: RECIPES, ...opts }).client,
		today: TODAY
	});

	it('loadSessions returns nulls when there is no week', async () => {
		const view = await loadSessions(deps(), WEEK);
		expect(view.week).toBeNull();
		expect(view.sessions).toBeNull();
		expect(view.dishes).toBeNull();
		expect(view.mealieError).toBeNull();
	});

	it('loadSessions builds sessions and per-dish ingredients for a stored week', async () => {
		const d = deps();
		saveDraft(d.db, { weekStart: WEEK, plan: weekPlan(1), cookDouble: ['r2'] });
		const view = await loadSessions(d, WEEK);
		expect(view.sessions?.main.items.map((i) => i.recipeId)).toEqual([
			'r1',
			'r2',
			'r3',
			'r4',
			'r5'
		]);
		expect(view.sessions?.main.items[1].extraFrozenPortions).toBe(3.1);
		expect(view.sessions?.second?.day).toBe(3);
		expect(view.dishes?.main.map((d) => d.recipeId)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
		expect(view.dishes?.second).not.toBeNull();
		expect(view.recipesById.get('r1')?.name).toBe('Receta r1');
	});

	it('loadSessions reports a Mealie failure and keeps the week', async () => {
		const d = deps({
			listError: new MealieError('nope', 401),
			pingError: new MealieError('x', 401)
		});
		saveDraft(d.db, { weekStart: WEEK, plan: weekPlan(1), cookDouble: [] });
		const view = await loadSessions(d, WEEK);
		expect(view.mealieError).toMatchObject({ message: 'nope', status: 401 });
		expect(view.week).not.toBeNull();
		expect(view.sessions?.main.items).toEqual([]);
	});

	it('toggleCookDouble adds then removes the recipe and unconfirms the week', async () => {
		const d = deps();
		saveDraft(d.db, { weekStart: WEEK, plan: weekPlan(1), cookDouble: [] });
		markConfirmed(d.db, WEEK, { planEntryIds: [], shoppingListIds: [] }, 'now');
		const on = await toggleCookDouble(d, WEEK, 'r1');
		expect(on.cookDouble).toEqual(['r1']);
		expect(on.confirmedAt).toBeNull();
		const off = await toggleCookDouble(d, WEEK, 'r1');
		expect(off.cookDouble).toEqual([]);
	});

	it('toggleCookDouble ignores recipes not in the plan and throws without a week', async () => {
		const d = deps();
		await expect(toggleCookDouble(d, WEEK, 'r1')).rejects.toThrow(NoWeekError);
		saveDraft(d.db, { weekStart: WEEK, plan: weekPlan(1), cookDouble: [] });
		expect((await toggleCookDouble(d, WEEK, 'zzz')).cookDouble).toEqual([]);
	});
});

describe('freezer', () => {
	const deps = (db: DatabaseSync, opts: FakeOptions = {}) => ({
		db,
		client: fakeClient(opts).client,
		today: TODAY
	});

	it('loadFreezer lists items and recipes', async () => {
		const { db } = setup();
		const v = await loadFreezer(deps(db));
		expect(v.items).toHaveLength(1);
		expect(v.recipes?.[0]).toEqual({ id: 'r1', name: 'Receta r1', freezerMonths: 3 });
		expect(v.mealieError).toBeNull();
	});

	it('loadFreezer reports a Mealie failure with recipes null', async () => {
		const { db } = setup();
		const v = await loadFreezer(deps(db, { listError: new MealieError('boom', 401) }));
		expect(v.items).toHaveLength(1);
		expect(v.recipes).toBeNull();
		expect(v.mealieError).toMatchObject({ message: 'boom', status: 401 });
	});

	it('addToFreezer adds a recipe using its freezer months and today', async () => {
		const db = spanishDb();
		const r = await addToFreezer(deps(db), { recipeId: 'r4', portions: 2.5 });
		expect(r).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)[0]).toMatchObject({
			recipeId: 'r4',
			recipeName: 'Receta r4',
			portions: 2.5,
			frozenOn: TODAY,
			bestBefore: '2027-02-14',
			reservedFor: null
		});
	});

	it('addToFreezer uses a non-default freezerMonths of the recipe', async () => {
		const db = spanishDb();
		const recipes = [recipe('r2m', { freezerMonths: 2 }), recipe('r4m', { freezerMonths: 4 })];
		await addToFreezer(deps(db, { recipes }), {
			recipeId: 'r2m',
			portions: 1,
			frozenOn: '2026-10-31'
		});
		await addToFreezer(deps(db, { recipes }), {
			recipeId: 'r4m',
			portions: 1,
			frozenOn: '2026-10-31'
		});
		const byId = Object.fromEntries(
			listFreezer(db, TODAY, FACTOR).map((i) => [i.recipeId, i.bestBefore])
		);
		expect(byId).toEqual({ r2m: '2026-12-31', r4m: '2027-02-28' });
	});

	it('addToFreezer defaults to 3 months when the recipe has none', async () => {
		const db = spanishDb();
		await addToFreezer(deps(db), { recipeId: 'r5', portions: 1, frozenOn: '2026-01-31' });
		expect(listFreezer(db, TODAY, FACTOR)[0].bestBefore).toBe('2026-04-30');
	});

	it('addToFreezer stores free text without a recipe id and works without Mealie', async () => {
		const db = spanishDb();
		const down = deps(db, { listError: new MealieError('boom', 500) });
		const r = await addToFreezer(down, { name: ' Boloñesa ', portions: 3.1 });
		expect(r).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)[0]).toMatchObject({
			recipeId: '',
			recipeName: 'Boloñesa',
			bestBefore: '2027-02-14'
		});
	});

	it('addToFreezer returns field errors without throwing', async () => {
		const db = spanishDb();
		const d = deps(db);
		const errors = async (input: Parameters<typeof addToFreezer>[1]) =>
			(await addToFreezer(d, input)) as { ok: false; errors: Record<string, string> };
		expect((await errors({ portions: 1 })).errors).toEqual({ dish: 'Indica el plato' });
		expect((await errors({ name: 'a', portions: -1 })).errors).toEqual({
			portions: 'Las raciones no pueden ser negativas'
		});
		expect((await errors({ name: 'a', portions: 0 })).errors.portions).toBe('Indica las raciones');
		expect((await errors({ name: 'a', portions: NaN })).errors.portions).toBe(
			'Indica las raciones'
		);
		expect((await errors({ name: 'a', portions: 1, frozenOn: '2026-02-30' })).errors).toEqual({
			frozenOn: 'Fecha no válida'
		});
		expect((await errors({ name: 'a', portions: 1, frozenOn: 'mañana' })).errors.frozenOn).toBe(
			'Fecha no válida'
		);
		expect((await errors({ recipeId: 'nope', portions: 1 })).errors.dish).toBe('Indica el plato');
		expect(listFreezer(db, TODAY, FACTOR)).toHaveLength(0);
	});

	it('setFreezerPortions updates, removes at 0 and validates', () => {
		const { db, frozenId } = setup();
		const d = deps(db);
		expect(setFreezerPortions(d, frozenId, 4.5)).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)[0].portions).toBe(4.5);
		expect(setFreezerPortions(d, frozenId, -1)).toEqual({
			ok: false,
			errors: { portions: 'Las raciones no pueden ser negativas' }
		});
		expect(setFreezerPortions(d, frozenId, NaN)).toEqual({
			ok: false,
			errors: { portions: 'Indica las raciones' }
		});
		expect(listFreezer(db, TODAY, FACTOR)[0].portions).toBe(4.5);
		expect(setFreezerPortions(d, frozenId, 0)).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)).toHaveLength(0);
	});

	it('stepFreezerPortions adds and removes one portion', () => {
		const { db, frozenId } = setup();
		const d = deps(db);
		expect(stepFreezerPortions(d, frozenId, 1)).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)[0].portions).toBe(4.1);
		expect(stepFreezerPortions(d, frozenId, -1)).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)[0].portions).toBe(3.1);
	});

	it('stepFreezerPortions removes the item below one portion', () => {
		const { db, frozenId } = setup();
		const d = deps(db);
		setFreezerPortions(d, frozenId, 0.5);
		expect(stepFreezerPortions(d, frozenId, -1)).toEqual({ ok: true });
		expect(listFreezer(db, TODAY, FACTOR)).toHaveLength(0);
	});

	it('stepFreezerPortions reports a missing item', () => {
		const { db } = setup();
		expect(stepFreezerPortions(deps(db), 999, 1)).toEqual({
			ok: false,
			errors: { portions: 'Ese plato ya no está en el congelador' }
		});
	});

	it('removeFromFreezer deletes the item', () => {
		const { db, frozenId } = setup();
		removeFromFreezer(deps(db), frozenId);
		expect(listFreezer(db, TODAY, FACTOR)).toHaveLength(0);
	});
});

describe('settings', () => {
	const deps = (opts: FakeOptions = {}) => ({
		db: spanishDb(),
		client: fakeClient(opts).client,
		today: TODAY
	});
	const config = (over: Partial<HouseholdConfig> = {}): HouseholdConfig => ({
		...structuredClone(SPANISH),
		...over
	});

	it('importSettings and saveSettings reject duplicate quota tags or planned meals', async () => {
		const d = deps();
		const dupTags = config({
			quotas: [
				...SPANISH.quotas.filter((q) => q.tag !== 'eggs'),
				{ tag: 'eggs', count: 1 },
				{ tag: 'eggs', count: 1 }
			]
		});
		const dupSlots = config({
			quotas: SPANISH.quotas.map((q) => (q.tag === 'legumes' ? { ...q, count: 4 } : q)),
			plannedMeals: [...SPANISH.plannedMeals, { weekday: 1, meal: 'dinner' }]
		});
		expect(importSettings(d, JSON.stringify(dupTags)).ok).toBe(false);
		expect(importSettings(d, JSON.stringify(dupSlots)).ok).toBe(false);
		expect(saveSettings(d, dupTags)).toEqual({
			ok: false,
			errors: { total: 'Hay etiquetas repetidas en el reparto' }
		});
		expect(saveSettings(d, dupSlots)).toEqual({
			ok: false,
			errors: { plannedMeals: 'Comida repetida' }
		});
		expect((await loadSettings(d)).config).toEqual(SPANISH);
	});

	it('saveSettings stores an empty requirements list', async () => {
		const d = deps();
		expect(saveSettings(d, config({ requirements: [] }))).toEqual({ ok: true });
		expect((await loadSettings(d)).config.requirements).toEqual([]);
	});

	it('a failed save that also switches language keeps its errors in the current language', () => {
		const db = spanishDb();
		const d = { db, client: fakeClient().client, today: TODAY };
		const r = saveSettings(d, { ...SPANISH, language: 'en', members: [] });
		expect(r).toMatchObject({ ok: false, errors: { members: 'Añade al menos un miembro' } });
		expect(getConfig(db).language).toBe('es');
	});

	it('importSettings keeps the language of the file and needs every field', () => {
		const db = openDb(':memory:');
		const d = { db, client: fakeClient().client, today: TODAY };
		expect(importSettings(d, JSON.stringify({ ...SPANISH, language: 'en' })).ok).toBe(true);
		expect(getConfig(db).language).toBe('en');
		const { language: _l, ...noLanguage } = SPANISH; // eslint-disable-line @typescript-eslint/no-unused-vars
		expect(importSettings(d, JSON.stringify(noLanguage)).ok).toBe(false);
		const { requirements: _r, ...noRequirements } = SPANISH; // eslint-disable-line @typescript-eslint/no-unused-vars
		expect(importSettings(d, JSON.stringify(noRequirements)).ok).toBe(false);
		expect(importSettings(d, JSON.stringify({ ...SPANISH, requirements: ['sin-gluten'] })).ok).toBe(
			false
		);
	});

	it('loadSettings returns the config and the group slug', async () => {
		expect(await loadSettings(deps())).toEqual({
			config: SPANISH,
			mealie: { ok: true, groupSlug: 'home' },
			organizers: ALL_ORGANIZERS,
			resolved: resolveTagMap(SPANISH.mealie, ALL_ORGANIZERS)
		});
	});

	it('loadSettings leaves the Mealie tags out when Mealie cannot list them', async () => {
		const v = await loadSettings(deps({ listError: new MealieError('x', null) }));
		expect(v.organizers).toBeNull();
		expect(v.resolved).toBeNull();
	});

	it('saveSettings rejects the same Mealie tag for two concepts', () => {
		const d = deps();
		const mealie = {
			...SPANISH.mealie,
			tags: { ...SPANISH.mealie.tags, fish: 'pescado', 'oily-fish': 'pescado' }
		};
		expect(saveSettings(d, { ...SPANISH, mealie })).toEqual({
			ok: false,
			errors: { 'mealie.oily-fish': 'Etiqueta repetida: ya se usa para «Pescado»' }
		});
	});

	it('loadSettings reports a Mealie failure without throwing, other errors propagate', async () => {
		const v = await loadSettings(deps({ pingError: new MealieError('x', 401) }));
		expect(v.mealie).toEqual({ ok: false, status: 401 });
		await expect(loadSettings(deps({ pingError: new Error('bug') }))).rejects.toThrow('bug');
	});

	it('saveSettings stores a valid config and drops zero quotas', () => {
		const d = deps();
		const c = config({
			quotas: [
				{ tag: 'legumes', count: 4 },
				{ tag: 'meat', count: 0 },
				{ tag: 'eggs', count: 4 }
			]
		});
		expect(saveSettings(d, c)).toEqual({ ok: true });
		expect(getConfig(d.db).quotas).toEqual([
			{ tag: 'legumes', count: 4 },
			{ tag: 'eggs', count: 4 }
		]);
	});

	it('saveSettings reports the total when it is not the planned meals and saves nothing', () => {
		const d = deps();
		const c = config();
		c.quotas[0].count = 2;
		expect(saveSettings(d, c)).toEqual({
			ok: false,
			errors: { total: 'El reparto debe sumar 8 comidas (ahora 7)' }
		});
		expect(getConfig(d.db)).toEqual(SPANISH);
	});

	it('saveSettings maps field errors, including NaN, to field keys', () => {
		const c = config({
			members: [{ name: ' ', factor: NaN }],
			varietyWeeks: -1,
			favoriteWeight: 0
		});
		c.quotas[1].count = NaN;
		const r = saveSettings(deps(), c);
		expect(r.ok).toBe(false);
		if (r.ok) return;
		expect(Object.keys(r.errors).sort()).toEqual(
			[
				'favoriteWeight',
				'members.0.factor',
				'members.0.name',
				'quota.oily-fish',
				'total',
				'varietyWeeks'
			].sort()
		);
	});

	it('saveSettings rejects an empty member list, a bad meal, session day or language', () => {
		expect(saveSettings(deps(), config({ members: [] }))).toMatchObject({
			ok: false,
			errors: { members: 'Añade al menos un miembro' }
		});
		const c = config({
			plannedMeals: [...SPANISH.plannedMeals.slice(1), { weekday: 9, meal: 'lunch' }]
		} as unknown as Partial<HouseholdConfig>);
		expect(saveSettings(deps(), c)).toMatchObject({
			ok: false,
			errors: { plannedMeals: 'Comida no válida' }
		});
		expect(
			saveSettings(deps(), config({ mainSessionDay: 9 } as unknown as Partial<HouseholdConfig>))
		).toMatchObject({ ok: false, errors: { mainSessionDay: 'Elige un día' } });
		const none = config({
			plannedMeals: [],
			quotas: SPANISH.quotas.map((q) => ({ ...q, count: 0 }))
		});
		expect(saveSettings(deps(), none)).toMatchObject({
			ok: false,
			errors: { plannedMeals: 'Marca al menos una comida' }
		});
		expect(saveSettings(deps(), config({ secondSessionDay: 0 }))).toMatchObject({
			ok: false,
			errors: { secondSessionDay: 'Elige otro día o «Ninguna»' }
		});
		expect(
			saveSettings(deps(), config({ language: 'fr' } as unknown as Partial<HouseholdConfig>))
		).toMatchObject({ ok: false, errors: { language: 'Elige un idioma' } });
		expect(
			saveSettings(deps(), config({ cookingMode: 'x' } as unknown as Partial<HouseholdConfig>))
		).toMatchObject({ ok: false, errors: { cookingMode: 'Elige una forma de cocinar' } });
	});

	it('importSettings stores a valid file and rejects invalid JSON or schema', () => {
		const d = deps();
		const c = config({ varietyWeeks: 5 });
		expect(importSettings(d, JSON.stringify(c))).toEqual({ ok: true });
		expect(getConfig(d.db).varietyWeeks).toBe(5);
		const bad = { ok: false, errors: {}, formError: 'Archivo de configuración no válido' };
		expect(importSettings(d, '{nope')).toEqual(bad);
		expect(importSettings(d, JSON.stringify({ members: [] }))).toEqual(bad);
		expect(getConfig(d.db).varietyWeeks).toBe(5);
	});
});

describe('flexible week', () => {
	const SATURDAY = '2026-11-14';
	const deps = (db = spanishDb(), recipes: Recipe[] = LIBRARY) => ({
		db,
		client: fakeClient({ recipes }).client,
		today: '2026-11-17'
	});
	const saturdayConfig = (over: Partial<HouseholdConfig> = {}): HouseholdConfig => ({
		...structuredClone(SPANISH),
		mainSessionDay: 6,
		secondSessionDay: 2,
		...over
	});

	it('resolves the week from the main session day', () => {
		const d = deps();
		saveConfig(d.db, saturdayConfig());
		expect(resolveWeek(d, null)).toEqual({
			weekStart: SATURDAY,
			prevWeek: '2026-11-07',
			nextWeek: '2026-11-21',
			history: false
		});
		expect(resolveWeek(d, '2026-11-21').weekStart).toBe('2026-11-21');
		expect(resolveWeek(d, '2026-11-22').weekStart).toBe(SATURDAY);
		expect(resolveWeek(d, 'hoy').weekStart).toBe(SATURDAY);
	});

	it('keeps a stored week with the old start as history', async () => {
		const d = deps();
		await generateDraft(d, WEEK, 1);
		saveConfig(d.db, saturdayConfig());
		expect(resolveWeek(d, WEEK)).toEqual({
			weekStart: WEEK,
			prevWeek: SATURDAY,
			nextWeek: '2026-11-21',
			history: true
		});
		await expect(generateDraft(d, WEEK, 2)).rejects.toBeInstanceOf(HistoryWeekError);
		await expect(swapDraftSlot(d, WEEK, { day: 1, meal: 'dinner' }, 2)).rejects.toBeInstanceOf(
			HistoryWeekError
		);
		await expect(togglePin(d, WEEK, { day: 1, meal: 'dinner' })).rejects.toBeInstanceOf(
			HistoryWeekError
		);
		expect(resolveWeek(d, '2026-11-08').weekStart).toBe(WEEK);
	});

	it('shows the stored week in progress after the main day changes', async () => {
		const d = deps();
		await generateDraft(d, WEEK, 1);
		saveConfig(d.db, saturdayConfig());
		expect(resolveWeek(d, null)).toMatchObject({ weekStart: WEEK, history: true });
		expect(resolveWeek(d, SATURDAY)).toMatchObject({ weekStart: SATURDAY, history: false });
	});

	it('releases the freezer item of a pin on a meal no longer planned', async () => {
		const d = deps();
		const id = addFreezerItem(d.db, {
			recipeId: 'lentejas',
			recipeName: 'lentejas',
			portions: 3.1,
			frozenOn: '2026-10-01',
			bestBefore: '2027-01-01',
			reservedFor: { weekStart: WEEK, slot: { day: 6, meal: 'lunch' } }
		});
		saveDraft(d.db, {
			weekStart: WEEK,
			plan: {
				weekStart: WEEK,
				slots: [{ ...rs(6, 'lunch', 'lentejas', id), pinned: true }],
				unmet: [],
				meals: MEALS,
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});
		const c = structuredClone(SPANISH);
		c.plannedMeals = c.plannedMeals.filter((m) => !(m.weekday === 6 && m.meal === 'lunch'));
		c.quotas[0].count -= 1;
		expect(saveSettings(d, c)).toEqual({ ok: true });
		await generateDraft(d, WEEK, 1);
		expect(listFreezer(d.db, d.today, FACTOR).find((i) => i.id === id)?.reservedFor).toBeNull();
	});

	it('an existing draft keeps its meals after the settings change', async () => {
		const d = deps();
		const before = await generateDraft(d, WEEK, 1);
		const c = structuredClone(SPANISH);
		c.plannedMeals.push({ weekday: 1, meal: 'lunch' });
		c.quotas[0].count += 1;
		expect(saveSettings(d, c)).toEqual({ ok: true });
		expect((await loadWeek(d, WEEK)).week?.plan.meals).toEqual(before.plan.meals);
		const again = await generateDraft(d, WEEK, 1);
		expect(again.plan.meals).toContainEqual({ day: 1, meal: 'lunch' });
	});

	it('names shopping lists from real dates', async () => {
		const db = spanishDb();
		saveConfig(db, saturdayConfig());
		saveDraft(db, {
			weekStart: SATURDAY,
			plan: {
				weekStart: SATURDAY,
				slots: [rs(0, 'dinner', 'r1'), rs(5, 'dinner', 'r6')],
				unmet: [],
				meals: [
					{ day: 0, meal: 'dinner' },
					{ day: 5, meal: 'dinner' }
				],
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});
		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today: SATURDAY }, SATURDAY);
		expect(fake.lists.map((l) => l.name)).toEqual(['Compra sábado 14/11', 'Compra martes 17/11']);
	});
});

describe('clearData', () => {
	async function confirmed(today = TODAY) {
		const { db, frozenId } = setup();
		const fake = fakeClient();
		await confirmWeek({ db, client: fake.client, today }, WEEK);
		saveDraft(db, { weekStart: '2026-11-22', plan: weekPlan(frozenId), cookDouble: [] });
		return { db, frozenId, ...fake };
	}

	it('clearSummary counts only the selected targets', async () => {
		const { db, client } = await confirmed();
		const deps = { db, client, today: TODAY };
		const items = listFreezer(db, TODAY, FACTOR).length;
		expect(clearSummary(deps, ['weeks', 'freezer', 'config'])).toEqual({
			weeks: 2,
			confirmedWeeks: 1,
			freezerItems: items,
			config: true
		});
		expect(clearSummary(deps, ['freezer'])).toEqual({
			weeks: null,
			confirmedWeeks: 0,
			freezerItems: items,
			config: false
		});
	});

	it('clearing weeks deletes them and their Mealie entries, keeping settings', async () => {
		const { db, client, log } = await confirmed();
		saveConfig(db, { ...SPANISH, varietyWeeks: 5 });
		const refs = getWeek(db, WEEK)!.mealie!;
		log.length = 0;
		await clearData({ db, client, today: TODAY }, ['weeks']);
		expect(getWeek(db, WEEK)).toBeNull();
		expect(getWeek(db, '2026-11-22')).toBeNull();
		expect(log).toEqual([
			...refs.planEntryIds.map((id) => `delete-entry ${id}`),
			...refs.shoppingListIds.map((id) => `delete-list ${id}`)
		]);
		expect(getConfig(db).varietyWeeks).toBe(5);
		expect(listFreezer(db, TODAY, FACTOR).length).toBeGreaterThan(0);
	});

	it('clearing weeks consumes past reservations and frees the rest', async () => {
		const { db, client, frozenId } = await confirmed();
		const later = '2026-11-20'; // Thursday's frozen slot has passed, Saturday's has not
		await clearData({ db, client, today: later }, ['weeks']);
		const items = listFreezer(db, later, FACTOR);
		expect(items.every((i) => i.reservedFor === null)).toBe(true);
		expect(items.find((i) => i.id === frozenId)?.portions).toBe(3.1);
		expect(items.some((i) => i.recipeId === 'r5')).toBe(false);
		const owned = db
			.prepare('SELECT COUNT(*) AS n FROM freezer_items WHERE created_by_week IS NOT NULL')
			.get() as { n: number };
		expect(owned.n).toBe(0);
	});

	it('ignores Mealie entries that are already gone', async () => {
		const { db, client } = await confirmed();
		const w = getWeek(db, WEEK)!;
		markConfirmed(db, WEEK, { ...w.mealie!, planEntryIds: ['gone'] }, '2026-11-14T10:00:00Z');
		await clearData({ db, client, today: TODAY }, ['weeks']);
		expect(getWeek(db, WEEK)).toBeNull();
	});

	it('a Mealie failure deletes nothing', async () => {
		const { db, frozenId } = await confirmed();
		const failing = fakeClient({ failDelete: true }).client;
		const before = freezerSnapshot(db);
		await expect(
			clearData({ db, client: failing, today: TODAY }, ['weeks', 'freezer', 'config'])
		).rejects.toBeInstanceOf(MealieError);
		expect(getWeek(db, WEEK)).not.toBeNull();
		expect(freezerSnapshot(db)).toEqual(before);
		expect(frozenId).toBeGreaterThan(0);
	});

	it('clearing everything keeps the session secret', async () => {
		const { db, client } = await confirmed();
		const secret = sessionSecret(db);
		await clearData({ db, client, today: TODAY }, ['weeks', 'freezer', 'config']);
		expect(sessionSecret(db).equals(secret)).toBe(true);
	});

	it('clearing the freezer keeps weeks working', async () => {
		const { db, client } = await confirmed();
		await clearData({ db, client, today: TODAY }, ['freezer']);
		expect(listFreezer(db, TODAY, FACTOR)).toEqual([]);
		const deps = { db, client, today: TODAY };
		await expect(loadWeek(deps, WEEK)).resolves.toBeTruthy();
		await expect(confirmWeek(deps, WEEK)).resolves.toBeTruthy();
		await expect(generateDraft(deps, '2026-11-22', 7)).resolves.toBeTruthy();
		expect(getWeek(db, WEEK)).not.toBeNull();
	});

	it('a freezer item added after clearing is never taken by a kept week', async () => {
		const { db, client } = await confirmed();
		await clearData({ db, client, today: TODAY }, ['freezer']);
		const fresh = addFreezerItem(db, {
			recipeId: 'r9',
			recipeName: 'Nuevo',
			portions: 3.1,
			frozenOn: TODAY,
			bestBefore: '2027-01-01',
			reservedFor: null
		});
		await confirmWeek({ db, client, today: TODAY }, WEEK);
		expect(listFreezer(db, TODAY, FACTOR).find((i) => i.id === fresh)?.reservedFor).toBeNull();
	});

	it('a Mealie failure on a later week leaves the earlier ones unconfirmed', async () => {
		const { db, client } = await confirmed();
		const { client: second } = fakeClient();
		await confirmWeek({ db, client: second, today: TODAY }, '2026-11-22');
		const laterIds = new Set(getWeek(db, '2026-11-22')!.mealie!.planEntryIds);
		const failing: MealieClient = {
			...client,
			async deletePlanEntry(id) {
				if (laterIds.has(id)) throw new MealieError('boom', 500);
			}
		};
		await expect(clearData({ db, client: failing, today: TODAY }, ['weeks'])).rejects.toThrow();
		expect(getWeek(db, WEEK)!.confirmedAt).toBeNull();
		expect(getWeek(db, '2026-11-22')!.confirmedAt).not.toBeNull();
	});

	it('waits for a confirmation in progress before clearing', async () => {
		const { db, client, log } = await confirmed();
		const deps = { db, client, today: TODAY };
		log.length = 0;
		const confirming = confirmWeek(deps, '2026-11-22');
		await clearData(deps, ['weeks']);
		await confirming;
		expect(getWeek(db, '2026-11-22')).toBeNull();
		const created = log.filter((l) => l.startsWith('create-')).map((l) => l.split(' ')[1]);
		const deleted = log.filter((l) => l.startsWith('delete-')).map((l) => l.split(' ')[1]);
		expect(created.length).toBeGreaterThan(0);
		expect(deleted).toEqual(expect.arrayContaining(created));
		const owned = db
			.prepare('SELECT COUNT(*) AS n FROM freezer_items WHERE created_by_week IS NOT NULL')
			.get() as { n: number };
		expect(owned.n).toBe(0);
	});

	it('clearing weeks drops dishes frozen by sessions that have not happened', async () => {
		const { db, client, frozenId } = await confirmed();
		await clearData({ db, client, today: TODAY }, ['weeks']);
		expect(listFreezer(db, TODAY, FACTOR).map((i) => i.id)).toEqual([frozenId]);
	});

	it('clearing the settings brings back the defaults', async () => {
		const { db, client } = await confirmed();
		saveConfig(db, { ...SPANISH, varietyWeeks: 5 });
		await clearData({ db, client, today: TODAY }, ['config']);
		expect(getConfig(db)).toEqual(defaultConfig('es'));
		expect(getWeek(db, WEEK)).not.toBeNull();
	});
});

describe('favourites', () => {
	it('the week says when Mealie rejected the favourites query', async () => {
		const deps = (favoritesFailed: boolean) => ({
			db: spanishDb(),
			client: fakeClient({ favoritesFailed }).client,
			today: TODAY
		});
		expect((await loadWeek(deps(true), WEEK)).favoritesFailed).toBe(true);
		expect((await loadWeek(deps(false), WEEK)).favoritesFailed).toBe(false);
	});
});

describe('day-to-day cooking', () => {
	const bare = recipe('bare', { fridgeDays: null, freezable: null });
	const daily = (db: DatabaseSync) => saveConfig(db, { ...SPANISH, cookingMode: 'daily' });

	it('only batch cooking reports a recipe without keeping data', async () => {
		const db = spanishDb();
		const deps = { db, client: fakeClient({ recipes: [bare], issues: [] }).client, today: TODAY };
		expect((await loadWeek(deps, WEEK)).issues).toEqual([
			{
				slug: 'bare',
				name: 'Receta bare',
				requirements: ['baby-safe'],
				problems: ['fridgeDays', 'freezable']
			}
		]);
		daily(db);
		expect((await loadWeek(deps, WEEK)).issues).toEqual([]);
	});

	it('plans a recipe without keeping data only when cooking day to day', async () => {
		const db = spanishDb();
		const deps = { db, client: fakeClient({ recipes: [bare], issues: [] }).client, today: TODAY };
		expect((await generateDraft(deps, WEEK, 1)).plan.slots).toEqual([]);
		daily(db);
		const plan = (await generateDraft(deps, WEEK, 1)).plan;
		expect(plan.mode).toBe('daily');
		expect(plan.slots.map((s) => s.recipeId)).toContain('bare');
	});

	it('swapping a dish follows the mode the week was planned in', async () => {
		const db = spanishDb();
		saveDraft(db, {
			weekStart: WEEK,
			plan: {
				weekStart: WEEK,
				slots: [rs(1, 'dinner', 'r1')],
				unmet: [],
				meals: MEALS,
				secondSessionDay: null,
				mode: 'daily'
			},
			cookDouble: []
		});
		const client = fakeClient({ recipes: [recipe('r1'), bare], issues: [] }).client;
		const { week, swapped } = await swapDraftSlot(
			{ db, client, today: TODAY },
			WEEK,
			{ day: 1, meal: 'dinner' },
			1
		);
		expect(swapped).toBe(true);
		expect(week.plan.slots.map((s) => s.recipeId)).toEqual(['bare']);
	});

	it('confirming makes one shopping list for the week and freezes nothing', async () => {
		const db = spanishDb();
		daily(db);
		const fake = fakeClient();
		const deps = { db, client: fake.client, today: TODAY };
		const plan = (await generateDraft(deps, WEEK, 1)).plan;
		await confirmWeek(deps, WEEK);
		expect(fake.lists.map((l) => l.name)).toEqual(['Compra semana 15/11']);
		expect(new Set(fake.lists[0].items.map((i) => i.recipeId))).toEqual(
			new Set(plan.slots.map((s) => s.recipeId))
		);
		expect(listFreezer(db, TODAY, FACTOR)).toEqual([]);
	});

	it('keeps a pinned freezer dish, reserved and thawed', async () => {
		const db = spanishDb();
		const frozen = addFreezerItem(db, {
			recipeId: 'r7',
			recipeName: 'Receta r7',
			portions: 3.1,
			frozenOn: '2026-10-01',
			bestBefore: '2027-01-01',
			reservedFor: null
		});
		saveDraft(db, {
			weekStart: WEEK,
			plan: {
				weekStart: WEEK,
				slots: [{ ...rs(2, 'dinner', 'r7', frozen), pinned: true }],
				unmet: [],
				meals: MEALS,
				secondSessionDay: 3,
				mode: 'batch'
			},
			cookDouble: []
		});
		daily(db);
		const fake = fakeClient();
		const deps = { db, client: fake.client, today: TODAY };
		const plan = (await generateDraft(deps, WEEK, 1)).plan;
		expect(plan.slots.find((s) => s.recipeId === 'r7')?.freezerItemId).toBe(frozen);
		await confirmWeek(deps, WEEK);
		expect(listFreezer(db, TODAY, FACTOR).map((i) => i.reservedFor)).toEqual([
			{ weekStart: WEEK, slot: { day: 2, meal: 'dinner' } }
		]);
		expect(fake.entries.map((e) => e.title)).toContain('Descongelar: Receta r7');
	});
});
