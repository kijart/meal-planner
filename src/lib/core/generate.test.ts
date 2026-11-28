import { describe, expect, it } from 'vitest';
import { generateWeek, swapSlot, type GenerateInput } from './generate';
import { LIBRARY, LONE_LEGUMBRE } from './generate.fixtures';
import { canServe } from './keeping';
import { createRng } from './random';
import { plannedSlots } from './week-days';
import {
	DEFAULT_CONFIG,
	type Day,
	type FreezerItem,
	type PlannedSlot,
	type Recipe,
	type WeekPlan,
	WEEK_SLOTS
} from './types';

type RecipeSlot = Extract<PlannedSlot, { kind: 'recipe' }>;

const FROZEN_TORTILLA: FreezerItem = {
	id: 7,
	recipeId: 'tortilla-patata',
	recipeName: 'tortilla-patata',
	portions: 3,
	frozenOn: '2026-10-25',
	bestBefore: '2027-01-25',
	reservedFor: null
};

const baseInput = (overrides: Partial<GenerateInput> = {}): GenerateInput => ({
	weekStart: '2026-11-15',
	recipes: LIBRARY,
	config: DEFAULT_CONFIG,
	recentRecipeIds: new Set(['tortilla-patata', 'garbanzos-espinacas', 'salmon-horno']),
	freezer: [FROZEN_TORTILLA],
	pinned: [],
	meals: plannedSlots(DEFAULT_CONFIG),
	secondSessionDay: 3,
	mode: 'batch',
	...overrides
});

const recipeSlots = (plan: WeekPlan): RecipeSlot[] =>
	plan.slots.filter((s): s is RecipeSlot => s.kind === 'recipe');

const countBy = (plan: WeekPlan, tag: string) =>
	recipeSlots(plan).filter((s) => s.quotaTag === tag).length;

function expectRulesHold(plan: WeekPlan, input: GenerateInput) {
	const byId = new Map(input.recipes.map((r) => [r.id, r]));
	const slots = recipeSlots(plan);
	for (const s of slots) {
		const recipe = byId.get(s.recipeId)!;
		expect(recipe.tags).toContain(s.quotaTag);
		if (s.freezerItemId === null) expect(input.recentRecipeIds.has(s.recipeId)).toBe(false);
	}
	for (const id of new Set(slots.map((s) => s.recipeId))) {
		const uses = slots.filter((s) => s.recipeId === id);
		expect(uses.length).toBeLessThanOrEqual(2);
		if (uses.length === 2) {
			expect(Math.abs(uses[0].slot.day - uses[1].slot.day)).toBeGreaterThanOrEqual(2);
		}
		const fresh = uses.filter((s) => s.freezerItemId === null);
		if (fresh.length > 0) {
			const eatDays: Day[] = fresh.map((s) => s.slot.day);
			expect(canServe(byId.get(id)!, eatDays, input.secondSessionDay)).toBe(true);
		}
	}
}

