export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6; // week day: 0 = main session day
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
export type Meal = 'lunch' | 'dinner';
export interface MealTime {
	weekday: Weekday;
	meal: Meal;
}
export interface Slot {
	day: Day;
	meal: Meal;
}
export const PROTEIN_TAGS = ['legumes', 'fish', 'oily-fish', 'eggs', 'meat', 'white-meat'] as const;
export type ProteinTag = (typeof PROTEIN_TAGS)[number];
export interface Ingredient {
	quantity: number | null;
	unit: string | null;
	food: string | null;
	foodPlural: string | null;
	unitPlural: string | null;
	display: string;
}
export const REQUIREMENT_TAGS = ['baby-safe', 'low-salt'] as const;
export type RequirementTag = (typeof REQUIREMENT_TAGS)[number];
/** The planner's fixed concepts a household maps to its own Mealie tags. */
export type TagConcept = ProteinTag | RequirementTag;
export const TAG_CONCEPTS: readonly TagConcept[] = [...PROTEIN_TAGS, ...REQUIREMENT_TAGS];
/** Mealie ids chosen per concept; null = not chosen (proposed by name). */
export interface MealieTagMap {
	mainCategory: string | null;
	tags: Record<TagConcept, string | null>;
}
export const emptyMealieTagMap = (): MealieTagMap => ({
	mainCategory: null,
	tags: Object.fromEntries(TAG_CONCEPTS.map((c) => [c, null])) as Record<TagConcept, null>
});
// Only main dishes become a Recipe; household requirements filter them later.
export interface Recipe {
	id: string;
	slug: string;
	name: string;
	servings: number; // standard adult portions, > 0
	tags: ProteinTag[];
	fridgeDays: number | null; // null: not set in Mealie, which only batch cooking needs
	freezable: boolean | null;
	freezerMonths: number | null;
	toddlerNotes: string | null;
	requirements: RequirementTag[];
	favorite: boolean;
	ingredients: Ingredient[];
	baseRecipeIds: string[];
	hasImage: boolean;
}
export type RecipeProblem = 'fridgeDays' | 'freezable' | 'servings' | 'proteinTag';
export interface RecipeIssue {
	slug: string;
	name: string;
	requirements: RequirementTag[];
	problems: RecipeProblem[];
}
export interface Member {
	name: string;
	factor: number;
}
export interface Quota {
	tag: ProteinTag;
	count: number;
}
export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

export const COOKING_MODES = ['daily', 'batch'] as const;
export type CookingMode = (typeof COOKING_MODES)[number];

export interface HouseholdConfig {
	language: Language;
	cookingMode: CookingMode;
	mealie: MealieTagMap;
	members: Member[];
	quotas: Quota[];
	plannedMeals: MealTime[];
	mainSessionDay: Weekday;
	secondSessionDay: Weekday | null;
	varietyWeeks: number;
	favoriteWeight: number;
	repeatWeight: number;
	requirements: RequirementTag[];
}
export interface FreezerItem {
	id: number;
	recipeId: string;
	recipeName: string;
	portions: number;
	frozenOn: string;
	bestBefore: string;
	reservedFor: { weekStart: string; slot: Slot } | null;
}
export interface PlannedSlot {
	slot: Slot;
	kind: 'recipe';
	recipeId: string;
	quotaTag: ProteinTag;
	pinned: boolean;
	freezerItemId: number | null;
}
export interface UnmetQuota {
	tag: ProteinTag;
	missing: number;
}
export interface WeekPlan {
	weekStart: string;
	slots: PlannedSlot[];
	unmet: UnmetQuota[];
	meals: Slot[]; // the meals it was generated for, in week order
	secondSessionDay: Day | null;
	mode: CookingMode; // the household's mode when generated: switching never changes a planned week
}

export const WEEK_SLOTS: Slot[] = ([0, 1, 2, 3, 4, 5, 6] as Day[]).flatMap((day) => [
	{ day, meal: 'lunch' as const },
	{ day, meal: 'dinner' as const }
]);

const MEMBER_NAMES: Record<Language, string[]> = {
	en: ['Adult 1', 'Adult 2', 'Child (4)', 'Baby (1)'],
	es: ['Adulto 1', 'Adulto 2', 'Niño (4)', 'Bebé (1)']
};

export const defaultConfig = (language: Language): HouseholdConfig => ({
	language,
	cookingMode: 'daily',
	mealie: emptyMealieTagMap(),
	members: [1.0, 1.3, 0.5, 0.3].map((factor, i) => ({ name: MEMBER_NAMES[language][i], factor })),
	quotas: [
		{ tag: 'legumes', count: 3 },
		{ tag: 'oily-fish', count: 1 },
		{ tag: 'fish', count: 1 },
		{ tag: 'eggs', count: 2 },
		{ tag: 'white-meat', count: 1 }
	],
	plannedMeals: [
		{ weekday: 0, meal: 'lunch' },
		{ weekday: 0, meal: 'dinner' },
		{ weekday: 1, meal: 'dinner' },
		{ weekday: 2, meal: 'dinner' },
		{ weekday: 3, meal: 'dinner' },
		{ weekday: 4, meal: 'dinner' },
		{ weekday: 5, meal: 'dinner' },
		{ weekday: 6, meal: 'lunch' }
	],
	mainSessionDay: 0,
	secondSessionDay: 3,
	varietyWeeks: 3,
	favoriteWeight: 2,
	repeatWeight: 2,
	requirements: ['baby-safe']
});

export const DEFAULT_CONFIG: HouseholdConfig = defaultConfig('en');
