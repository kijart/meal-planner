import type { Member, Recipe } from './types';

export function round2(x: number): number {
	return Math.round((x + Number.EPSILON) * 100) / 100;
}

export function householdFactor(members: Member[]): number {
	return round2(members.reduce((sum, m) => sum + m.factor, 0));
}

export function recipeScale(portions: number, recipe: Recipe): number {
	return round2(portions / recipe.servings);
}
