import type { Day, Recipe } from './types';

export interface CookingPlan {
	cookDay: Day;
	frozenDays: Day[];
}

// Decides which session cooks a dish eaten on `eatDays`, and which eat days must come from the freezer.
// Returns null when the dish cannot be served on those days.
export function cookingDayFor(recipe: Recipe, eatDays: Day[], midweekDay: Day): CookingPlan | null {
	const beyondFridge = eatDays.filter((d) => d > recipe.fridgeDays);
	if (beyondFridge.length === 0) return { cookDay: 0, frozenDays: [] };
	if (recipe.freezable) return { cookDay: 0, frozenDays: beyondFridge };
	if (eatDays.every((d) => d >= midweekDay && d - midweekDay <= recipe.fridgeDays)) {
		return { cookDay: midweekDay, frozenDays: [] };
	}
	return null;
}

export function canServe(recipe: Recipe, eatDays: Day[], midweekDay: Day): boolean {
	return cookingDayFor(recipe, eatDays, midweekDay) !== null;
}
