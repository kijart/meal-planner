import { describe, expect, it } from 'vitest';
import { generateWeek, swapSlot, type GenerateInput } from './generate';
import { LIBRARY, LONE_LEGUMBRE } from './generate.fixtures';
import { canServe } from './keeping';
import { createRng } from './random';
import {
	DEFAULT_CONFIG,
	type Day,
	type FreezerItem,
	type PlannedSlot,
	type WeekPlan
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
	...overrides
});

const recipeSlots = (plan: WeekPlan): RecipeSlot[] =>
	plan.slots.filter((s): s is RecipeSlot => s.kind === 'recipe');

const countBy = (plan: WeekPlan, tag: string) =>
	recipeSlots(plan).filter((s) => s.quotaTag === tag).length;

// Checks every hard rule of a generated plan.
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
			expect(canServe(byId.get(id)!, eatDays, input.config.midweekSessionDay)).toBe(true);
		}
	}
}

describe('generateWeek', () => {
	const input = baseInput();
	const plan = generateWeek(input, createRng(42));

	it('fills all 9 slots and meets every quota', () => {
		expect(plan.slots).toHaveLength(9);
		expect(plan.unmet).toEqual([]);
		expect(plan.weekStart).toBe('2026-11-15');
	});

	it('meets the quota counts per slot and leaves Saturday dinner free', () => {
		expect(countBy(plan, 'legumbre')).toBe(3);
		expect(countBy(plan, 'pescado') + countBy(plan, 'pescado-azul')).toBe(2);
		expect(countBy(plan, 'pescado-azul')).toBeGreaterThanOrEqual(1);
		expect(countBy(plan, 'huevo')).toBe(2);
		expect(countBy(plan, 'carne-blanca')).toBe(1);
		expect(plan.slots.find((s) => s.slot.day === 6 && s.slot.meal === 'dinner')).toEqual({
			slot: { day: 6, meal: 'dinner' },
			kind: 'free',
			pinned: false
		});
	});

	it('keeps every recipe slot servable, varied and within repeat limits', () => {
		expectRulesHold(plan, input);
	});

	it('places a freezer item even when its recipe is in the variety window', () => {
		const frozen = recipeSlots(plan).filter((s) => s.freezerItemId !== null);
		expect(frozen).toHaveLength(1);
		expect(frozen[0]).toMatchObject({
			recipeId: 'tortilla-patata',
			quotaTag: 'huevo',
			freezerItemId: 7
		});
	});

	it('keeps pinned slots and counts them toward the quota', () => {
		const pin: PlannedSlot = {
			slot: { day: 2, meal: 'dinner' },
			kind: 'recipe',
			recipeId: 'lentejas',
			quotaTag: 'legumbre',
			pinned: true,
			freezerItemId: null
		};
		const pinnedInput = baseInput({ pinned: [pin] });
		const pinnedPlan = generateWeek(pinnedInput, createRng(42));
		expect(pinnedPlan.slots.find((s) => s.slot.day === 2 && s.slot.meal === 'dinner')).toEqual(pin);
		const generatedLegumbre = recipeSlots(pinnedPlan).filter(
			(s) => s.quotaTag === 'legumbre' && !s.pinned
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
		const recipes = [...LIBRARY.filter((r) => !r.tags.includes('legumbre')), LONE_LEGUMBRE];
		const smallInput = baseInput({ recipes });
		const smallPlan = generateWeek(smallInput, createRng(42));
		const unmet = smallPlan.unmet.find((u) => u.tag === 'legumbre');
		expect(unmet).toBeDefined();
		expect(unmet!.missing).toBeGreaterThanOrEqual(1);
		expectRulesHold(smallPlan, smallInput);
	});

	it('is deterministic for the same seed', () => {
		expect(generateWeek(baseInput(), createRng(42))).toEqual(plan);
	});

	it('sorts slots by day, lunch before dinner', () => {
		const order = plan.slots.map((s) => s.slot.day * 2 + (s.slot.meal === 'dinner' ? 1 : 0));
		expect(order).toEqual([...order].sort((a, b) => a - b));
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
