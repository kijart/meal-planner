import { describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { Day, Meal, PlannedSlot, Recipe, WeekPlan } from '../core/types';
import { openDb } from './db/db';
import { addFreezerItem, listFreezer } from './db/freezer-repo';
import { getWeek, recentRecipeIds, saveDraft } from './db/weeks-repo';
import { MealieError, type MealieClient, type PlanEntryInput } from './mealie/client';
import { confirmWeek } from './planner-service';

const WEEK = '2026-11-15'; // Sunday
const TODAY = '2026-11-14';

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
	id,
	slug: id,
	name: `Receta ${id}`,
	servings: 2,
	tags: ['legumbre'],
	fridgeDays: 3,
	freezable: true,
	freezerMonths: 3,
	toddlerNotes: null,
	favorite: false,
	ingredients: [],
	baseRecipeIds: [],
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
		quotaTag: 'legumbre',
		pinned: false,
		freezerItemId
	}) satisfies PlannedSlot;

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
			rs(6, 'lunch', 'r7', freezerItemId),
			{ slot: { day: 6, meal: 'dinner' }, kind: 'free', pinned: false }
		],
		unmet: []
	};
}

interface FakeOptions {
	failPlanEntryAt?: number; // 1-based create call that fails
}

function fakeClient(opts: FakeOptions = {}) {
	const log: string[] = [];
	const entries: PlanEntryInput[] = [];
	const lists: { name: string; items: { recipeId: string; scale: number }[] }[] = [];
	let nextId = 1;
	let creates = 0;
	const client: MealieClient = {
		async ping() {
			return { groupSlug: 'home' };
		},
		async listRecipes() {
			return { recipes: RECIPES, issues: [] };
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

function setup() {
	const db = openDb(':memory:');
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
	listFreezer(db, TODAY).map(({ id: _id, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars

describe('confirmWeek', () => {
	it('throws when no week is stored', async () => {
		const { client } = fakeClient();
		await expect(
			confirmWeek({ db: openDb(':memory:'), client, today: TODAY }, WEEK)
		).rejects.toThrow();
	});

	it('pushes 9 entries plus thaw reminders and one list per session', async () => {
		const { db, frozenId } = setup();
		const fake = fakeClient();
		const week = await confirmWeek({ db, client: fake.client, today: TODAY }, WEEK);

		expect(fake.entries).toHaveLength(11);
		expect(fake.entries[0]).toEqual({
			date: '2026-11-15',
			entryType: 'lunch',
			recipeId: 'r1',
			recipeScale: 1.55
		});
		expect(fake.entries[8]).toEqual({ date: '2026-11-21', entryType: 'dinner', title: 'Libre' });
		expect(fake.entries.slice(9)).toEqual([
			{ date: '2026-11-18', entryType: 'side', title: 'Descongelar: Receta r5' },
			{ date: '2026-11-20', entryType: 'side', title: 'Descongelar: Receta r7' }
		]);
		expect(fake.lists.map((l) => l.name)).toEqual([
			'Compra domingo 15/11',
			'Compra miércoles 18/11'
		]);
		expect(fake.lists[1].items).toEqual([{ recipeId: 'r6', scale: 1.55 }]);

		expect(week.confirmedAt).not.toBeNull();
		expect(week.mealie?.planEntryIds).toHaveLength(11);
		expect(week.mealie?.shoppingListIds).toHaveLength(2);
		expect(getWeek(db, WEEK)).toEqual(week);

		const freezer = listFreezer(db, TODAY);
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

	it('returns the same promise for concurrent calls (double tap)', async () => {
		const { db } = setup();
		const fake = fakeClient();
		const deps = { db, client: fake.client, today: TODAY };
		const [a, b] = await Promise.all([confirmWeek(deps, WEEK), confirmWeek(deps, WEEK)]);
		expect(a).toEqual(b);
		expect(fake.entries).toHaveLength(11);
		expect(fake.lists).toHaveLength(2);
		expect(listFreezer(db, TODAY)).toHaveLength(3);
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

	it('re-confirm keeps an extra item another week reserved, with no duplicate', async () => {
		const { db } = setup();
		const deps = { db, client: fakeClient().client, today: TODAY };
		await confirmWeek(deps, WEEK);
		const extra = listFreezer(db, TODAY).find((i) => i.recipeId === 'r2')!;
		expect(extra.reservedFor).toBeNull();

		const weekB = '2026-11-22';
		saveDraft(db, {
			weekStart: weekB,
			plan: { weekStart: weekB, slots: [rs(1, 'dinner', 'r2', extra.id)], unmet: [] },
			cookDouble: []
		});
		await confirmWeek(deps, weekB);
		await confirmWeek(deps, WEEK);

		const r2Items = listFreezer(db, TODAY).filter((i) => i.recipeId === 'r2');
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
		expect(fake.entries).toHaveLength(11);
	});

	it('a Mealie failure during push cleans up and leaves the week and freezer untouched', async () => {
		const { db } = setup();
		const before = listFreezer(db, TODAY);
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
		expect(listFreezer(db, TODAY)).toEqual(before);
	});
});
