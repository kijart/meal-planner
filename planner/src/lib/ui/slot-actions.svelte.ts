import type { Slot } from '../core/types.ts';
import { slotWhere } from './labels.ts';
import { createPending } from './pending.svelte.ts';

/** Swap/pin state for one slot, shared by its row and its detail so only one request runs. */
export function createSlotActions(slot: Slot, weekStart: () => string) {
	const swapping = createPending({ status: () => `Cambiando ${slotWhere(weekStart(), slot)}…` });
	const pinning = createPending();
	return { swapping, pinning, swap: swapping.submit, pin: pinning.submit };
}

export type SlotActions = ReturnType<typeof createSlotActions>;
