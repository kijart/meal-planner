import { addDays, slotDate } from './dates';
import type { WeekSessions } from './sessions';
import { sameSlot, slotKey } from './slot-key';
import type { Day, ProteinTag, Quota, WeekPlan } from './types';

export function quotaSummary(
	plan: WeekPlan,
	quotas: Quota[]
): { tag: ProteinTag; planned: number; target: number }[] {
	return quotas.map((q) => ({
		tag: q.tag,
		planned: plan.slots.filter((s) => s.quotaTag === q.tag).length,
		target: q.count
	}));
}

export function sessionCounts(
	plan: WeekPlan,
	sessions: WeekSessions
): { main: number; second: { day: Day; count: number } | null; fromFreezer: number } {
	return {
		main: sessions.main.items.length,
		second: sessions.second
			? { day: sessions.second.day, count: sessions.second.items.length }
			: null,
		fromFreezer: plan.slots.filter((s) => s.freezerItemId !== null).length
	};
}

export function slotCooking(
	plan: WeekPlan,
	sessions: WeekSessions
): Record<string, { cookDay: Day | null; fromFreezer: boolean; thawOn: string | null }> {
	const out: Record<string, { cookDay: Day | null; fromFreezer: boolean; thawOn: string | null }> =
		{};
	for (const p of plan.slots) {
		let cookDay: Day | null = null;
		let frozen = p.freezerItemId !== null;
		for (const session of [sessions.main, sessions.second]) {
			for (const item of session?.items ?? []) {
				if (item.recipeId !== p.recipeId || !item.eatSlots.some((s) => sameSlot(s, p.slot)))
					continue;
				// Day to day cooks each dish the day it is eaten: there is no session day to show.
				if (plan.mode === 'batch') cookDay = session!.day;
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
