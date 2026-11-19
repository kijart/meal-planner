import type { Meal, ProteinTag, RequirementTag, UnmetQuota } from '../core/types';
import { addDays, currentWeekStart, dayName, weekdayOf } from '../core/dates';
import type { Day, Slot, Weekday } from '../core/types';
import { weekdayOfDay } from '../core/week-days';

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

// A week starts on its own main session day, so its start's weekday finds the current week.
export function noWeekText(weekStart: string, today: string): string {
	return weekStart === currentWeekStart(today, weekdayOf(weekStart))
		? 'Aún no hay plan para esta semana'
		: `Aún no hay plan para la ${weekHeading(weekStart).replace(/^S/, 's')}`;
}

export const historyText = (weekStart: string) =>
	`Esta semana empieza el ${dayName(weekdayOf(weekStart)).toLowerCase()}, de antes de cambiar el día de la sesión principal.`;

export function sessionHeading(weekStart: string, day: Day): string {
	const [, m, d] = addDays(weekStart, day).split('-');
	return `${dayName(weekdayOfDay(weekStart, day))} ${d}/${m}`;
}

const portionFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

export function portionsText(n: number): string {
	const text = portionFormat.format(n);
	return `${text} ${text === '1' ? 'ración' : 'raciones'}`;
}

export function shortDateText(date: string, today: string): string {
	const [y, m, d] = date.split('-');
	const text = `${Number(d)} ${MONTHS[Number(m) - 1].slice(0, 3)}`;
	return y === today.slice(0, 4) ? text : `${text} ${y}`;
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
	const weekday = dayName(weekdayOfDay(reservedFor.weekStart, day)).toLowerCase();
	return `Semana del ${d}/${m} · ${MEAL_LABELS[meal]} del ${weekday}`;
}

export function formStatusText(form: unknown): string {
	if (typeof form !== 'object' || form === null) return '';
	const f = form as {
		confirmed?: unknown;
		noAlternative?: unknown;
		saved?: unknown;
		action?: unknown;
		themeSaved?: unknown;
		cleared?: ('weeks' | 'freezer' | 'config')[];
	};
	if (f.confirmed) return 'Semana guardada en Mealie';
	if (f.noAlternative) return 'No hay otra receta que encaje para esta comida.';
	if (f.saved) return f.action === 'import' ? 'Configuración importada' : 'Configuración guardada';
	if (f.themeSaved) return 'Tema guardado';
	if (f.cleared) return clearedText(f.cleared);
	return '';
}

const weekdayName = (weekStart: string, day: Day) =>
	dayName(weekdayOfDay(weekStart, day)).toLowerCase();

export const cookingText = (weekStart: string, day: Day) =>
	`Se cocina el ${weekdayName(weekStart, day)}`;

export const STALE_WEEK = 'Esta semana ya no está en el planificador. Abre Semana de nuevo.';

export const mayNotKeepText = (weekStart: string, eatSlots: Slot[]) =>
	`⚠ Puede no aguantar hasta el ${weekdayName(weekStart, eatSlots[eatSlots.length - 1].day)}`;

export const slotWhere = (weekStart: string, slot: Slot) =>
	`${MEAL_LABELS[slot.meal].toLowerCase()} del ${weekdayName(weekStart, slot.day)}`;

export const thawText = (date: string) =>
	`Descongelar el ${dayName(weekdayOf(date)).toLowerCase()} ${Number(date.slice(-2))}`;

export const keepingText = (freezable: boolean, fridgeDays: number) =>
	`${freezable ? 'Se congela' : 'No se congela'} · aguanta ${fridgeDays} ${fridgeDays === 1 ? 'día' : 'días'} en nevera`;

function listText(items: string[]): string {
	return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

export function eatDaysText(weekStart: string, slots: Slot[]): string {
	const days = [...new Set(slots.map((s) => s.day))].map((d) => weekdayName(weekStart, d));
	const text = listText(days);
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export function freezeChips(weekStart: string, slots: Slot[]): string[] {
	const counts = new Map<Day, number>();
	for (const s of slots) counts.set(s.day, (counts.get(s.day) ?? 0) + 1);
	return [...counts].map(([day, n]) => `❄ Congela ${n} para el ${weekdayName(weekStart, day)}`);
}

export function familySummary(members: { factor: number }[]): string {
	const total = members.reduce((sum, m) => sum + (Number.isFinite(m.factor) ? m.factor : 0), 0);
	const people = members.length === 1 ? '1 persona' : `${members.length} personas`;
	const eat = members.length === 1 ? 'come' : 'comen';
	const portions = portionFormat.format(Math.round(total * 100) / 100);
	return `${people} · ${eat} ${portions} ${total === 1 ? 'ración' : 'raciones'} de adulto`;
}

export function varietySummary(weeks: number, favoriteWeight: number, repeatWeight: number) {
	const parts = [
		weeks > 0 ? `No repetir en ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}` : 'Se puede repetir'
	];
	const factor = (n: number) => `×${portionFormat.format(n)}`;
	if (favoriteWeight > 0) parts.push(`favoritas ${factor(favoriteWeight)}`);
	if (repeatWeight > 0) parts.push(`repetir en la semana ${factor(repeatWeight)}`);
	return parts.join(' · ');
}

export function cookingDaysSummary(main: Weekday, second: Weekday | null): string {
	const rest =
		second === null ? 'sin segunda sesión' : `segunda el ${dayName(second).toLowerCase()}`;
	return `${dayName(main)} · ${rest}`;
}

export function requirementsSummary(tags: RequirementTag[]): string {
	return tags.length === 0
		? 'Todas las recetas'
		: tags.map((t) => REQUIREMENT_LABELS[t]).join(' · ');
}

export function clearLines(s: {
	weeks: number | null;
	confirmedWeeks: number;
	freezerItems: number | null;
	config: boolean;
}): string[] {
	const lines: string[] = [];
	if (s.weeks !== null) {
		let text = `${s.weeks} ${s.weeks === 1 ? 'semana' : 'semanas'}`;
		if (s.weeks === 1 && s.confirmedWeeks === 1) text += ', confirmada en Mealie';
		else if (s.confirmedWeeks > 0)
			text += `, ${s.confirmedWeeks} de ellas ${s.confirmedWeeks === 1 ? 'confirmada' : 'confirmadas'} en Mealie`;
		lines.push(text);
	}
	if (s.freezerItems !== null)
		lines.push(`${s.freezerItems} ${s.freezerItems === 1 ? 'plato' : 'platos'} del congelador`);
	if (s.config) lines.push('La configuración');
	return lines;
}

const CLEARED: Record<'weeks' | 'freezer' | 'config', string> = {
	weeks: 'semanas',
	freezer: 'congelador',
	config: 'configuración'
};

export function clearedText(targets: ('weeks' | 'freezer' | 'config')[]): string {
	const names = targets.map((t) => CLEARED[t]);
	const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
	return `Datos borrados: ${list}.`;
}
