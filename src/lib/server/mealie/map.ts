import {
	PROTEIN_TAGS,
	REQUIREMENT_TAGS,
	type CookingMode,
	type TagConcept
} from '../../core/types';
import type { ResolvedTags } from '../../core/tag-map';
import type { Ingredient, Recipe, RecipeIssue, RecipeProblem } from '../../core/types';

interface Organized {
	id?: string;
	slug: string;
}

export interface MealieRecipeSummary {
	id: string;
	slug: string;
	name: string;
	recipeCategory: Organized[];
	tags: Organized[];
	image?: string | null;
	updatedAt?: string | null;
	dateUpdated?: string | null;
}

export interface MealieIngredient {
	quantity?: number | null;
	unit?: { name?: string | null; pluralName?: string | null } | null;
	food?: { name?: string | null; pluralName?: string | null } | null;
	referencedRecipe?: { id: string; name?: string | null } | null;
	display?: string | null;
}

export interface MealieRecipeOut extends MealieRecipeSummary {
	recipeServings?: number | null;
	recipeYieldQuantity?: number | null;
	extras?: Record<string, unknown> | null;
	recipeIngredient?: MealieIngredient[] | null;
	description?: string | null;
	orgURL?: string | null;
	recipeInstructions?: { text?: string | null }[] | null;
	notes?: { title?: string | null; text?: string | null }[] | null;
}

export function isEligible(
	r: Pick<MealieRecipeSummary, 'recipeCategory'>,
	resolved: ResolvedTags
): boolean {
	return (r.recipeCategory ?? []).some((c) => c.id === resolved.mainCategory);
}

export function parseNonNegInt(v: unknown): number | null {
	if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : null;
	if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return parseInt(v, 10);
	return null;
}

export function parseBool(v: unknown): boolean | null {
	if (typeof v === 'boolean') return v;
	if (typeof v === 'string') {
		const s = v.trim().toLowerCase();
		if (s === 'true') return true;
		if (s === 'false') return false;
	}
	return null;
}

function mapIngredient(i: MealieIngredient): Ingredient {
	return {
		quantity: i.quantity ? i.quantity : null,
		unit: i.unit?.name || null,
		unitPlural: i.unit?.pluralName || null,
		food: i.referencedRecipe ? (i.referencedRecipe.name ?? null) : i.food?.name || null,
		foodPlural: i.referencedRecipe ? null : i.food?.pluralName || null,
		display: i.display ?? ''
	};
}

export function recipeServingsOf(
	raw: Pick<MealieRecipeOut, 'recipeServings' | 'recipeYieldQuantity'>
): number | null {
	return (
		[raw.recipeServings, raw.recipeYieldQuantity].find(
			(n): n is number => typeof n === 'number' && n > 0
		) ?? null
	);
}

const KEEPING_PROBLEMS: RecipeProblem[] = ['fridgeDays', 'freezable'];

/** Batch cooking can't plan a recipe without keeping data; day to day doesn't need it. */
export function recipesForMode(
	list: { recipes: Recipe[]; issues: RecipeIssue[] },
	mode: CookingMode
): { recipes: Recipe[]; issues: RecipeIssue[] } {
	if (mode === 'daily')
		return {
			recipes: list.recipes,
			issues: list.issues.map((i) => ({
				...i,
				problems: i.problems.filter((p) => !KEEPING_PROBLEMS.includes(p))
			}))
		};
	const missing = (r: Recipe): RecipeProblem[] => [
		...(r.fridgeDays === null ? (['fridgeDays'] as const) : []),
		...(r.freezable === null ? (['freezable'] as const) : [])
	];
	return {
		recipes: list.recipes.filter((r) => missing(r).length === 0),
		issues: [
			...list.issues,
			...list.recipes
				.filter((r) => missing(r).length > 0)
				.map((r) => ({
					slug: r.slug,
					name: r.name,
					requirements: r.requirements,
					problems: missing(r)
				}))
		]
	};
}

export function mapRecipe(
	raw: MealieRecipeOut,
	favoriteIds: Set<string>,
	resolved: ResolvedTags
): { recipe: Recipe } | { issue: RecipeIssue } | null {
	if (!isEligible(raw, resolved)) return null;

	const extras = raw.extras ?? {};
	const fridgeDays = parseNonNegInt(extras.fridge_days);
	const freezable = parseBool(extras.freezable);
	const servings = recipeServingsOf(raw);
	const ids = new Set(raw.tags.map((t) => t.id));
	const has = (c: TagConcept) => resolved.tags[c] !== null && ids.has(resolved.tags[c]!);
	const tags = PROTEIN_TAGS.filter(has);
	const requirements = REQUIREMENT_TAGS.filter(has);

	const problems: RecipeProblem[] = [];
	if (fridgeDays === null) problems.push('fridgeDays');
	if (freezable === null) problems.push('freezable');
	if (servings === null) problems.push('servings');
	// With no type tagged in Settings, Semana already warns; flagging every recipe would bury it.
	if (tags.length === 0 && PROTEIN_TAGS.some((c) => resolved.tags[c] !== null))
		problems.push('proteinTag');
	// Keeping data is listed with the other problems, but alone it only matters to batch cooking.
	if (servings === null || problems.includes('proteinTag')) {
		return { issue: { slug: raw.slug, name: raw.name, requirements, problems } };
	}

	const notes = typeof extras.toddler_notes === 'string' ? extras.toddler_notes.trim() : '';
	const ingredients = raw.recipeIngredient ?? [];
	return {
		recipe: {
			id: raw.id,
			slug: raw.slug,
			name: raw.name,
			servings,
			tags,
			fridgeDays,
			freezable,
			freezerMonths: parseNonNegInt(extras.freezer_months),
			toddlerNotes: notes || null,
			requirements,
			favorite: favoriteIds.has(raw.id),
			ingredients: ingredients.map(mapIngredient),
			baseRecipeIds: ingredients.flatMap((i) =>
				i.referencedRecipe ? [i.referencedRecipe.id] : []
			),
			hasImage: Boolean(raw.image)
		}
	};
}
