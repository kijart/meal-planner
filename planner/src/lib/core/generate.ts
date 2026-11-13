import { canServe } from './keeping';
import { weightedPick } from './random';
import {
	ALL_SLOTS,
	type FreezerItem,
	type HouseholdConfig,
	type PlannedSlot,
	type ProteinTag,
	type Recipe,
	type Slot,
	type UnmetQuota,
	type WeekPlan
} from './types';

export interface GenerateInput {
	weekStart: string;
	recipes: Recipe[];
	config: HouseholdConfig;
	recentRecipeIds: Set<string>; // recipes in confirmed weeks within varietyWeeks before weekStart
	freezer: FreezerItem[]; // unreserved items only
	pinned: PlannedSlot[]; // kept as-is
}

type RecipeSlot = Extract<PlannedSlot, { kind: 'recipe' }>;
type Rng = () => number;

const MAX_ATTEMPTS = 50;
// Hard sub-quotas are filled first so the broader tags can't use up their recipes or slots.
const HARD_TAGS: ProteinTag[] = ['pescado-azul', 'carne-blanca'];

const sameSlot = (a: Slot, b: Slot) => a.day === b.day && a.meal === b.meal;
const slotIndex = (s: Slot) => ALL_SLOTS.findIndex((x) => sameSlot(x, s));
const sortSlots = (slots: PlannedSlot[]) =>
	[...slots].sort((a, b) => slotIndex(a.slot) - slotIndex(b.slot));
const totalMissing = (unmet: UnmetQuota[]) => unmet.reduce((n, u) => n + u.missing, 0);

export function generateWeek(input: GenerateInput, rng: Rng): WeekPlan {
	const fixed = fixedSlots(input);
	const demand = demandList(input.config, fixed);
	let best: { slots: PlannedSlot[]; unmet: UnmetQuota[] } | null = null;
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const result = fillWeek(input, fixed, demand, rng);
		if (!best || totalMissing(result.unmet) < totalMissing(best.unmet)) best = result;
		if (totalMissing(best.unmet) === 0) break;
	}
	return { weekStart: input.weekStart, slots: sortSlots(best!.slots), unmet: best!.unmet };
}

// Re-picks one recipe slot under the same tag and constraints. Returns `plan` itself if nothing fits.
export function swapSlot(plan: WeekPlan, slot: Slot, input: GenerateInput, rng: Rng): WeekPlan {
	const target = plan.slots.find((s) => sameSlot(s.slot, slot));
	if (!target || target.kind !== 'recipe' || target.pinned) return plan;
	const others = plan.slots.filter((s) => s !== target);
	const choice = pickRecipe(target.quotaTag, slot, others, input, rng, target.recipeId);
	if (!choice) return plan;
	const replacement: RecipeSlot = {
		slot,
		kind: 'recipe',
		recipeId: choice.id,
		quotaTag: target.quotaTag,
		pinned: false,
		freezerItemId: null
	};
	return { ...plan, slots: sortSlots([...others, replacement]) };
}

// Pinned slots plus the configured free slots (a pinned slot wins over a free one).
function fixedSlots(input: GenerateInput): PlannedSlot[] {
	const free: PlannedSlot[] = input.config.freeSlots
		.filter((f) => !input.pinned.some((p) => sameSlot(p.slot, f)))
		.map((f) => ({ slot: f, kind: 'free', pinned: false }));
	return [...input.pinned, ...free];
}

// One tag per slot still to fill: hard sub-quotas first, then the rest in config order.
function demandList(config: HouseholdConfig, fixed: PlannedSlot[]): ProteinTag[] {
	const ordered = [...config.quotas].sort((a, b) => hardRank(a.tag) - hardRank(b.tag));
	const pinnedTags = fixed.flatMap((s) => (s.kind === 'recipe' ? [s.quotaTag] : []));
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

// One attempt: freezer items first, then weighted picks for each remaining demand.
function fillWeek(
	input: GenerateInput,
	fixed: PlannedSlot[],
	demand: ProteinTag[],
	rng: Rng
): { slots: PlannedSlot[]; unmet: UnmetQuota[] } {
	const slots = [...fixed];
	const open = ALL_SLOTS.filter((s) => !fixed.some((f) => sameSlot(f.slot, s)));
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

// Weighted pick among recipes that may fill `slot` for `tag`, given the slots already placed.
// A recipe already in exactly one fresh slot at least 2 days away may repeat (weight repeatWeight).
function pickRecipe(
	tag: ProteinTag,
	slot: Slot,
	placed: PlannedSlot[],
	input: GenerateInput,
	rng: Rng,
	excludeId?: string
): Recipe | undefined {
	const { favoriteWeight, repeatWeight, midweekSessionDay } = input.config;
	const candidates: { recipe: Recipe; weight: number }[] = [];
	for (const recipe of input.recipes) {
		if (recipe.id === excludeId || !recipe.tags.includes(tag)) continue;
		if (input.recentRecipeIds.has(recipe.id)) continue;
		const uses = placed.filter(
			(s): s is RecipeSlot => s.kind === 'recipe' && s.recipeId === recipe.id
		);
		if (uses.length === 0) {
			if (canServe(recipe, [slot.day], midweekSessionDay)) {
				candidates.push({ recipe, weight: recipe.favorite ? favoriteWeight : 1 });
			}
		} else if (uses.length === 1 && uses[0].freezerItemId === null) {
			const otherDay = uses[0].slot.day;
			if (
				Math.abs(slot.day - otherDay) >= 2 &&
				canServe(recipe, [slot.day, otherDay], midweekSessionDay)
			) {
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
