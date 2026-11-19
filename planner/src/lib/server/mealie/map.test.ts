import { describe, expect, it } from 'vitest';
import { mapRecipe, type MealieRecipeOut } from './map';

function raw(over: Partial<MealieRecipeOut> = {}): MealieRecipeOut {
	return {
		id: 'r1',
		slug: 'lentejas',
		name: 'Lentejas',
		recipeServings: 4,
		recipeYieldQuantity: 0,
		recipeCategory: [{ slug: 'plato-principal' }],
		tags: [{ slug: 'apto-bebe' }, { slug: 'legumbre' }, { slug: 'otro' }],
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
	it('flags recipes that have an image', () => {
		const has = (image: string | null | undefined) => {
			const r = mapRecipe(raw({ image }), new Set());
			return r && 'recipe' in r ? r.recipe.hasImage : null;
		};
		expect(has('Ab12')).toBe(true);
		expect(has(null)).toBe(false);
		expect(has(undefined)).toBe(false);
	});

	it('maps a complete recipe', () => {
		expect(mapRecipe(raw(), new Set(['r1']))).toEqual({
			recipe: {
				id: 'r1',
				slug: 'lentejas',
				name: 'Lentejas',
				servings: 4,
				tags: ['legumbre'],
				fridgeDays: 3,
				freezable: true,
				freezerMonths: 2,
				toddlerNotes: 'Triturar',
				requirements: ['apto-bebe'],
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
			raw({ recipeServings: 0, extras: {}, tags: [{ slug: 'apto-bebe' }] }),
			new Set()
		);
		expect(r).toEqual({
			issue: {
				slug: 'lentejas',
				name: 'Lentejas',
				requirements: ['apto-bebe'],
				problems: ['Días en nevera', 'Si se congela', 'Raciones', 'Tipo de proteína']
			}
		});
	});

	it('returns null when not a main dish', () => {
		expect(mapRecipe(raw({ recipeCategory: [{ slug: 'base' }] }), new Set())).toBeNull();
	});

	it('returns null for a recipe outside plato-principal', () => {
		expect(mapRecipe(raw({ recipeCategory: [{ slug: 'postre' }] }), new Set())).toBeNull();
	});

	it('keeps a main dish without apto-bebe and records no requirements', () => {
		expect(mapRecipe(raw({ tags: [{ slug: 'legumbre' }] }), new Set())).toMatchObject({
			recipe: { requirements: [] }
		});
	});

	it('records requirement tags in a fixed order', () => {
		const tags = [{ slug: 'bajo-en-sal' }, { slug: 'legumbre' }, { slug: 'apto-bebe' }];
		expect(mapRecipe(raw({ tags }), new Set())).toMatchObject({
			recipe: { requirements: ['apto-bebe', 'bajo-en-sal'] }
		});
	});

	it('an incomplete recipe carries its requirements too', () => {
		expect(mapRecipe(raw({ extras: {} }), new Set())).toMatchObject({
			issue: { requirements: ['apto-bebe'] }
		});
	});

	it('parses freezable "false" and boolean values', () => {
		const a = mapRecipe(raw({ extras: { fridge_days: '3', freezable: 'false' } }), new Set());
		expect(a).toMatchObject({
			recipe: { freezable: false, freezerMonths: null, toddlerNotes: null }
		});
		const b = mapRecipe(raw({ extras: { fridge_days: 2, freezable: true } }), new Set());
		expect(b).toMatchObject({ recipe: { freezable: true, fridgeDays: 2 } });
	});

	it('rejects invalid fridge_days', () => {
		const r = mapRecipe(raw({ extras: { fridge_days: '-1', freezable: 'true' } }), new Set());
		expect(r).toMatchObject({ issue: { problems: ['Días en nevera'] } });
	});

	it('falls back to recipeYieldQuantity for servings', () => {
		const r = mapRecipe(raw({ recipeServings: 0, recipeYieldQuantity: 6 }), new Set());
		expect(r).toMatchObject({ recipe: { servings: 6 } });
	});
});
