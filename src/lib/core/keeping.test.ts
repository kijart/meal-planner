import { describe, expect, it } from 'vitest';
import { canServe, cookingDayFor } from './keeping';
import type { Recipe } from './types';

const base: Recipe = {
	id: 'r1',
	slug: 'r1',
	name: 'Test',
	servings: 4,
	tags: [],
	fridgeDays: 3,
	freezable: false,
	freezerMonths: null,
	toddlerNotes: null,
	requirements: ['baby-safe'],
	favorite: false,
	ingredients: [],
	baseRecipeIds: [],
	hasImage: false
};
const r = (fridgeDays: number, freezable: boolean): Recipe => ({ ...base, fridgeDays, freezable });

describe('cookingDayFor', () => {
	it('treats a recipe without keeping data as eaten the day it is cooked', () => {
		const bare = { ...base, fridgeDays: null, freezable: null };
		expect(cookingDayFor(bare, [0], null)).toEqual({ cookDay: 0, frozenDays: [] });
		expect(cookingDayFor(bare, [1], null)).toBeNull();
	});

	it('cooks on Sunday when every eat day is within fridgeDays', () => {
		expect(cookingDayFor(r(4, false), [2], 3)).toEqual({ cookDay: 0, frozenDays: [] });
	});
	it('freezes the eat days beyond fridgeDays for freezable dishes', () => {
		expect(cookingDayFor(r(3, true), [1, 5], 3)).toEqual({ cookDay: 0, frozenDays: [5] });
	});
	it('cooks mid-week when not freezable and mid-week reaches all eat days', () => {
		expect(cookingDayFor(r(3, false), [5], 3)).toEqual({ cookDay: 3, frozenDays: [] });
	});
	it('returns null when no third session exists', () => {
		expect(cookingDayFor(r(1, false), [6], 3)).toBeNull();
	});
	it('returns null when no session reaches both eat days', () => {
		expect(cookingDayFor(r(3, false), [1, 5], 3)).toBeNull();
	});
	it('without a second session a late non-freezable dish cannot be served', () => {
		expect(cookingDayFor(r(2, false), [5], null)).toBeNull();
		expect(cookingDayFor(r(2, false), [5], 3)).toEqual({ cookDay: 3, frozenDays: [] });
	});
	it('serves same-day Sunday with fridgeDays 0', () => {
		expect(cookingDayFor(r(0, false), [0], 3)).toEqual({ cookDay: 0, frozenDays: [] });
	});
});

describe('canServe', () => {
	it('mirrors cookingDayFor', () => {
		expect(canServe(r(3, false), [5], 3)).toBe(true);
		expect(canServe(r(1, false), [6], 3)).toBe(false);
	});
});
