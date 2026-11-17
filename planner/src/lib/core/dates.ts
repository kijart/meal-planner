import type { Day, Slot, Weekday } from './types';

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

export function currentWeekStart(today: string, mainDay: Weekday = 0): string {
	return addDays(today, -((parse(today).getUTCDay() - mainDay + 7) % 7));
}

export function isValidDate(date: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(date) && format(parse(date)) === date;
}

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

export function weekdayOf(date: string): Weekday {
	return parse(date).getUTCDay() as Weekday;
}

export function dayName(day: Weekday): string {
	return DAY_NAMES[day];
}

export function todayIn(timeZone: string, now: Date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}
