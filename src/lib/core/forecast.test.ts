import { describe, expect, it } from 'vitest';
import { dishIngredients } from './forecast';
import type { CookItem, Session } from './sessions';
import type { Ingredient, Recipe } from './types';

const recipe = (id: string, ingredients: Ingredient[]): Recipe => ({
	id,
	slug: id,
	name: `Receta ${id}`,
	servings: 2,
	tags: [],
	fridgeDays: 3,
	freezable: true,
	freezerMonths: 3,
	toddlerNotes: null,
	requirements: ['baby-safe'],
	favorite: false,
	ingredients,
	baseRecipeIds: [],
	hasImage: false
});

const item = (recipeId: string, scale: number): CookItem => ({
	recipeId,
	portions: 2 * scale,
	scale,
	eatSlots: [],
	freezeSlots: [],
	extraFrozenPortions: 0,
	mayNotKeep: false
});

const session = (items: CookItem[]): Session => ({ day: 0, items, baseRecipeIds: [] });
const ing = (
	food: string | null,
	quantity: number | null,
	unit: string | null,
	display = '',
	foodPlural: string | null = null,
	unitPlural: string | null = null
): Ingredient => ({
	food,
	foodPlural,
	quantity,
	unit,
	unitPlural,
	display
});

describe('dishIngredients', () => {
	it('dishIngredients groups scaled lines by dish in session order', () => {
		const byId = new Map([
			[
				'a',
				recipe('a', [
					ing('ajo', 1, 'diente', '', null, 'dientes'),
					ing('lenteja', 200, 'g', '', 'lentejas')
				])
			],
			['b', recipe('b', [ing('ajo', 2, 'diente')])]
		]);
		expect(dishIngredients(session([item('b', 1.5), item('a', 2), item('gone', 1)]), byId)).toEqual(
			[
				{
					recipeId: 'b',
					recipeName: 'Receta b',
					lines: [{ food: 'ajo', foodPlural: null, quantity: 3, unit: 'diente', unitPlural: null }],
					unparsed: []
				},
				{
					recipeId: 'a',
					recipeName: 'Receta a',
					lines: [
						{ food: 'ajo', foodPlural: null, quantity: 2, unit: 'diente', unitPlural: 'dientes' },
						{ food: 'lenteja', foodPlural: 'lentejas', quantity: 400, unit: 'g', unitPlural: null }
					],
					unparsed: []
				}
			]
		);
	});

	it('dishIngredients keeps unparsed lines inside their dish', () => {
		const byId = new Map([
			['a', recipe('a', [ing(null, null, null, 'Sal y comino al gusto'), ing('sal', null, null)])]
		]);
		expect(dishIngredients(session([item('a', 1)]), byId)).toEqual([
			{
				recipeId: 'a',
				recipeName: 'Receta a',
				lines: [{ food: 'sal', foodPlural: null, quantity: null, unit: null, unitPlural: null }],
				unparsed: ['Sal y comino al gusto']
			}
		]);
	});
});
