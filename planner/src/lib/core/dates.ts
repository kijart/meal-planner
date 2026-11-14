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

/** Today if it is a Sunday, otherwise the next Sunday. */
export function upcomingWeekStart(today: string): string {
	const dow = parse(today).getUTCDay();
	return dow === 0 ? today : addDays(today, 7 - dow);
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
