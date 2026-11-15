import { dayName } from '../core/dates.ts';
import type { Slot } from '../core/types.ts';
import { MEAL_LABELS } from './labels.ts';
import { createPending } from './pending.svelte.ts';

/** Swap/pin state for one slot, shared by its row and its detail so only one request runs. */
export function createSlotActions(slot: Slot) {
	// Extra screen-reader context so the repeated "Cambiar"/"Fijar" buttons are distinguishable.
	const where = `${MEAL_LABELS[slot.meal].toLowerCase()} del ${dayName(slot.day).toLowerCase()}`;
	const swapping = createPending({ status: `Cambiando ${where}…` });
	const pinning = createPending();
	return { where, swapping, pinning, swap: swapping.submit, pin: pinning.submit };
}

export type SlotActions = ReturnType<typeof createSlotActions>;
