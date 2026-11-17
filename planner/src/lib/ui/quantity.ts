const COUNTABLE = new Set([null, 'diente', 'lata', 'hoja', 'rama', 'manojo']);
const SPOONS = new Set(['cucharada', 'cucharadita', 'pizca']);
const PLURALS: Record<string, string> = {
	diente: 'dientes',
	lata: 'latas',
	hoja: 'hojas',
	rama: 'ramas',
	manojo: 'manojos',
	cucharada: 'cucharadas',
	cucharadita: 'cucharaditas',
	pizca: 'pizcas'
};
const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

function withFraction(value: number): string {
	const whole = Math.floor(value);
	const part = FRACTIONS[value - whole];
	if (!part) return String(whole);
	return whole === 0 ? part : `${whole}${part}`;
}

const decimal = (value: number) => String(value).replace('.', ',');

// Scaled quantities carry float noise (2.0000000001) that must not round up.
const NOISE = 1e-9;
const SMALLER: Record<string, string> = { kg: 'g', L: 'ml' };

export function quantityText(quantity: number | null, unit: string | null): string {
	if (quantity === null) return '';
	if (unit !== null && unit in SMALLER && quantity < 1) {
		return quantityText(quantity * 1000, SMALLER[unit]);
	}
	let shown: number;
	let text: string;
	if (COUNTABLE.has(unit)) {
		shown = Math.max(0.5, Math.ceil(quantity * 2 - NOISE) / 2);
		text = withFraction(shown);
	} else if (unit !== null && SPOONS.has(unit)) {
		shown = Math.max(0.25, Math.round(quantity * 4) / 4);
		text = withFraction(shown);
	} else if (unit === 'g' || unit === 'ml') {
		const step = quantity < 10 ? 1 : quantity < 100 ? 5 : 10;
		shown = Math.max(step, Math.round(quantity / step) * step);
		text = String(shown);
	} else {
		shown = Math.round(quantity * 100) / 100;
		text = decimal(shown);
	}
	if (unit === null) return text;
	return `${text} ${shown > 1 ? (PLURALS[unit] ?? unit) : unit}`;
}

export function ingredientText(line: {
	food: string;
	quantity: number | null;
	unit: string | null;
}): string {
	return line.quantity === null
		? `${line.food} (al gusto)`
		: `${quantityText(line.quantity, line.unit)} ${line.unit === null ? '' : 'de '}${line.food}`;
}
