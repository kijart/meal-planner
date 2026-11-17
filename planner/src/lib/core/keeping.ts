import type { Day, Recipe } from './types';

export interface CookingPlan {
	cookDay: Day;
	frozenDays: Day[];
}

// Returns null when the dish cannot be served on those days.
export function cookingDayFor(
	recipe: Recipe,
	eatDays: Day[],
	secondDay: Day | null
): CookingPlan | null {
	const beyondFridge = eatDays.filter((d) => d > recipe.fridgeDays);
	if (beyondFridge.length === 0) return { cookDay: 0, frozenDays: [] };
	if (recipe.freezable) return { cookDay: 0, frozenDays: beyondFridge };
	if (
		secondDay !== null &&
		eatDays.every((d) => d >= secondDay && d - secondDay <= recipe.fridgeDays)
	) {
		return { cookDay: secondDay, frozenDays: [] };
	}
	return null;
}

export function canServe(recipe: Recipe, eatDays: Day[], secondDay: Day | null): boolean {
	return cookingDayFor(recipe, eatDays, secondDay) !== null;
}
