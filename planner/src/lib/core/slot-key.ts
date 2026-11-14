import { ALL_SLOTS, type Slot } from './types';

/** Form-friendly slot id, e.g. "1-dinner". */
export function slotKey(slot: Slot): string {
	return `${slot.day}-${slot.meal}`;
}

/** Parses a slot key back into one of the 9 planner slots, or null when it is not one. */
export function parseSlotKey(key: string): Slot | null {
	return ALL_SLOTS.find((s) => slotKey(s) === key) ?? null;
}
