import { describe, expect, it } from 'vitest';
import {
	addDays,
	addMonths,
	currentWeekStart,
	dayName,
	selectedWeekStart,
	slotDate,
	todayIn
} from './dates';

describe('dates', () => {
	it('finds the Sunday on or before today', () => {
		expect(currentWeekStart('2026-11-13')).toBe('2026-11-08'); // Friday
		expect(currentWeekStart('2026-11-15')).toBe('2026-11-15'); // Sunday
		expect(currentWeekStart('2026-11-14')).toBe('2026-11-08'); // Saturday
		expect(currentWeekStart('2027-01-02')).toBe('2026-12-27'); // across year end
	});
	it('selects the week from a valid Sunday param, else the current week', () => {
		expect(selectedWeekStart('2026-11-22', '2026-11-14')).toBe('2026-11-22');
		expect(selectedWeekStart(null, '2026-11-14')).toBe('2026-11-08');
		expect(selectedWeekStart('', '2026-11-14')).toBe('2026-11-08');
		expect(selectedWeekStart('2026-11-23', '2026-11-14')).toBe('2026-11-08'); // a Monday
		expect(selectedWeekStart('2026-02-30', '2026-11-14')).toBe('2026-11-08'); // no such date
		expect(selectedWeekStart('2026-11-2', '2026-11-14')).toBe('2026-11-08');
		expect(selectedWeekStart('2026-11-22x', '2026-11-14')).toBe('2026-11-08');
		expect(selectedWeekStart('hoy', '2026-11-14')).toBe('2026-11-08');
	});
	it('computes slot dates across DST', () => {
		expect(slotDate('2027-03-28', { day: 6, meal: 'lunch' })).toBe('2027-04-03');
	});
	it('adds days across year end', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
	});
	it('clamps months to month end', () => {
		expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
	});
	it('names days in Spanish', () => {
		expect(dayName(0)).toBe('Domingo');
		expect(dayName(6)).toBe('Sábado');
	});
	it('gives today in a time zone', () => {
		const now = new Date('2026-11-14T23:30:00Z');
		expect(todayIn('Europe/Madrid', now)).toBe('2026-11-15');
		expect(todayIn('UTC', now)).toBe('2026-11-14');
	});
});
