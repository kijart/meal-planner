import type { Slot } from '../core/types.ts';
import { i18n } from '../i18n/context.ts';
import { createPending } from './pending.svelte.ts';

/** Swap/pin state for one slot, shared by its row and its detail so only one request runs. */
// Called while a component initialises, so it can read the language context.
export function createSlotActions(slot: Slot, weekStart: () => string) {
	const t = i18n();
	const swapping = createPending({
		status: () => t.m.week.swapping(t.l.slotWhere(weekStart(), slot))
	});
	const pinning = createPending();
	return { swapping, pinning, swap: swapping.submit, pin: pinning.submit };
}

export type SlotActions = ReturnType<typeof createSlotActions>;
