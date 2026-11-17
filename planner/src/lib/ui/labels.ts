import type { Meal, ProteinTag, RequirementTag, UnmetQuota } from '../core/types';
import { addDays, currentWeekStart, dayName, weekdayOf } from '../core/dates';
import type { Day, Slot } from '../core/types';

export const TAG_LABELS: Record<ProteinTag, string> = {
	legumbre: 'Legumbre',
	pescado: 'Pescado',
	'pescado-azul': 'Pescado azul',
	huevo: 'Huevo',
	carne: 'Carne',
	'carne-blanca': 'Carne blanca'
};

export const REQUIREMENT_LABELS: Record<RequirementTag, string> = {
	'apto-bebe': 'Aptas para bebé',
	'bajo-en-sal': 'Bajas en sal'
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

export function weekHeading(weekStart: string): string {
	const from = dayAndMonth(weekStart);
	const to = dayAndMonth(addDays(weekStart, 6));
	return from.month === to.month
		? `Semana del ${from.day} al ${to.day} de ${to.month}`
		: `Semana del ${from.day} de ${from.month} al ${to.day} de ${to.month}`;
}

export function unmetMessage(u: UnmetQuota): string {
	const missing = u.missing === 1 ? 'Falta 1 receta' : `Faltan ${u.missing} recetas`;
	return `${missing} de ${TAG_LABELS[u.tag].toLowerCase()}: añade más recetas en Mealie o revisa Recetas en Ajustes`;
}

export const MEALIE_UNREACHABLE =
	'No se puede conectar con Mealie. Revisa MEALIE_URL y MEALIE_TOKEN en el archivo .env.';
export const MEALIE_REJECTED =
	'Mealie rechazó la operación. Puede que una receta se haya borrado o cambiado en Mealie: revisa la semana.';

/** The banner for a failed Mealie call: only a network or auth failure (null, 401, 403) blames the .env. */
export function mealieErrorText(status: number | null): string {
	return status === null || status === 401 || status === 403 ? MEALIE_UNREACHABLE : MEALIE_REJECTED;
}

export function noWeekText(weekStart: string, today: string): string {
	return weekStart === currentWeekStart(today)
		? 'Aún no hay plan para esta semana'
		: `Aún no hay plan para la ${weekHeading(weekStart).replace(/^S/, 's')}`;
}

export function sessionHeading(weekStart: string, day: Day): string {
	const [, m, d] = addDays(weekStart, day).split('-');
	return `${dayName(day)} ${d}/${m}`;
}

const portionFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

export const portionsText = (n: number) => `${portionFormat.format(n)} raciones`;

export function forecastLineText(l: {
	food: string;
	unit: string | null;
	quantity: number | null;
}): string {
	const quantity = l.quantity === null ? 'al gusto' : portionFormat.format(l.quantity);
	return [quantity, l.unit, l.food].filter(Boolean).join(' ');
}

export function dateText(date: string): string {
	const [y, m, d] = date.split('-');
	return `${d}/${m}/${y}`;
}

const dayNumber = (date: string) => {
	const [y, m, d] = date.split('-').map(Number);
	return Date.UTC(y, m - 1, d) / 86_400_000;
};

export const expiresSoon = (bestBefore: string, today: string) =>
	dayNumber(bestBefore) - dayNumber(today) <= 14;

export function reservedText(
	reservedFor: { weekStart: string; slot: { day: Day; meal: Meal } } | null
): string {
	if (!reservedFor) return '—';
	const [, m, d] = reservedFor.weekStart.split('-');
	const { day, meal } = reservedFor.slot;
	return `Semana del ${d}/${m} · ${MEAL_LABELS[meal]} del ${dayName(day).toLowerCase()}`;
}

export function formStatusText(form: unknown): string {
	if (typeof form !== 'object' || form === null) return '';
	const f = form as {
		confirmed?: unknown;
		noAlternative?: unknown;
		saved?: unknown;
		action?: unknown;
		themeSaved?: unknown;
	};
	if (f.confirmed) return 'Semana guardada en Mealie';
	if (f.noAlternative) return 'No hay otra receta que encaje para este hueco.';
	if (f.saved) return f.action === 'import' ? 'Configuración importada' : 'Configuración guardada';
	if (f.themeSaved) return 'Tema guardado';
	return '';
}

export const cookingText = (day: Day) => `Se cocina el ${dayName(day).toLowerCase()}`;

export const thawText = (date: string) =>
	`Descongelar el ${dayName(weekdayOf(date)).toLowerCase()} ${Number(date.slice(-2))}`;

export const keepingText = (freezable: boolean, fridgeDays: number) =>
	`${freezable ? 'Se congela' : 'No se congela'} · aguanta ${fridgeDays} ${fridgeDays === 1 ? 'día' : 'días'} en nevera`;

function listText(items: string[]): string {
	return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

export function eatDaysText(slots: Slot[]): string {
	const days = [...new Set(slots.map((s) => s.day))].map((d) => dayName(d).toLowerCase());
	const text = listText(days);
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export function freezeChips(slots: Slot[]): string[] {
	const counts = new Map<Day, number>();
	for (const s of slots) counts.set(s.day, (counts.get(s.day) ?? 0) + 1);
	return [...counts].map(([day, n]) => `❄ Congela ${n} para el ${dayName(day).toLowerCase()}`);
}
