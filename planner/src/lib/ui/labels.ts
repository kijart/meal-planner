import type { Meal, ProteinTag, UnmetQuota } from '../core/types';
import { addDays, currentWeekStart, dayName } from '../core/dates';
import type { Day } from '../core/types';

export const TAG_LABELS: Record<ProteinTag, string> = {
	legumbre: 'Legumbre',
	pescado: 'Pescado',
	'pescado-azul': 'Pescado azul',
	huevo: 'Huevo',
	carne: 'Carne',
	'carne-blanca': 'Carne blanca'
};

export const MEAL_LABELS: Record<Meal, string> = { lunch: 'Comida', dinner: 'Cena' };

const MONTHS = [
	'enero',
	'febrero',
	'marzo',
	'abril',
	'mayo',
	'junio',
	'julio',
	'agosto',
	'septiembre',
	'octubre',
	'noviembre',
	'diciembre'
];

const dayAndMonth = (date: string) => {
	const [, m, d] = date.split('-').map(Number);
	return { day: d, month: MONTHS[m - 1] };
};

/** "Semana del 15 al 21 de noviembre", or "Semana del 29 de noviembre al 5 de diciembre". */
export function weekHeading(weekStart: string): string {
	const from = dayAndMonth(weekStart);
	const to = dayAndMonth(addDays(weekStart, 6));
	return from.month === to.month
		? `Semana del ${from.day} al ${to.day} de ${to.month}`
		: `Semana del ${from.day} de ${from.month} al ${to.day} de ${to.month}`;
}

/** "Falta 1 receta de huevo: …" or "Faltan 2 recetas de huevo: …". */
export function unmetMessage(u: UnmetQuota): string {
	const missing = u.missing === 1 ? 'Falta 1 receta' : `Faltan ${u.missing} recetas`;
	return `${missing} de ${TAG_LABELS[u.tag].toLowerCase()}: añade más recetas en Mealie`;
}

export const MEALIE_UNREACHABLE =
	'No se puede conectar con Mealie. Revisa MEALIE_URL y MEALIE_TOKEN en el archivo .env.';
export const MEALIE_REJECTED =
	'Mealie rechazó la operación. Puede que una receta se haya borrado o cambiado en Mealie: revisa la semana.';

/** The banner for a failed Mealie call: only a network or auth failure (null, 401, 403) blames the .env. */
export function mealieErrorText(status: number | null): string {
	return status === null || status === 401 || status === 403 ? MEALIE_UNREACHABLE : MEALIE_REJECTED;
}

/** The no-plan notice: "esta semana" only when the week shown is the current one. */
export function noWeekText(weekStart: string, today: string): string {
	return weekStart === currentWeekStart(today)
		? 'Aún no hay plan para esta semana'
		: `Aún no hay plan para la ${weekHeading(weekStart).replace(/^S/, 's')}`;
}

/** "Domingo 15/11": the session's day name and date. */
export function sessionHeading(weekStart: string, day: Day): string {
	const [, m, d] = addDays(weekStart, day).split('-');
	return `${dayName(day)} ${d}/${m}`;
}

const portionFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

/** "6,2 raciones". */
export const portionsText = (n: number) => `${portionFormat.format(n)} raciones`;

/** "300 g lentejas", "1 zanahoria" or "al gusto sal" style: quantity, optional unit, food. */
export function forecastLineText(l: {
	food: string;
	unit: string | null;
	quantity: number | null;
}): string {
	const quantity = l.quantity === null ? 'al gusto' : portionFormat.format(l.quantity);
	return [quantity, l.unit, l.food].filter(Boolean).join(' ');
}

/** "15/11/2026" from "2026-11-15". */
export function dateText(date: string): string {
	const [y, m, d] = date.split('-');
	return `${d}/${m}/${y}`;
}

const dayNumber = (date: string) => {
	const [y, m, d] = date.split('-').map(Number);
	return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** True when the item's best-before is within 14 days of today (or already past). */
export const expiresSoon = (bestBefore: string, today: string) =>
	dayNumber(bestBefore) - dayNumber(today) <= 14;

/** "Semana del 15/11 · Cena del lunes", or "—" when not reserved. */
export function reservedText(
	reservedFor: { weekStart: string; slot: { day: Day; meal: Meal } } | null
): string {
	if (!reservedFor) return '—';
	const [, m, d] = reservedFor.weekStart.split('-');
	const { day, meal } = reservedFor.slot;
	return `Semana del ${d}/${m} · ${MEAL_LABELS[meal]} del ${dayName(day).toLowerCase()}`;
}
