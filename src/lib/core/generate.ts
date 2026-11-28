import { canServe } from './keeping';
import { weightedPick } from './random';
import { sameSlot } from './slot-key';
import { slotOrder } from './week-days';
import type {
	CookingMode,
	Day,
	FreezerItem,
	HouseholdConfig,
	PlannedSlot,
	ProteinTag,
	Recipe,
	Slot,
	UnmetQuota,
	WeekPlan
} from './types';

export interface GenerateInput {
	weekStart: string;
	recipes: Recipe[];
	config: HouseholdConfig;
	recentRecipeIds: Set<string>; // recipes in confirmed weeks within varietyWeeks before weekStart
	freezer: FreezerItem[]; // unreserved items only
	pinned: PlannedSlot[];
	meals: Slot[];
	secondSessionDay: Day | null;
	mode: CookingMode;
}

type Rng = () => number;

const MAX_ATTEMPTS = 50;
// Hard sub-quotas are filled first so the broader tags can't use up their recipes or slots.
const HARD_TAGS: ProteinTag[] = ['oily-fish', 'white-meat'];

const sortSlots = (slots: PlannedSlot[]) =>
	[...slots].sort((a, b) => slotOrder(a.slot) - slotOrder(b.slot));
const totalMissing = (unmet: UnmetQuota[]) => unmet.reduce((n, u) => n + u.missing, 0);

export function generateWeek(input: GenerateInput, rng: Rng): WeekPlan {
	const fixed = input.pinned.filter((p) => input.meals.some((m) => sameSlot(m, p.slot)));
	const demand = demandList(input.config, fixed);
	let best: { slots: PlannedSlot[]; unmet: UnmetQuota[] } | null = null;
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const result = fillWeek(input, fixed, demand, rng);
		if (!best || totalMissing(result.unmet) < totalMissing(best.unmet)) best = result;
		if (totalMissing(best.unmet) === 0) break;
	}
	return {
		weekStart: input.weekStart,
		slots: sortSlots(best!.slots),
		unmet: best!.unmet,
		meals: input.meals,
		secondSessionDay: input.secondSessionDay,
		mode: input.mode
	};
}

// Re-picks one recipe slot under the same tag and constraints. Returns `plan` itself if nothing fits.
export function swapSlot(plan: WeekPlan, slot: Slot, input: GenerateInput, rng: Rng): WeekPlan {
	const target = plan.slots.find((s) => sameSlot(s.slot, slot));
	if (!target || target.pinned) return plan;
	const others = plan.slots.filter((s) => s !== target);
	const planInput = { ...input, secondSessionDay: plan.secondSessionDay, mode: plan.mode };
	const choice = pickRecipe(target.quotaTag, slot, others, planInput, rng, target.recipeId);
	if (!choice) return plan;
	const replacement: PlannedSlot = {
		slot,
		kind: 'recipe',
		recipeId: choice.id,
		quotaTag: target.quotaTag,
		pinned: false,
		freezerItemId: null
	};
	return { ...plan, slots: sortSlots([...others, replacement]) };
}

function demandList(config: HouseholdConfig, fixed: PlannedSlot[]): ProteinTag[] {
	const ordered = [...config.quotas].sort((a, b) => hardRank(a.tag) - hardRank(b.tag));
	const pinnedTags = fixed.map((s) => s.quotaTag);
	const demand: ProteinTag[] = [];
	for (const quota of ordered) {
		const pinnedCount = pinnedTags.filter((t) => t === quota.tag).length;
		for (let i = pinnedCount; i < quota.count; i++) demand.push(quota.tag);
	}
	return demand;
}

const hardRank = (tag: ProteinTag) => {
	const i = HARD_TAGS.indexOf(tag);
	return i === -1 ? HARD_TAGS.length : i;
};

function fillWeek(
	input: GenerateInput,
	fixed: PlannedSlot[],
	demand: ProteinTag[],
	rng: Rng
): { slots: PlannedSlot[]; unmet: UnmetQuota[] } {
	const slots = [...fixed];
	const open = input.meals.filter((s) => !fixed.some((f) => sameSlot(f.slot, s)));
	const remaining = [...demand];
	const take = (i: number) => open.splice(i, 1)[0];

	const byBestBefore = [...input.freezer].sort((a, b) => a.bestBefore.localeCompare(b.bestBefore));
	for (const item of byBestBefore) {
		if (open.length === 0) break;
		const recipe = input.recipes.find((r) => r.id === item.recipeId);
		const tagIndex = recipe ? remaining.findIndex((t) => recipe.tags.includes(t)) : -1;
		if (tagIndex === -1) continue;
		const [tag] = remaining.splice(tagIndex, 1);
		const slot = take(Math.floor(rng() * open.length));
		slots.push({
			slot,
			kind: 'recipe',
			recipeId: item.recipeId,
			quotaTag: tag,
			pinned: false,
			freezerItemId: item.id
		});
	}

	const unmet: UnmetQuota[] = [];
	for (const tag of remaining) {
		let placed = false;
		for (const slot of shuffle(open, rng)) {
			const recipe = pickRecipe(tag, slot, slots, input, rng);
			if (!recipe) continue;
			take(open.indexOf(slot));
			slots.push({
				slot,
				kind: 'recipe',
				recipeId: recipe.id,
				quotaTag: tag,
				pinned: false,
				freezerItemId: null
			});
			placed = true;
			break;
		}
		if (placed) continue;
		const entry = unmet.find((u) => u.tag === tag);
		if (entry) entry.missing++;
		else unmet.push({ tag, missing: 1 });
	}
	return { slots, unmet };
}

// A recipe already in exactly one fresh slot at least 2 days away may repeat (weight repeatWeight).
function pickRecipe(
	tag: ProteinTag,
	slot: Slot,
	placed: PlannedSlot[],
	input: GenerateInput,
	rng: Rng,
	excludeId?: string
): Recipe | undefined {
	const { favoriteWeight, repeatWeight } = input.config;
	// Day to day cooks each dish the day it is eaten: how long it keeps doesn't matter.
	const serves = (recipe: Recipe, days: Day[]) =>
		input.mode === 'daily' || canServe(recipe, days, input.secondSessionDay);
	const candidates: { recipe: Recipe; weight: number }[] = [];
	for (const recipe of input.recipes) {
		if (recipe.id === excludeId || !recipe.tags.includes(tag)) continue;
		if (input.recentRecipeIds.has(recipe.id)) continue;
		const uses = placed.filter((s) => s.recipeId === recipe.id);
		if (uses.length === 0) {
			if (serves(recipe, [slot.day])) {
				candidates.push({ recipe, weight: recipe.favorite ? favoriteWeight : 1 });
			}
		} else if (uses.length === 1 && uses[0].freezerItemId === null) {
			const otherDay = uses[0].slot.day;
			if (Math.abs(slot.day - otherDay) >= 2 && serves(recipe, [slot.day, otherDay])) {
				candidates.push({ recipe, weight: repeatWeight });
			}
		}
	}
	return weightedPick(candidates, (c) => c.weight, rng)?.recipe;
}

function shuffle<T>(items: T[], rng: Rng): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}
