import { addDays, slotDate } from './dates';
import { cookingDayFor } from './keeping';
import { householdFactor, recipeScale, round2 } from './portions';
import { slotOrder } from './week-days';
import type { Day, HouseholdConfig, Recipe, Slot, WeekPlan } from './types';

export interface CookItem {
	recipeId: string;
	portions: number; // adult units
	scale: number; // portions / servings
	eatSlots: Slot[];
	freezeSlots: Slot[];
	extraFrozenPortions: number;
	mayNotKeep: boolean; // a pinned dish no session can serve fresh until its last day
}
export interface Session {
	day: Day;
	items: CookItem[];
	baseRecipeIds: string[];
}
export interface WeekSessions {
	main: Session;
	second: Session | null;
	thawReminders: { date: string; recipeId: string }[];
}

function buildSession(day: Day, items: CookItem[], recipesById: Map<string, Recipe>): Session {
	const sorted = [...items].sort((a, b) => slotOrder(a.eatSlots[0]) - slotOrder(b.eatSlots[0]));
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
	const secondDay = plan.secondSessionDay;
	const daily = plan.mode === 'daily';
	const eatSlotsById = new Map<string, Slot[]>();
	const thawSlots: { slot: Slot; recipeId: string }[] = [];

	for (const p of plan.slots) {
		if (p.freezerItemId !== null) {
			thawSlots.push({ slot: p.slot, recipeId: p.recipeId });
			continue;
		}
		if (!recipesById.has(p.recipeId)) continue;
		const list = eatSlotsById.get(p.recipeId) ?? [];
		list.push(p.slot);
		eatSlotsById.set(p.recipeId, list);
	}

	const mainItems: CookItem[] = [];
	const secondItems: CookItem[] = [];
	for (const [recipeId, slots] of eatSlotsById) {
		const recipe = recipesById.get(recipeId)!;
		const eatSlots = [...slots].sort((a, b) => slotOrder(a) - slotOrder(b));
		const eatDays = eatSlots.map((s) => s.day);
		// Day to day has no sessions: every dish is fresh and its list goes on the week's shopping.
		// Null only for a user-pinned slot: cook on the latest feasible session, no freezing.
		const feasible = daily
			? { cookDay: 0 as Day, frozenDays: [] }
			: cookingDayFor(recipe, eatDays, secondDay);
		const cp = feasible ?? {
			cookDay: (secondDay !== null && eatDays.every((d) => d >= secondDay) ? secondDay : 0) as Day,
			frozenDays: []
		};
		const freezeSlots = eatSlots.filter((s) => cp.frozenDays.includes(s.day));
		const extraFrozenPortions = !daily && cookDouble.has(recipeId) && recipe.freezable ? factor : 0;
		const portions = round2(factor * eatSlots.length + extraFrozenPortions);
		for (const s of freezeSlots) thawSlots.push({ slot: s, recipeId });
		const item: CookItem = {
			recipeId,
			portions,
			scale: recipeScale(portions, recipe),
			eatSlots,
			freezeSlots,
			extraFrozenPortions,
			mayNotKeep: feasible === null
		};
		(cp.cookDay === 0 ? mainItems : secondItems).push(item);
	}

	const thawReminders = thawSlots
		.map(({ slot, recipeId }) => ({
			date: addDays(slotDate(plan.weekStart, slot), -1),
			recipeId
		}))
		.sort((a, b) => a.date.localeCompare(b.date));

	return {
		main: buildSession(0, mainItems, recipesById),
		second:
			secondItems.length > 0 ? buildSession(secondDay as Day, secondItems, recipesById) : null,
		thawReminders
	};
}