describe('generateWeek', () => {
	const input = baseInput();
	const plan = generateWeek(input, createRng(42));

	it('fills the 8 planned meals and meets every quota', () => {
		expect(plan.slots).toHaveLength(8);
		expect(plan.meals).toEqual(input.meals);
		expect(plan.secondSessionDay).toBe(3);
		expect(plan.unmet).toEqual([]);
		expect(plan.weekStart).toBe('2026-11-15');
	});

	it('meets the quota counts per slot and leaves Saturday dinner out', () => {
		expect(countBy(plan, 'legumes')).toBe(3);
		expect(countBy(plan, 'fish') + countBy(plan, 'oily-fish')).toBe(2);
		expect(countBy(plan, 'oily-fish')).toBeGreaterThanOrEqual(1);
		expect(countBy(plan, 'eggs')).toBe(2);
		expect(countBy(plan, 'white-meat')).toBe(1);
		expect(plan.slots.find((s) => s.slot.day === 6 && s.slot.meal === 'dinner')).toBeUndefined();
	});

	it('keeps every recipe slot servable, varied and within repeat limits', () => {
		expectRulesHold(plan, input);
	});

	it('places a freezer item even when its recipe is in the variety window', () => {
		const frozen = recipeSlots(plan).filter((s) => s.freezerItemId !== null);
		expect(frozen).toHaveLength(1);
		expect(frozen[0]).toMatchObject({
			recipeId: 'tortilla-patata',
			quotaTag: 'eggs',
			freezerItemId: 7
		});
	});

	it('keeps pinned slots and counts them toward the quota', () => {
		const pin: PlannedSlot = {
			slot: { day: 2, meal: 'dinner' },
			kind: 'recipe',
			recipeId: 'lentejas',
			quotaTag: 'legumes',
			pinned: true,
			freezerItemId: null
		};
		const pinnedInput = baseInput({ pinned: [pin] });
		const pinnedPlan = generateWeek(pinnedInput, createRng(42));
		expect(pinnedPlan.slots.find((s) => s.slot.day === 2 && s.slot.meal === 'dinner')).toEqual(pin);
		const generatedLegumbre = recipeSlots(pinnedPlan).filter(
			(s) => s.quotaTag === 'legumes' && !s.pinned
		);
		expect(generatedLegumbre).toHaveLength(2);
		expect(pinnedPlan.unmet).toEqual([]);
		expectRulesHold(pinnedPlan, pinnedInput);
	});

	it('picks favourites about twice as often as other recipes', () => {
		const rng = createRng(42);
		const favInput = baseInput({ recentRecipeIds: new Set(), freezer: [] });
		let favourite = 0;
		let other = 0;
		for (let i = 0; i < 2000; i++) {
			const ids = recipeSlots(generateWeek(favInput, rng)).map((s) => s.recipeId);
			if (ids.includes('pollo-limon')) favourite++;
			if (ids.includes('pollo-curry')) other++;
		}
		const ratio = favourite / other;
		expect(ratio).toBeGreaterThanOrEqual(1.6);
		expect(ratio).toBeLessThanOrEqual(2.4);
	});

	it('reports an unmet quota instead of breaking a rule', () => {
		const recipes = [...LIBRARY.filter((r) => !r.tags.includes('legumes')), LONE_LEGUMBRE];
		const smallInput = baseInput({ recipes });
		const smallPlan = generateWeek(smallInput, createRng(42));
		const unmet = smallPlan.unmet.find((u) => u.tag === 'legumes');
		expect(unmet).toBeDefined();
		expect(unmet!.missing).toBeGreaterThanOrEqual(1);
		expectRulesHold(smallPlan, smallInput);
	});

	it('fills only the given meals, including weekday lunches', () => {
		const all = baseInput({
			meals: WEEK_SLOTS,
			config: {
				...DEFAULT_CONFIG,
				quotas: [
					{ tag: 'legumes', count: 4 },
					{ tag: 'oily-fish', count: 2 },
					{ tag: 'fish', count: 2 },
					{ tag: 'eggs', count: 3 },
					{ tag: 'white-meat', count: 2 },
					{ tag: 'meat', count: 1 }
				]
			}
		});
		const full = generateWeek(all, createRng(42));
		expect(recipeSlots(full)).toHaveLength(14);
		expect(full.meals).toEqual(WEEK_SLOTS);
		expectRulesHold(full, all);
	});

	it('drops pins on meals no longer planned', () => {
		const pin: PlannedSlot = {
			slot: { day: 1, meal: 'lunch' },
			kind: 'recipe',
			recipeId: 'lentejas',
			quotaTag: 'legumes',
			pinned: true,
			freezerItemId: null
		};
		const result = generateWeek(baseInput({ pinned: [pin] }), createRng(42));
		expect(result.slots.find((s) => s.slot.day === 1 && s.slot.meal === 'lunch')).toBeUndefined();
	});

	it('without a second session never places short-keeping non-freezable dishes late', () => {
		const short: Recipe[] = LIBRARY.filter((r) => r.tags.includes('legumes')).map((r) => ({
			...r,
			freezable: false,
			fridgeDays: 2
		}));
		const result = generateWeek(
			baseInput({
				recipes: short,
				freezer: [],
				recentRecipeIds: new Set(),
				meals: WEEK_SLOTS.filter((s) => s.meal === 'dinner'),
				secondSessionDay: null,
				config: { ...DEFAULT_CONFIG, quotas: [{ tag: 'legumes', count: 7 }] }
			}),
			createRng(42)
		);
		for (const s of recipeSlots(result)) expect(s.slot.day).toBeLessThanOrEqual(2);
		expect(result.unmet.reduce((n, u) => n + u.missing, 0)).toBe(4);
	});

	it('is deterministic for the same seed', () => {
		expect(generateWeek(baseInput(), createRng(42))).toEqual(plan);
	});

	it('sorts slots by day, lunch before dinner', () => {
		const order = plan.slots.map((s) => s.slot.day * 2 + (s.slot.meal === 'dinner' ? 1 : 0));
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});
});

