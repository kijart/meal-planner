import { ALL_SLOTS, type Slot } from './types';

export function slotKey(slot: Slot): string {
	return `${slot.day}-${slot.meal}`;
}

export function parseSlotKey(key: string): Slot | null {
	return ALL_SLOTS.find((s) => slotKey(s) === key) ?? null;
}
