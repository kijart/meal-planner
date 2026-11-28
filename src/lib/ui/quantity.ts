import { GROUP_UNITS, SPOON_UNITS } from '../core/units';

// Units outside MEASURED and SPOON_UNITS (diente, lata, loncha…) count pieces.
const MEASURED = new Set(['g', 'ml', 'kg', 'L']);
const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

function withFraction(value: number): string {
	const whole = Math.floor(value);
	const part = FRACTIONS[value - whole];
	if (!part) return String(whole);
	return whole === 0 ? part : `${whole}${part}`;
}

// Scaled quantities carry float noise (2.0000000001) that must not round up.
const NOISE = 1e-9;
const SMALLER: Record<string, string> = { kg: 'g', L: 'ml' };

type Decimal = (value: number) => string;

function rounded(
	quantity: number,
	unit: string | null,
	unitPlural: string | null,
	decimal: Decimal
): { text: string; shown: number } {
	if (unit !== null && unit in SMALLER && quantity < 1) {
		return rounded(quantity * 1000, SMALLER[unit], null, decimal);
	}
	let shown: number;
	let text: string;
	if (unit !== null && SPOON_UNITS.has(unit)) {
		shown = Math.max(0.25, Math.round(quantity * 4) / 4);
		text = withFraction(shown);
	} else if (unit === 'g' || unit === 'ml') {
		const step = quantity < 10 ? 1 : quantity < 100 ? 5 : 10;
		shown = Math.max(step, Math.round(quantity / step) * step);
		text = String(shown);
	} else if (unit !== null && MEASURED.has(unit)) {
		shown = Math.round(quantity * 100) / 100;
		text = decimal(shown);
	} else {
		shown = Math.max(0.5, Math.ceil(quantity * 2 - NOISE) / 2);
		text = withFraction(shown);
	}
	if (unit === null) return { text, shown };
	return { text: `${text} ${shown > 1 ? (unitPlural ?? unit) : unit}`, shown };
}

export function quantityText(
	quantity: number | null,
	unit: string | null,
	unitPlural: string | null = null,
	decimal: Decimal = String
): string {
	return quantity === null ? '' : rounded(quantity, unit, unitPlural, decimal).text;
}

/** The words around a quantity, in the app language. */
export interface IngredientWords {
	toTaste: (food: string) => string;
	withUnit: (quantity: string, food: string) => string;
	decimal: Decimal;
}

export function ingredientText(
	line: {
		food: string;
		foodPlural?: string | null;
		quantity: number | null;
		unit: string | null;
		unitPlural?: string | null;
	},
	words: IngredientWords
): string {
	if (line.quantity === null) return words.toTaste(line.food);
	const { text, shown } = rounded(line.quantity, line.unit, line.unitPlural ?? null, words.decimal);
	if (line.unit !== null) {
		const food = GROUP_UNITS.has(line.unit) && line.foodPlural ? line.foodPlural : line.food;
		return words.withUnit(text, food);
	}
	return `${text} ${shown > 1 && line.foodPlural ? line.foodPlural : line.food}`;
}
