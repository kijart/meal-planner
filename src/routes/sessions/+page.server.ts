import { fail } from '@sveltejs/kit';
import { plannerDeps } from '#lib/server/context.ts';
import { resolveWeek } from '#lib/server/week-context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import { loadSessions, NoWeekError, toggleCookDouble } from '#lib/server/planner-service.ts';
import { householdLabels } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

function context(url: URL) {
	const deps = plannerDeps();
	const param = url.searchParams.get('week');
	const week = resolveWeek(deps, param);
	return { deps, ...week, stale: param !== null && param !== week.weekStart };
}

export const load: PageServerLoad = async ({ url }) => {
	const { deps, weekStart, prevWeek, nextWeek, history } = context(url);
	const view = await loadSessions(deps, weekStart);
	const daily = view.week?.plan.mode === 'daily';
	const failed = view.mealieError !== null || daily;
	return {
		daily,
		weekStart,
		prevWeek,
		nextWeek,
		history,
		hasWeek: view.week !== null,
		confirmed: view.week?.confirmedAt != null,
		noWeek: householdLabels().noWeekText(weekStart, deps.today),
		sessions: failed ? null : view.sessions,
		dishes: failed ? null : view.dishes,
		cookDouble: view.week?.cookDouble ?? [],
		// Only what the page shows: never full recipes.
		recipesById: Object.fromEntries(
			[...view.recipesById].map(([id, r]) => [
				id,
				{
					name: r.name,
					freezable: r.freezable,
					toddlerNotes: view.babyNotes ? r.toddlerNotes : null
				}
			])
		) as Record<string, { name: string; freezable: boolean | null; toddlerNotes: string | null }>,
		mealieError: view.mealieError && householdLabels().mealieErrorText(view.mealieError.status)
	};
};

export const actions: Actions = {
	cookDouble: async ({ request, url }) => {
		const recipeId = String((await request.formData()).get('recipeId') ?? '');
		if (!recipeId) return fail(400, { error: householdLabels().messages.errors.invalidRecipe });
		const { deps, weekStart, stale } = context(url);
		if (stale) return fail(409, { error: householdLabels().staleWeek });
		try {
			await toggleCookDouble(deps, weekStart, recipeId);
		} catch (e) {
			if (e instanceof MealieError)
				return fail(502, { error: householdLabels().mealieErrorText(e.status) });
			if (e instanceof NoWeekError)
				return fail(409, { error: householdLabels().noWeekText(weekStart, deps.today) });
			throw e;
		}
		return null;
	}
};
