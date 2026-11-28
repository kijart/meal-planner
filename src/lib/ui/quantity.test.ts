import { describe, expect, it } from 'vitest';
import { labelsFor } from './labels';
import { quantityText } from './quantity';

const { ingredientText } = labelsFor('es');
const comma = (n: number) => String(n).replace('.', ',');

describe('quantityText', () => {
	it('rounds countable units up to the next half and pluralises', () => {
		expect(quantityText(1.56, 'diente', 'dientes')).toBe('2 dientes');
		expect(quantityText(0.1, 'diente')).toBe('½ diente');
		expect(quantityText(1.5, null)).toBe('1½');
		expect(quantityText(2.08, null)).toBe('2½');
		expect(quantityText(0.52, null)).toBe('1');
		expect(quantityText(1.2, 'lata', 'latas')).toBe('1½ latas');
	});

	it('rounds any other unit like pieces', () => {
		expect(quantityText(7.8, 'loncha')).toBe('8 loncha');
		expect(quantityText(0.3, 'sobre')).toBe('½ sobre');
		expect(quantityText(1.2, 'taza', 'tazas')).toBe('1½ tazas');
	});

	it('ignores float noise when rounding up', () => {
		expect(quantityText(2.0000000001, null)).toBe('2');
		expect(quantityText(0.1 + 0.2 + 0.7, 'diente')).toBe('1 diente');
	});

	it('rounds grams and millilitres to 5 below 100 and to 10 from 100', () => {
		expect(quantityText(234, 'g')).toBe('230 g');
		expect(quantityText(104, 'g')).toBe('100 g');
		expect(quantityText(47, 'ml')).toBe('45 ml');
	});

	it('keeps whole grams and millilitres below 10', () => {
		expect(quantityText(2.4, 'g')).toBe('2 g');
		expect(quantityText(7.6, 'ml')).toBe('8 ml');
		expect(quantityText(0.2, 'g')).toBe('1 g');
	});

	it('keeps two decimals for kilos and litres', () => {
		expect(quantityText(1.234, 'kg', null, comma)).toBe('1,23 kg');
		expect(quantityText(1.234, 'kg')).toBe('1.23 kg');
	});

	it('shows less than a kilo or a litre in grams or millilitres', () => {
		expect(quantityText(0.004, 'kg')).toBe('4 g');
		expect(quantityText(0.234, 'kg')).toBe('230 g');
		expect(quantityText(0.25, 'L')).toBe('250 ml');
	});

	it('rounds spoons and pinches to quarters', () => {
		expect(quantityText(0.78, 'cucharada')).toBe('¾ cucharada');
		expect(quantityText(2.1, 'cucharadita', 'cucharaditas')).toBe('2 cucharaditas');
		expect(quantityText(0.3, 'tablespoon')).toBe('¼ tablespoon');
		expect(quantityText(1.1, 'tsp')).toBe('1 tsp');
	});

	it('shows nothing for an unknown quantity', () => {
		expect(quantityText(null, 'g')).toBe('');
	});
});

describe('ingredientText', () => {
	it('joins quantity and food, or says "al gusto"', () => {
		expect(ingredientText({ food: 'sal', quantity: null, unit: null })).toBe('sal (al gusto)');
		expect(
			ingredientText({ food: 'ajo', quantity: 1.56, unit: 'diente', unitPlural: 'dientes' })
		).toBe('2 dientes de ajo');
		expect(ingredientText({ food: 'lentejas', quantity: 300, unit: 'g' })).toBe(
			'300 g de lentejas'
		);
		expect(ingredientText({ food: 'cebolla', quantity: 2, unit: null })).toBe('2 cebolla');
	});

	it('uses the plural name for more than one piece', () => {
		const cebolla = { food: 'cebolla', foodPlural: 'cebollas', unit: null };
		expect(ingredientText({ ...cebolla, quantity: 2 })).toBe('2 cebollas');
		expect(ingredientText({ ...cebolla, quantity: 1.2 })).toBe('1½ cebollas');
		expect(ingredientText({ ...cebolla, quantity: 1 })).toBe('1 cebolla');
		expect(ingredientText({ ...cebolla, quantity: 0.3 })).toBe('½ cebolla');
		expect(ingredientText({ ...cebolla, quantity: null })).toBe('cebolla (al gusto)');
	});

	it('uses the plural name of the unit from Mealie, else keeps it singular', () => {
		const jamon = { food: 'jamón serrano', unit: 'loncha' };
		expect(ingredientText({ ...jamon, unitPlural: 'lonchas', quantity: 10 })).toBe(
			'10 lonchas de jamón serrano'
		);
		expect(ingredientText({ ...jamon, unitPlural: 'lonchas', quantity: 1 })).toBe(
			'1 loncha de jamón serrano'
		);
		expect(ingredientText({ ...jamon, unitPlural: null, quantity: 10 })).toBe(
			'10 loncha de jamón serrano'
		);
		expect(ingredientText({ food: 'ajo', unit: 'diente', unitPlural: null, quantity: 3 })).toBe(
			'3 diente de ajo'
		);
	});

	it('uses the plural food after a container or bunch unit', () => {
		const champi = { food: 'champiñón', foodPlural: 'champiñones' };
		expect(
			ingredientText({ ...champi, unit: 'bandeja', unitPlural: 'bandejas', quantity: 1 })
		).toBe('1 bandeja de champiñones');
		expect(
			ingredientText({ ...champi, unit: 'bandeja', unitPlural: 'bandejas', quantity: 2 })
		).toBe('2 bandejas de champiñones');
		expect(ingredientText({ food: 'arroz', foodPlural: null, unit: 'taza', quantity: 1 })).toBe(
			'1 taza de arroz'
		);
	});

	it('keeps the food singular after a unit', () => {
		expect(
			ingredientText({
				food: 'ajo',
				foodPlural: 'ajos',
				quantity: 3,
				unit: 'diente',
				unitPlural: 'dientes'
			})
		).toBe('3 dientes de ajo');
	});
});

describe('ingredientText in English', () => {
	const { ingredientText: en } = labelsFor('en');

	it('writes the quantity, unit and food without a preposition, and "to taste"', () => {
		expect(
			en({ food: 'olive oil', unit: 'tablespoon', unitPlural: 'tablespoons', quantity: 2 })
		).toBe('2 tablespoons olive oil');
		expect(en({ food: 'salt', quantity: null, unit: null })).toBe('salt (to taste)');
		expect(en({ food: 'potatoes', quantity: 1.25, unit: 'kg' })).toBe('1.25 kg potatoes');
	});

	it('rounds English spoons to quarters and pluralises the food after a group unit', () => {
		expect(en({ food: 'honey', unit: 'teaspoon', quantity: 0.3 })).toBe('¼ teaspoon honey');
		expect(
			en({ food: 'strawberry', foodPlural: 'strawberries', unit: 'punnet', quantity: 1 })
		).toBe('1 punnet strawberries');
	});

	it('keeps the Spanish decimal comma in Spanish', () => {
		expect(ingredientText({ food: 'patatas', quantity: 1.25, unit: 'kg' })).toBe(
			'1,25 kg de patatas'
		);
	});
});
