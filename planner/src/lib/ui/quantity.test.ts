import { describe, expect, it } from 'vitest';
import { ingredientText, quantityText } from './quantity';

describe('quantityText', () => {
	it('rounds countable units up to the next half and pluralises', () => {
		expect(quantityText(1.56, 'diente')).toBe('2 dientes');
		expect(quantityText(0.1, 'diente')).toBe('½ diente');
		expect(quantityText(1.5, null)).toBe('1½');
		expect(quantityText(2.08, null)).toBe('2½');
		expect(quantityText(0.52, null)).toBe('1');
		expect(quantityText(1.2, 'lata')).toBe('1½ latas');
	});

	it('rounds grams and millilitres to 5 below 100 and to 10 from 100', () => {
		expect(quantityText(234, 'g')).toBe('230 g');
		expect(quantityText(104, 'g')).toBe('100 g');
		expect(quantityText(47, 'ml')).toBe('45 ml');
	});

	it('keeps two decimals for kilos and litres', () => {
		expect(quantityText(1.234, 'kg')).toBe('1,23 kg');
	});

	it('rounds spoons and pinches to quarters', () => {
		expect(quantityText(0.78, 'cucharada')).toBe('¾ cucharada');
		expect(quantityText(2.1, 'cucharadita')).toBe('2 cucharaditas');
	});

	it('shows nothing for an unknown quantity', () => {
		expect(quantityText(null, 'g')).toBe('');
	});
});

describe('ingredientText', () => {
	it('joins quantity and food, or says "al gusto"', () => {
		expect(ingredientText({ food: 'sal', quantity: null, unit: null })).toBe('sal (al gusto)');
		expect(ingredientText({ food: 'ajo', quantity: 1.56, unit: 'diente' })).toBe('2 dientes ajo');
	});
});
