import type { Meal, ProteinTag, UnmetQuota } from '../core/types';
import { addDays } from '../core/dates';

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

export function unmetMessage(u: UnmetQuota): string {
	return `Faltan ${u.missing} recetas de ${TAG_LABELS[u.tag].toLowerCase()}: añade más recetas en Mealie`;
}

export const MEALIE_UNREACHABLE =
	'No se puede conectar con Mealie. Revisa MEALIE_URL y MEALIE_TOKEN en el archivo .env.';
export const NO_WEEK = 'Aún no hay plan para esta semana';
