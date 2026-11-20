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
export type ProteinTag =
	'legumbre' | 'pescado' | 'pescado-azul' | 'huevo' | 'carne' | 'carne-blanca';
export interface Ingredient {
	quantity: number | null;
	unit: string | null;
	food: string | null;
	foodPlural: string | null;
	unitPlural: string | null;
	display: string;
}
export const REQUIREMENT_TAGS = ['apto-bebe', 'bajo-en-sal'] as const;
export type RequirementTag = (typeof REQUIREMENT_TAGS)[number];
// Only main dishes (plato-principal) become a Recipe; household requirements filter them later.
export interface Recipe {
	id: string;
	slug: string;
	name: string;
	servings: number; // standard adult portions, > 0
	tags: ProteinTag[];
	fridgeDays: number;
	freezable: boolean;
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

export interface HouseholdConfig {
	language: Language;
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
}

export const WEEK_SLOTS: Slot[] = ([0, 1, 2, 3, 4, 5, 6] as Day[]).flatMap((day) => [
	{ day, meal: 'lunch' as const },
	{ day, meal: 'dinner' as const }
]);

// Before planned meals existed every week had these 9 slots, starting on Sunday.
export const LEGACY_SLOTS: Slot[] = [
	{ day: 0, meal: 'lunch' },
	{ day: 0, meal: 'dinner' },
	{ day: 1, meal: 'dinner' },
	{ day: 2, meal: 'dinner' },
	{ day: 3, meal: 'dinner' },
	{ day: 4, meal: 'dinner' },
	{ day: 5, meal: 'dinner' },
	{ day: 6, meal: 'lunch' },
	{ day: 6, meal: 'dinner' }
];

const MEMBER_NAMES: Record<Language, string[]> = {
	en: ['Adult 1', 'Adult 2', 'Child (4)', 'Baby (1)'],
	es: ['Adulto 1', 'Adulto 2', 'Niño (4)', 'Bebé (1)']
};

export const defaultConfig = (language: Language): HouseholdConfig => ({
	language,
	members: [1.0, 1.3, 0.5, 0.3].map((factor, i) => ({ name: MEMBER_NAMES[language][i], factor })),
	quotas: [
		{ tag: 'legumbre', count: 3 },
		{ tag: 'pescado-azul', count: 1 },
		{ tag: 'pescado', count: 1 },
		{ tag: 'huevo', count: 2 },
		{ tag: 'carne-blanca', count: 1 }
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
	requirements: ['apto-bebe']
});

export const DEFAULT_CONFIG: HouseholdConfig = defaultConfig('en');
