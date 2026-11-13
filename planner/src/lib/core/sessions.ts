import { addDays, slotDate } from './dates';
import { cookingDayFor } from './keeping';
import { householdFactor, recipeScale, round2 } from './portions';
import { ALL_SLOTS } from './types';
import type { Day, HouseholdConfig, Recipe, Slot, WeekPlan } from './types';

export interface CookItem {
	recipeId: string;
	portions: number; // adult units
	scale: number; // portions / servings
	eatSlots: Slot[];
	freezeSlots: Slot[];
	extraFrozenPortions: number;
}
export interface Session {
	day: Day;
	items: CookItem[];
	baseRecipeIds: string[]; // deduped across items
}
export interface WeekSessions {
	sunday: Session;
	midweek: Session | null; // only when it has items
	thawReminders: { date: string; recipeId: string }[];
}

const slotIndex = (s: Slot) => ALL_SLOTS.findIndex((a) => a.day === s.day && a.meal === s.meal);

function buildSession(day: Day, items: CookItem[], recipesById: Map<string, Recipe>): Session {
	const sorted = [...items].sort((a, b) => slotIndex(a.eatSlots[0]) - slotIndex(b.eatSlots[0]));
	const bases = new Set<string>();
	for (const item of sorted) {
		for (const id of recipesById.get(item.recipeId)?.baseRecipeIds ?? []) bases.add(id);
	}
	return { day, items: sorted, baseRecipeIds: [...bases] };
}

export function buildSessions(
	plan: WeekPlan,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig,
	cookDouble: Set<string>
): WeekSessions {
	const factor = householdFactor(config.members);
	const midweekDay = config.midweekSessionDay;
	const eatSlotsById = new Map<string, Slot[]>();
	const thawSlots: { slot: Slot; recipeId: string }[] = [];

	for (const p of plan.slots) {
		if (p.kind !== 'recipe') continue;
		if (p.freezerItemId !== null) {
			thawSlots.push({ slot: p.slot, recipeId: p.recipeId });
			continue;
		}
		if (!recipesById.has(p.recipeId)) continue;
		const list = eatSlotsById.get(p.recipeId) ?? [];
		list.push(p.slot);
		eatSlotsById.set(p.recipeId, list);
	}

	const sundayItems: CookItem[] = [];
	const midweekItems: CookItem[] = [];
	for (const [recipeId, slots] of eatSlotsById) {
		const recipe = recipesById.get(recipeId)!;
		const eatSlots = [...slots].sort((a, b) => slotIndex(a) - slotIndex(b));
		const eatDays = eatSlots.map((s) => s.day);
		// Null only for a user-pinned slot: cook on the latest feasible session, no freezing.
		const cp = cookingDayFor(recipe, eatDays, midweekDay) ?? {
			cookDay: (eatDays.every((d) => d >= midweekDay) ? midweekDay : 0) as Day,
			frozenDays: []
		};
		const freezeSlots = eatSlots.filter((s) => cp.frozenDays.includes(s.day));
		const extraFrozenPortions = cookDouble.has(recipeId) && recipe.freezable ? factor : 0;
		const portions = round2(factor * eatSlots.length + extraFrozenPortions);
		for (const s of freezeSlots) thawSlots.push({ slot: s, recipeId });
		const item: CookItem = {
			recipeId,
			portions,
			scale: recipeScale(portions, recipe),
			eatSlots,
			freezeSlots,
			extraFrozenPortions
		};
		(cp.cookDay === 0 ? sundayItems : midweekItems).push(item);
	}

	const thawReminders = thawSlots
		.map(({ slot, recipeId }) => ({
			date: addDays(slotDate(plan.weekStart, slot), -1),
			recipeId
		}))
		.sort((a, b) => a.date.localeCompare(b.date));

	return {
		sunday: buildSession(0, sundayItems, recipesById),
		midweek: midweekItems.length > 0 ? buildSession(midweekDay, midweekItems, recipesById) : null,
		thawReminders
	};
}
