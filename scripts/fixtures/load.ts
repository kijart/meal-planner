import { readFileSync } from 'node:fs';

export type FixtureLang = 'en' | 'es';

export interface Organizer {
	id: string;
	name: string;
	slug: string;
}

export interface FixtureRecipe {
	id: string;
	slug: string;
	name: string;
	recipeServings: number;
	updatedAt?: string;
	recipeCategory: Organizer[];
	tags: Organizer[];
	extras?: Record<string, string>;
	recipeIngredient: {
		quantity: number | null;
		unit: { name: string } | null;
		food: { name: string } | null;
		note: string;
	}[];
}

export function fixtureLang(value: string | undefined): FixtureLang {
	if (value === undefined || value === 'es') return 'es';
	if (value === 'en') return 'en';
	throw new Error(`MOCK_LANG must be en or es, not ${value}`);
}

export function loadRecipes(lang: FixtureLang): FixtureRecipe[] {
	const file = lang === 'en' ? './recipes.en.json' : './recipes.json';
	return JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as FixtureRecipe[];
}

// Tags no fixture recipe carries: Mealie lists them all the same.
export function unusedTags(lang: FixtureLang): Organizer[] {
	const [lowSalt, whiteFish] =
		lang === 'en'
			? [
					['Low salt', 'low-salt'],
					['White fish', 'white-fish']
				]
			: [
					['Bajo en sal', 'bajo-en-sal'],
					['Pescado blanco', 'pescado-blanco']
				];
	return [
		{ id: 'c3f1a2b4-5d6e-4f70-8a91-b2c3d4e5f601', name: lowSalt[0], slug: lowSalt[1] },
		{ id: 'c3f1a2b4-5d6e-4f70-8a91-b2c3d4e5f602', name: whiteFish[0], slug: whiteFish[1] }
	];
}

// Favourites of the whole household, as Mealie's recipe filter returns them.
export function favoriteSlugs(lang: FixtureLang): string[] {
	return lang === 'en'
		? ['lentil-stew', 'lemon-chicken']
		: ['lentejas-estofadas', 'pollo-al-limon'];
}
