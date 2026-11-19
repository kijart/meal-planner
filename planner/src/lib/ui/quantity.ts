// Units outside MEASURED and SPOONS (diente, lata, loncha…) count pieces.
const MEASURED = new Set(['g', 'ml', 'kg', 'L']);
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
// After these units Spanish names the pieces in plural: «1 bandeja de champiñones».
const GROUPS = new Set([
	'bandeja',
	'paquete',
	'bolsa',
	'puñado',
	'taza',
	'tazón',
	'lata',
	'bote',
	'tarro',
	'caja',
	'manojo'
]);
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

function rounded(
	quantity: number,
	unit: string | null,
	unitPlural: string | null = null
): { text: string; shown: number } {
	if (unit !== null && unit in SMALLER && quantity < 1) {
		return rounded(quantity * 1000, SMALLER[unit]);
	}
	let shown: number;
	let text: string;
	if (unit !== null && SPOONS.has(unit)) {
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
	return { text: `${text} ${shown > 1 ? (unitPlural ?? PLURALS[unit] ?? unit) : unit}`, shown };
}

export function quantityText(
	quantity: number | null,
	unit: string | null,
	unitPlural: string | null = null
): string {
	return quantity === null ? '' : rounded(quantity, unit, unitPlural).text;
}

export function ingredientText(line: {
	food: string;
	foodPlural?: string | null;
	quantity: number | null;
	unit: string | null;
	unitPlural?: string | null;
}): string {
	if (line.quantity === null) return `${line.food} (al gusto)`;
	const { text, shown } = rounded(line.quantity, line.unit, line.unitPlural);
	if (line.unit !== null) {
		const food = GROUPS.has(line.unit) && line.foodPlural ? line.foodPlural : line.food;
		return `${text} de ${food}`;
	}
	return `${text} ${shown > 1 && line.foodPlural ? line.foodPlural : line.food}`;
}
