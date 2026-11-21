import { addDays, slotDate } from '../../core/dates';
import { householdFactor, recipeScale } from '../../core/portions';
import type { Session, WeekSessions } from '../../core/sessions';
import type { HouseholdConfig, Recipe } from '../../core/types';
import { weekdayOfDay } from '../../core/week-days';
import type { MealieRefs, StoredWeek } from '../db/weeks-repo';
import { messagesFor, type Messages } from '../../i18n';
import type { MealieClient, PlanEntryInput } from './client';

function planEntries(
	w: StoredWeek,
	sessions: WeekSessions,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig,
	m: Messages
): PlanEntryInput[] {
	const factor = householdFactor(config.members);
	const entries: PlanEntryInput[] = [];
	for (const slot of w.plan.meals) {
		const date = slotDate(w.weekStart, slot);
		const p = w.plan.slots.find((s) => s.slot.day === slot.day && s.slot.meal === slot.meal);
		if (!p) {
			// Generation could not fill it: say so in Mealie rather than leave a silent gap.
			entries.push({ date, entryType: slot.meal, title: m.mealie.noDish });
			continue;
		}
		const recipe = recipesById.get(p.recipeId);
		if (!recipe) {
			// Deleted or changed in Mealie since planning: a stale recipeId would make Mealie reject it.
			entries.push({ date, entryType: p.slot.meal, title: m.mealie.recipeUnavailable });
			continue;
		}
		entries.push({
			date,
			entryType: p.slot.meal,
			recipeId: p.recipeId,
			recipeScale: recipeScale(factor, recipe)
		});
	}
	for (const t of sessions.thawReminders) {
		const name = recipesById.get(t.recipeId)?.name ?? t.recipeId;
		entries.push({ date: t.date, entryType: 'side', title: m.mealie.thaw(name) });
	}
	return entries;
}

function listName(w: StoredWeek, s: Session, m: Messages): string {
	const [, mm, dd] = addDays(w.weekStart, s.day).split('-');
	// Day to day shops once for the whole week, not for a cooking session.
	if (w.plan.mode === 'daily') return m.mealie.weekShoppingList(`${dd}/${mm}`);
	return m.mealie.shoppingList(weekdayOfDay(w.weekStart, s.day), `${dd}/${mm}`);
}

// On failure, deletes what this call created (best effort) and rethrows the original error.
export async function pushWeek(
	client: MealieClient,
	w: StoredWeek,
	sessions: WeekSessions,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig
): Promise<MealieRefs> {
	const refs: MealieRefs = { planEntryIds: [], shoppingListIds: [] };
	const m = messagesFor(config.language);
	try {
		for (const e of planEntries(w, sessions, recipesById, config, m)) {
			refs.planEntryIds.push(await client.createPlanEntry(e));
		}
		for (const s of [sessions.main, sessions.second]) {
			if (!s || s.items.length === 0) continue;
			const items = s.items.map((i) => ({ recipeId: i.recipeId, scale: i.scale }));
			refs.shoppingListIds.push(await client.createShoppingList(listName(w, s, m), items));
		}
		return refs;
	} catch (e) {
		for (const id of refs.planEntryIds) await client.deletePlanEntry(id).catch(() => {});
		for (const id of refs.shoppingListIds) await client.deleteShoppingList(id).catch(() => {});
		throw e;
	}
}
