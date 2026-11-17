import { describe, expect, it } from 'vitest';
import { householdFactor, recipeScale } from './portions';
import { DEFAULT_CONFIG, WEEK_SLOTS, type Recipe } from './types';
import { createRng, weightedPick } from './random';

const r: Recipe = {
	id: 'r1',
	slug: 'r1',
	name: 'R1',
	servings: 4,
	tags: [],
	fridgeDays: 3,
	freezable: false,
	freezerMonths: null,
	toddlerNotes: null,
	requirements: ['apto-bebe'],
	favorite: false,
	ingredients: [],
	baseRecipeIds: [],
	hasImage: false
};

describe('portions', () => {
	it('sums the household factor', () => {
		expect(householdFactor(DEFAULT_CONFIG.members)).toBe(3.1);
	});
	it('scales a recipe', () => {
		expect(recipeScale(3.1, { ...r, servings: 4 })).toBe(0.78);
	});
});

describe('types', () => {
	it('has 14 slots and default quotas summing the planned meals', () => {
		expect(WEEK_SLOTS).toHaveLength(14);
		expect(DEFAULT_CONFIG.quotas.reduce((s, q) => s + q.count, 0)).toBe(
			DEFAULT_CONFIG.plannedMeals.length
		);
	});
});

describe('random', () => {
	it('never picks zero-weight items', () => {
		const rng = createRng(1);
		for (let i = 0; i < 100; i++) {
			expect(weightedPick(['a', 'b'], (t) => (t === 'a' ? 0 : 1), rng)).toBe('b');
		}
	});
	it('returns undefined for an empty list', () => {
		expect(weightedPick([], () => 1, createRng(1))).toBeUndefined();
	});
	it('is deterministic per seed', () => {
		expect(createRng(5)()).toBe(createRng(5)());
	});
});
