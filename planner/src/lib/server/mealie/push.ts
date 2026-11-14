import { addDays, dayName, slotDate } from '../../core/dates';
import { householdFactor, recipeScale } from '../../core/portions';
import type { Session, WeekSessions } from '../../core/sessions';
import { ALL_SLOTS, type HouseholdConfig, type Recipe } from '../../core/types';
import type { MealieRefs, StoredWeek } from '../db/weeks-repo';
import type { MealieClient, PlanEntryInput } from './client';

function planEntries(
	w: StoredWeek,
	sessions: WeekSessions,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig
): PlanEntryInput[] {
	const factor = householdFactor(config.members);
	const entries: PlanEntryInput[] = [];
	for (const slot of ALL_SLOTS) {
		const date = slotDate(w.weekStart, slot);
		const p = w.plan.slots.find((s) => s.slot.day === slot.day && s.slot.meal === slot.meal);
		if (!p) {
			// Generation could not fill it: say so in Mealie rather than leave a silent gap.
			entries.push({ date, entryType: slot.meal, title: 'Sin plato' });
			continue;
		}
		if (p.kind === 'free') {
			entries.push({ date, entryType: p.slot.meal, title: 'Libre' });
			continue;
		}
		const recipe = recipesById.get(p.recipeId);
		if (!recipe) {
			// Deleted or changed in Mealie since planning: a stale recipeId would make Mealie reject it.
			entries.push({ date, entryType: p.slot.meal, title: 'Receta no disponible' });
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
		entries.push({ date: t.date, entryType: 'side', title: `Descongelar: ${name}` });
	}
	return entries;
}

function listName(weekStart: string, s: Session): string {
	const [, mm, dd] = addDays(weekStart, s.day).split('-');
	return `Compra ${dayName(s.day).toLowerCase()} ${dd}/${mm}`;
}

/**
 * Creates the week's plan entries and one shopping list per session in Mealie. On any failure it
 * deletes what this call created (best effort) and rethrows the original error.
 */
export async function pushWeek(
	client: MealieClient,
	w: StoredWeek,
	sessions: WeekSessions,
	recipesById: Map<string, Recipe>,
	config: HouseholdConfig
): Promise<MealieRefs> {
	const refs: MealieRefs = { planEntryIds: [], shoppingListIds: [] };
	try {
		for (const e of planEntries(w, sessions, recipesById, config)) {
			refs.planEntryIds.push(await client.createPlanEntry(e));
		}
		for (const s of [sessions.sunday, sessions.midweek]) {
			if (!s || s.items.length === 0) continue;
			const items = s.items.map((i) => ({ recipeId: i.recipeId, scale: i.scale }));
			refs.shoppingListIds.push(await client.createShoppingList(listName(w.weekStart, s), items));
		}
		return refs;
	} catch (e) {
		for (const id of refs.planEntryIds) await client.deletePlanEntry(id).catch(() => {});
		for (const id of refs.shoppingListIds) await client.deleteShoppingList(id).catch(() => {});
		throw e;
	}
}
