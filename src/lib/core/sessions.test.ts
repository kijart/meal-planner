import { describe, expect, it } from 'vitest';
import { buildSessions } from './sessions';
import { DEFAULT_CONFIG } from './types';
import type { Day, Meal, PlannedSlot, Recipe, WeekPlan } from './types';

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
	id,
	slug: id,
	name: id,
	servings: 2,
	tags: [],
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

const slot = (
	day: Day,
	recipeId: string,
	freezerItemId: number | null = null,
	meal: Meal = 'dinner'
): PlannedSlot => ({
	slot: { day, meal },
	kind: 'recipe',
	recipeId,
	quotaTag: 'legumes',
	pinned: false,
	freezerItemId
});

const planOf = (...slots: PlannedSlot[]): WeekPlan => ({
	weekStart: '2026-11-15',
	slots,
	unmet: [],
	meals: slots.map((s) => s.slot),
	secondSessionDay: 3,
	mode: 'batch'
});

const byId = (...rs: Recipe[]) => new Map(rs.map((r) => [r.id, r]));

describe('buildSessions for day-to-day cooking', () => {
	it('lists every fresh dish once, with nothing frozen, and thaws only freezer dishes', () => {
		const plan = { ...planOf(slot(1, 'a'), slot(5, 'a'), slot(2, 'b', 7)), mode: 'daily' as const };
		const s = buildSessions(plan, byId(recipe('a'), recipe('b')), DEFAULT_CONFIG, new Set(['a']));
		expect(s.second).toBeNull();
		expect(s.main.items).toHaveLength(1);
		expect(s.main.items[0]).toMatchObject({
			recipeId: 'a',
			freezeSlots: [],
			extraFrozenPortions: 0,
			mayNotKeep: false
		});
		expect(s.thawReminders.map((t) => t.recipeId)).toEqual(['b']);
	});
});

describe('buildSessions', () => {
	it('cooks a freezable dish on Sunday, freezes the late slot and adds a thaw reminder', () => {
		const s = buildSessions(
			planOf(slot(1, 'a'), slot(4, 'a')),
			byId(recipe('a')),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(s.main.day).toBe(0);
		expect(s.main.items).toHaveLength(1);
		const item = s.main.items[0];
		expect(item.eatSlots).toEqual([
			{ day: 1, meal: 'dinner' },
			{ day: 4, meal: 'dinner' }
		]);
		expect(item.freezeSlots).toEqual([{ day: 4, meal: 'dinner' }]);
		expect(item.portions).toBe(6.2);
		expect(item.scale).toBe(3.1);
		expect(s.thawReminders).toEqual([{ date: '2026-11-18', recipeId: 'a' }]);
		expect(s.second).toBeNull();
	});

	it('puts a non-freezable late dish in the mid-week session', () => {
		const s = buildSessions(
			planOf(slot(5, 'b')),
			byId(recipe('b', { freezable: false })),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(s.main.items).toEqual([]);
		expect(s.second?.day).toBe(3);
		expect(s.second?.items[0].recipeId).toBe('b');
	});

	it('has no mid-week session when everything is cooked on Sunday', () => {
		const s = buildSessions(planOf(slot(1, 'a')), byId(recipe('a')), DEFAULT_CONFIG, new Set());
		expect(s.second).toBeNull();
	});

	it('adds only a thaw reminder for a freezer slot', () => {
		const s = buildSessions(planOf(slot(2, 'a', 7)), byId(recipe('a')), DEFAULT_CONFIG, new Set());
		expect(s.main.items).toEqual([]);
		expect(s.second).toBeNull();
		expect(s.thawReminders).toEqual([{ date: '2026-11-16', recipeId: 'a' }]);
	});

	it('cookDouble adds a household portion for freezable dishes only', () => {
		const plan = planOf(slot(1, 'a'), slot(2, 'b'));
		const s = buildSessions(
			plan,
			byId(recipe('a'), recipe('b', { freezable: false })),
			DEFAULT_CONFIG,
			new Set(['a', 'b'])
		);
		const [a, b] = s.main.items;
		expect(a.extraFrozenPortions).toBe(3.1);
		expect(a.portions).toBe(6.2);
		expect(b.extraFrozenPortions).toBe(0);
		expect(b.portions).toBe(3.1);
	});

	it('dedupes shared base recipes across items', () => {
		const s = buildSessions(
			planOf(slot(1, 'a'), slot(2, 'b')),
			byId(
				recipe('a', { baseRecipeIds: ['arroz-integral'] }),
				recipe('b', { baseRecipeIds: ['arroz-integral'] })
			),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(s.main.baseRecipeIds).toEqual(['arroz-integral']);
	});

	it("uses the plan's second session day", () => {
		const s = buildSessions(
			{ ...planOf(slot(5, 'b')), secondSessionDay: 4 },
			byId(recipe('b', { freezable: false, fridgeDays: 2 })),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(s.second?.day).toBe(4);
		expect(s.second?.items[0].recipeId).toBe('b');
	});

	it('falls back for an unservable pinned dish and skips unknown recipes', () => {
		const late = buildSessions(
			planOf(slot(5, 'b'), slot(1, 'ghost')),
			byId(recipe('b', { freezable: false, fridgeDays: 1 })),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(late.second?.items[0].freezeSlots).toEqual([]);
		expect(late.second?.items[0].mayNotKeep).toBe(true);
		expect(late.main.items).toEqual([]);
		const mixed = buildSessions(
			planOf(slot(1, 'b'), slot(6, 'b')),
			byId(recipe('b', { freezable: false, fridgeDays: 1 })),
			DEFAULT_CONFIG,
			new Set()
		);
		expect(mixed.main.items[0].freezeSlots).toEqual([]);
		expect(mixed.main.items[0].mayNotKeep).toBe(true);
		const fine = buildSessions(planOf(slot(1, 'a')), byId(recipe('a')), DEFAULT_CONFIG, new Set());
		expect(fine.main.items[0].mayNotKeep).toBe(false);
	});
});
