import { addDays, slotDate } from './dates';
import type { WeekSessions } from './sessions';
import { slotKey } from './slot-key';
import type { Day, ProteinTag, Quota, Slot, WeekPlan } from './types';

export function quotaSummary(
	plan: WeekPlan,
	quotas: Quota[]
): { tag: ProteinTag; planned: number; target: number }[] {
	return quotas.map((q) => ({
		tag: q.tag,
		planned: plan.slots.filter((s) => s.kind === 'recipe' && s.quotaTag === q.tag).length,
		target: q.count
	}));
}

export function sessionCounts(
	plan: WeekPlan,
	sessions: WeekSessions
): { sunday: number; midweek: { day: Day; count: number } | null; fromFreezer: number } {
	return {
		sunday: sessions.sunday.items.length,
		midweek: sessions.midweek
			? { day: sessions.midweek.day, count: sessions.midweek.items.length }
			: null,
		fromFreezer: plan.slots.filter((s) => s.kind === 'recipe' && s.freezerItemId !== null).length
	};
}

const sameSlot = (a: Slot, b: Slot) => a.day === b.day && a.meal === b.meal;

export function slotCooking(
	plan: WeekPlan,
	sessions: WeekSessions
): Record<string, { cookDay: Day | null; fromFreezer: boolean; thawOn: string | null }> {
	const out: Record<string, { cookDay: Day | null; fromFreezer: boolean; thawOn: string | null }> =
		{};
	for (const p of plan.slots) {
		if (p.kind !== 'recipe') continue;
		let cookDay: Day | null = null;
		let frozen = p.freezerItemId !== null;
		for (const session of [sessions.sunday, sessions.midweek]) {
			for (const item of session?.items ?? []) {
				if (item.recipeId !== p.recipeId || !item.eatSlots.some((s) => sameSlot(s, p.slot)))
					continue;
				cookDay = session!.day;
				if (item.freezeSlots.some((s) => sameSlot(s, p.slot))) frozen = true;
			}
		}
		const thawDate = addDays(slotDate(plan.weekStart, p.slot), -1);
		const thawOn =
			sessions.thawReminders.find((r) => r.recipeId === p.recipeId && r.date === thawDate)?.date ??
			null;
		out[slotKey(p.slot)] = { cookDay, fromFreezer: frozen, thawOn };
	}
	return out;
}
