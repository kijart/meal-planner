import { describe, expect, it } from 'vitest';
import { buildForecast, dishIngredients } from './forecast';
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
	requirements: ['apto-bebe'],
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
	extraFrozenPortions: 0
});

const session = (items: CookItem[]): Session => ({ day: 0, items, baseRecipeIds: [] });
const ing = (
	food: string | null,
	quantity: number | null,
	unit: string | null,
	display = ''
): Ingredient => ({
	food,
	quantity,
	unit,
	display
});
const byId = (...rs: Recipe[]) => new Map(rs.map((r) => [r.id, r]));

describe('buildForecast', () => {
	it('sums scaled quantities case-insensitively across recipes', () => {
		const a = recipe('a', [ing('Cebolla', 1, 'ud')]);
		const b = recipe('b', [ing('cebolla', 2, 'ud')]);
		const f = buildForecast(session([item('a', 0.78), item('b', 1.55)]), byId(a, b));
		expect(f.lines).toEqual([
			{ food: 'Cebolla', unit: 'ud', quantity: 3.88, recipeNames: ['Receta a', 'Receta b'] }
		]);
	});

	it('gives null quantity when any contribution is null', () => {
		const a = recipe('a', [ing('Sal', null, null), ing('Sal', 1, null)]);
		const f = buildForecast(session([item('a', 1)]), byId(a));
		expect(f.lines).toHaveLength(1);
		expect(f.lines[0].quantity).toBeNull();
	});

	it('puts ingredients without food into unparsed', () => {
		const a = recipe('a', [ing(null, null, null, 'Un puñado de espinacas')]);
		const f = buildForecast(session([item('a', 1)]), byId(a));
		expect(f.lines).toEqual([]);
		expect(f.unparsed).toEqual([{ recipeName: 'Receta a', text: 'Un puñado de espinacas' }]);
	});

	it('never produces NaN', () => {
		const a = recipe('a', [ing('Sal', null, null), ing('Ajo', 2, null)]);
		const f = buildForecast(session([item('a', 0.5)]), byId(a));
		expect(f.lines.some((l) => Number.isNaN(l.quantity))).toBe(false);
	});

	it('keeps units separate, dedupes names, sorts by es locale, skips unknown recipes', () => {
		const a = recipe('a', [
			ing('Zanahoria', 1, 'ud'),
			ing('Ñame', 1, 'g'),
			ing('Ajo', 1, 'g'),
			ing('Ajo', 1, 'ud')
		]);
		const f = buildForecast(session([item('a', 1), item('a', 1), item('missing', 1)]), byId(a));
		expect(f.lines.map((l) => l.food)).toEqual(['Ajo', 'Ajo', 'Ñame', 'Zanahoria']);
		expect(f.lines[0].recipeNames).toEqual(['Receta a']);
	});
});

describe('dishIngredients', () => {
	it('dishIngredients groups scaled lines by dish in session order', () => {
		const byId = new Map([
			['a', recipe('a', [ing('ajo', 1, 'diente'), ing('lenteja', 200, 'g')])],
			['b', recipe('b', [ing('ajo', 2, 'diente')])]
		]);
		expect(dishIngredients(session([item('b', 1.5), item('a', 2), item('gone', 1)]), byId)).toEqual(
			[
				{
					recipeId: 'b',
					recipeName: 'Receta b',
					lines: [{ food: 'ajo', quantity: 3, unit: 'diente' }],
					unparsed: []
				},
				{
					recipeId: 'a',
					recipeName: 'Receta a',
					lines: [
						{ food: 'ajo', quantity: 2, unit: 'diente' },
						{ food: 'lenteja', quantity: 400, unit: 'g' }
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
				lines: [{ food: 'sal', quantity: null, unit: null }],
				unparsed: ['Sal y comino al gusto']
			}
		]);
	});
});
