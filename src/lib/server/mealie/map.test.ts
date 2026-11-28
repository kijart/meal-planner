import { describe, expect, it } from 'vitest';
import { emptyMealieTagMap } from '../../core/types';
import { resolveTagMap } from '../../core/tag-map';
import { mapRecipe, recipesForMode, type MealieRecipeOut } from './map';

// Mealie ids equal the slugs here, so the name proposals resolve every concept.
const RESOLVED = resolveTagMap(emptyMealieTagMap(), {
	tags: [
		'legumbre',
		'pescado',
		'pescado-azul',
		'huevo',
		'carne',
		'carne-blanca',
		'apto-bebe',
		'bajo-en-sal'
	].map((slug) => ({ id: slug, name: slug, slug })),
	categories: [{ id: 'plato-principal', name: 'Plato principal', slug: 'plato-principal' }]
});

function raw(over: Partial<MealieRecipeOut> = {}): MealieRecipeOut {
	return {
		id: 'r1',
		slug: 'lentejas',
		name: 'Lentejas',
		recipeServings: 4,
		recipeYieldQuantity: 0,
		recipeCategory: [{ id: 'plato-principal', slug: 'plato-principal' }],
		tags: [
			{ id: 'apto-bebe', slug: 'apto-bebe' },
			{ id: 'legumbre', slug: 'legumbre' },
			{ id: 'otro', slug: 'otro' }
		],
		extras: { fridge_days: '3', freezable: 'true', freezer_months: '2', toddler_notes: 'Triturar' },
		recipeIngredient: [
			{ quantity: 200, unit: { name: 'g' }, food: { name: 'lentejas' }, display: '200 g lentejas' },
			{
				quantity: 10,
				unit: { name: 'loncha', pluralName: 'lonchas' },
				food: { name: 'jamón serrano' },
				display: '10 lonchas jamón serrano'
			},
			{
				quantity: 2,
				unit: null,
				food: { name: 'cebolla', pluralName: 'cebollas' },
				display: '2 cebollas'
			},
			{ quantity: 0, unit: null, food: null, display: 'sal' },
			{
				quantity: 1,
				unit: null,
				food: null,
				display: '1 sofrito',
				referencedRecipe: { id: 'base1', name: 'Sofrito' }
			}
		],
		...over
	};
}