describe('day-to-day cooking', () => {
	// Lentils that keep two days and can't be frozen, eaten on the last day of the week.
	const lateLentils = (mode: 'daily' | 'batch') =>
		baseInput({
			recipes: [LONE_LEGUMBRE],
			recentRecipeIds: new Set(),
			freezer: [],
			config: { ...DEFAULT_CONFIG, quotas: [{ tag: 'legumes', count: 1 }] },
			meals: [{ day: 6, meal: 'dinner' }],
			secondSessionDay: null,
			mode
		});

	it('ignores how long a dish keeps', () => {
		expect(generateWeek(lateLentils('batch'), createRng(1)).slots).toEqual([]);
		const plan = generateWeek(lateLentils('daily'), createRng(1));
		expect(plan.mode).toBe('daily');
		expect(plan.slots.map((s) => s.recipeId)).toEqual(['lentejas-unicas']);
	});

	it('swapping a slot keeps the mode the week was planned in', () => {
		const plan = generateWeek(lateLentils('daily'), createRng(1));
		const other = { ...LONE_LEGUMBRE, id: 'otras', slug: 'otras', name: 'otras' };
		const input = { ...lateLentils('batch'), recipes: [LONE_LEGUMBRE, other] };
		const swapped = swapSlot(plan, { day: 6, meal: 'dinner' }, input, createRng(1));
		expect(swapped.slots.map((s) => s.recipeId)).toEqual(['otras']);
	});
});

describe('swapSlot', () => {
	const input = baseInput();
	const plan = generateWeek(input, createRng(42));

	it('changes only the target slot recipe', () => {
		const target = recipeSlots(plan).find((s) => s.freezerItemId === null && !s.pinned)!;
		const swapped = swapSlot(plan, target.slot, input, createRng(1));
		const after = swapped.slots.find(
			(s) => s.slot.day === target.slot.day && s.slot.meal === target.slot.meal
		) as RecipeSlot;
		expect(after.recipeId).not.toBe(target.recipeId);
		expect(after.quotaTag).toBe(target.quotaTag);
		expect(swapped.slots).toHaveLength(plan.slots.length);
		swapped.slots.forEach((s, i) => {
			if (s !== after) expect(s).toEqual(plan.slots[i]);
		});
		expect(swapped.unmet).toEqual(plan.unmet);
		expectRulesHold(swapped, input);
	});

	it('leaves free and pinned slots unchanged', () => {
		expect(swapSlot(plan, { day: 6, meal: 'dinner' }, input, createRng(1))).toBe(plan);
	});

	it('returns the plan unchanged when nothing else fits', () => {
		const lone = { ...input, recipes: [LONE_LEGUMBRE], freezer: [] };
		const lonePlan = generateWeek(lone, createRng(42));
		const target = recipeSlots(lonePlan)[0];
		expect(swapSlot(lonePlan, target.slot, lone, createRng(1))).toBe(lonePlan);
	});
});
