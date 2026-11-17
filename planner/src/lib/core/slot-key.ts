import { WEEK_SLOTS, type Slot } from './types';

export function slotKey(slot: Slot): string {
	return `${slot.day}-${slot.meal}`;
}

export const sameSlot = (a: Slot, b: Slot) => a.day === b.day && a.meal === b.meal;

export function parseSlotKey(key: string): Slot | null {
	return WEEK_SLOTS.find((s) => slotKey(s) === key) ?? null;
}