describe('mapRecipe', () => {
	it('matches tags and category by Mealie id, so a renamed tag still counts', () => {
		const r = mapRecipe(
			raw({
				recipeCategory: [{ id: 'plato-principal', slug: 'main-dishes' }],
				tags: [{ id: 'legumbre', slug: 'pulses' }]
			}),
			new Set(),
			RESOLVED
		);
		expect(r).toMatchObject({ recipe: { tags: ['legumes'] } });
	});

	it('an unresolved concept matches nothing', () => {
		const none = resolveTagMap(emptyMealieTagMap(), { tags: [], categories: [] });
		expect(mapRecipe(raw(), new Set(), none)).toBeNull();
	});

	it('does not flag a missing protein type when no type has a Mealie tag', () => {
		const noTypes = resolveTagMap(emptyMealieTagMap(), {
			tags: [{ id: 'apto-bebe', name: 'apto-bebe', slug: 'apto-bebe' }],
			categories: [{ id: 'plato-principal', name: 'Plato principal', slug: 'plato-principal' }]
		});
		expect(mapRecipe(raw(), new Set(), noTypes)).toMatchObject({ recipe: { tags: [] } });
	});

	it('flags recipes that have an image', () => {
		const has = (image: string | null | undefined) => {
			const r = mapRecipe(raw({ image }), new Set(), RESOLVED);
			return r && 'recipe' in r ? r.recipe.hasImage : null;
		};
		expect(has('Ab12')).toBe(true);
		expect(has(null)).toBe(false);
		expect(has(undefined)).toBe(false);
	});

	it('maps a complete recipe', () => {
		expect(mapRecipe(raw(), new Set(['r1']), RESOLVED)).toEqual({
			recipe: {
				id: 'r1',
				slug: 'lentejas',
				name: 'Lentejas',
				servings: 4,
				tags: ['legumes'],
				fridgeDays: 3,
				freezable: true,
				freezerMonths: 2,
				toddlerNotes: 'Triturar',
				requirements: ['baby-safe'],
				favorite: true,
				ingredients: [
					{
						quantity: 200,
						unit: 'g',
						food: 'lentejas',
						foodPlural: null,
						unitPlural: null,
						display: '200 g lentejas'
					},
					{
						quantity: 10,
						unit: 'loncha',
						food: 'jamón serrano',
						foodPlural: null,
						unitPlural: 'lonchas',
						display: '10 lonchas jamón serrano'
					},
					{
						quantity: 2,
						unit: null,
						food: 'cebolla',
						foodPlural: 'cebollas',
						unitPlural: null,
						display: '2 cebollas'
					},
					{
						quantity: null,
						unit: null,
						food: null,
						foodPlural: null,
						unitPlural: null,
						display: 'sal'
					},
					{
						quantity: 1,
						unit: null,
						food: 'Sofrito',
						foodPlural: null,
						unitPlural: null,
						display: '1 sofrito'
					}
				],
				baseRecipeIds: ['base1'],
				hasImage: false
			}
		});
	});

	it('lists all problems in order', () => {
		const r = mapRecipe(
			raw({ recipeServings: 0, extras: {}, tags: [{ id: 'apto-bebe', slug: 'apto-bebe' }] }),
			new Set(),
			RESOLVED
		);
		expect(r).toEqual({
			issue: {
				slug: 'lentejas',
				name: 'Lentejas',
				requirements: ['baby-safe'],
				problems: ['fridgeDays', 'freezable', 'servings', 'proteinTag']
			}
		});
	});

	it('returns null when not a main dish', () => {
		expect(
			mapRecipe(raw({ recipeCategory: [{ id: 'base', slug: 'base' }] }), new Set(), RESOLVED)
		).toBeNull();
	});

	it('returns null for a recipe outside plato-principal', () => {
		expect(
			mapRecipe(raw({ recipeCategory: [{ id: 'postre', slug: 'postre' }] }), new Set(), RESOLVED)
		).toBeNull();
	});

	it('keeps a main dish without apto-bebe and records no requirements', () => {
		expect(
			mapRecipe(raw({ tags: [{ id: 'legumbre', slug: 'legumbre' }] }), new Set(), RESOLVED)
		).toMatchObject({
			recipe: { requirements: [] }
		});
	});

	it('records requirement tags in a fixed order', () => {
		const tags = [
			{ id: 'bajo-en-sal', slug: 'bajo-en-sal' },
			{ id: 'legumbre', slug: 'legumbre' },
			{ id: 'apto-bebe', slug: 'apto-bebe' }
		];
		expect(mapRecipe(raw({ tags }), new Set(), RESOLVED)).toMatchObject({
			recipe: { requirements: ['baby-safe', 'low-salt'] }
		});
	});

	it('an incomplete recipe carries its requirements too', () => {
		expect(mapRecipe(raw({ extras: {}, recipeServings: 0 }), new Set(), RESOLVED)).toMatchObject({
			issue: { requirements: ['baby-safe'] }
		});
	});

	it('parses freezable "false" and boolean values', () => {
		const a = mapRecipe(
			raw({ extras: { fridge_days: '3', freezable: 'false' } }),
			new Set(),
			RESOLVED
		);
		expect(a).toMatchObject({
			recipe: { freezable: false, freezerMonths: null, toddlerNotes: null }
		});
		const b = mapRecipe(raw({ extras: { fridge_days: 2, freezable: true } }), new Set(), RESOLVED);
		expect(b).toMatchObject({ recipe: { freezable: true, fridgeDays: 2 } });
	});

	it('rejects invalid fridge_days', () => {
		const r = mapRecipe(
			raw({ extras: { fridge_days: '-1', freezable: 'true' } }),
			new Set(),
			RESOLVED
		);
		expect(r).toMatchObject({ recipe: { fridgeDays: null, freezable: true } });
	});

	it('maps a recipe without keeping data, which only batch cooking needs', () => {
		expect(mapRecipe(raw({ extras: {} }), new Set(), RESOLVED)).toMatchObject({
			recipe: { fridgeDays: null, freezable: null }
		});
	});
});

describe('recipesForMode', () => {
	const mapped = (over: Partial<MealieRecipeOut>) => {
		const r = mapRecipe(raw(over), new Set(), RESOLVED)!;
		return 'recipe' in r ? { recipes: [r.recipe], issues: [] } : { recipes: [], issues: [r.issue] };
	};

	it('batch cooking lists a recipe without keeping data as an issue', () => {
		const list = mapped({ extras: { freezable: 'true' } });
		expect(recipesForMode(list, 'batch')).toEqual({
			recipes: [],
			issues: [
				{
					slug: 'lentejas',
					name: 'Lentejas',
					requirements: ['baby-safe'],
					problems: ['fridgeDays']
				}
			]
		});
		expect(recipesForMode(list, 'daily')).toEqual(list);
	});

	it('day-to-day cooking does not report missing keeping data', () => {
		const list = mapped({ extras: {}, recipeServings: 0 });
		expect(recipesForMode(list, 'daily').issues[0].problems).toEqual(['servings']);
		expect(recipesForMode(list, 'batch').issues[0].problems).toEqual([
			'fridgeDays',
			'freezable',
			'servings'
		]);
	});

	it('falls back to recipeYieldQuantity for servings', () => {
		const r = mapRecipe(raw({ recipeServings: 0, recipeYieldQuantity: 6 }), new Set(), RESOLVED);
		expect(r).toMatchObject({ recipe: { servings: 6 } });
	});
});
