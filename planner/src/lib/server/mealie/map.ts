import { REQUIREMENT_TAGS } from '../../core/types';
import type { Ingredient, ProteinTag, Recipe, RecipeIssue, RecipeProblem } from '../../core/types';

interface Slugged {
	slug: string;
}

export interface MealieRecipeSummary {
	id: string;
	slug: string;
	name: string;
	recipeCategory: Slugged[];
	tags: Slugged[];
	image?: string | null;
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
}

const PROTEIN_TAGS: readonly ProteinTag[] = [
	'legumbre',
	'pescado',
	'pescado-azul',
	'huevo',
	'carne',
	'carne-blanca'
];

export const MAIN_CATEGORY = 'plato-principal';

export function isEligible(r: Pick<MealieRecipeSummary, 'recipeCategory'>): boolean {
	return (r.recipeCategory ?? []).some((c) => c.slug === MAIN_CATEGORY);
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

export function mapRecipe(
	raw: MealieRecipeOut,
	favoriteIds: Set<string>
): { recipe: Recipe } | { issue: RecipeIssue } | null {
	if (!isEligible(raw)) return null;

	const extras = raw.extras ?? {};
	const fridgeDays = parseNonNegInt(extras.fridge_days);
	const freezable = parseBool(extras.freezable);
	const servings = recipeServingsOf(raw);
	const slugs = new Set(raw.tags.map((t) => t.slug));
	const tags = PROTEIN_TAGS.filter((t) => slugs.has(t));
	const requirements = REQUIREMENT_TAGS.filter((t) => slugs.has(t));

	const problems: RecipeProblem[] = [];
	if (fridgeDays === null) problems.push('fridgeDays');
	if (freezable === null) problems.push('freezable');
	if (servings === null) problems.push('servings');
	if (tags.length === 0) problems.push('proteinTag');
	if (problems.length > 0 || fridgeDays === null || freezable === null || servings === null) {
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
