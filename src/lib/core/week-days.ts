import { addDays, weekdayOf } from './dates';
import type { Day, HouseholdConfig, Slot, Weekday } from './types';

export function toDay(weekday: Weekday, mainDay: Weekday): Day {
	return ((weekday - mainDay + 7) % 7) as Day;
}

export function weekdayOfDay(weekStart: string, day: Day): Weekday {
	return weekdayOf(addDays(weekStart, day));
}

export const slotOrder = (s: Slot) => s.day * 2 + (s.meal === 'lunch' ? 0 : 1);

export function plannedSlots(config: HouseholdConfig): Slot[] {
	return config.plannedMeals
		.map((m) => ({ day: toDay(m.weekday, config.mainSessionDay), meal: m.meal }))
		.sort((a, b) => slotOrder(a) - slotOrder(b));
}

export function secondDay(config: HouseholdConfig): Day | null {
	return config.secondSessionDay === null
		? null
		: toDay(config.secondSessionDay, config.mainSessionDay);
}
