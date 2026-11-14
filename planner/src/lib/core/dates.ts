import type { Day, Slot } from './types';

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function parse(date: string): Date {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d));
}

function format(d: Date): string {
	return d.toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
	const d = parse(date);
	return format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n)));
}

/** The current week's start: today if it is a Sunday, otherwise the Sunday before. */
export function currentWeekStart(today: string): string {
	return addDays(today, -parse(today).getUTCDay());
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidDate(date: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(date) && format(parse(date)) === date;
}

/** The week a page shows: `param` when it is a valid Sunday, otherwise the current week. */
export function selectedWeekStart(param: string | null, today: string): string {
	return param && isValidDate(param) && parse(param).getUTCDay() === 0
		? param
		: currentWeekStart(today);
}

export function slotDate(weekStart: string, slot: Slot): string {
	return addDays(weekStart, slot.day);
}

/** Adds calendar months, clamping to the end of the target month. */
export function addMonths(date: string, n: number): string {
	const d = parse(date);
	const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + n;
	const year = Math.floor(total / 12);
	const month = total % 12;
	const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
	return format(new Date(Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay))));
}

export function dayName(day: Day): string {
	return DAY_NAMES[day];
}

/** The calendar date (YYYY-MM-DD) at `now` in an IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}
