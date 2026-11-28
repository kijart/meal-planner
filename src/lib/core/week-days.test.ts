import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './types';
import { plannedSlots, secondDay, toDay, weekdayOfDay } from './week-days';

describe('week days', () => {
	it('counts week days from the main session day', () => {
		expect(toDay(3, 0)).toBe(3);
		expect(toDay(2, 6)).toBe(3);
		expect(weekdayOfDay('2026-11-14', 3)).toBe(2);
	});
	it('turns planned meals into slots in week order', () => {
		expect(
			plannedSlots({
				...DEFAULT_CONFIG,
				mainSessionDay: 6,
				plannedMeals: [
					{ weekday: 0, meal: 'dinner' },
					{ weekday: 6, meal: 'lunch' }
				]
			})
		).toEqual([
			{ day: 0, meal: 'lunch' },
			{ day: 1, meal: 'dinner' }
		]);
		expect(plannedSlots(DEFAULT_CONFIG)).toHaveLength(8);
		expect(plannedSlots(DEFAULT_CONFIG)).not.toContainEqual({ day: 6, meal: 'dinner' });
	});
	it('gives the second session as a week day, or none', () => {
		expect(secondDay({ ...DEFAULT_CONFIG, mainSessionDay: 6, secondSessionDay: 2 })).toBe(3);
		expect(secondDay({ ...DEFAULT_CONFIG, secondSessionDay: null })).toBeNull();
	});
});
