import { fail } from '@sveltejs/kit';
import { selectedWeekStart } from '#lib/core/dates.ts';
import { plannerDeps } from '#lib/server/context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import { loadSessions, NoWeekError, toggleCookDouble } from '#lib/server/planner-service.ts';
import { mealieErrorText, noWeekText } from '#lib/ui/labels.ts';
import type { Actions, PageServerLoad } from './$types';

/** The week shown (and acted on): `?semana=` when it is a valid Sunday, else the current week. */
function context(url: URL) {
	const deps = plannerDeps();
	return { deps, weekStart: selectedWeekStart(url.searchParams.get('semana'), deps.today) };
}

export const load: PageServerLoad = async ({ url }) => {
	const { deps, weekStart } = context(url);
	const view = await loadSessions(deps, weekStart);
	const failed = view.mealieError !== null;
	return {
		weekStart,
		hasWeek: view.week !== null,
		confirmed: view.week?.confirmedAt != null,
		noWeek: noWeekText(weekStart, deps.today),
		sessions: failed ? null : view.sessions,
		forecasts: failed ? null : view.forecasts,
		cookDouble: view.week?.cookDouble ?? [],
		// Only what the page shows: never full recipes.
		recipesById: Object.fromEntries(
			[...view.recipesById].map(([id, r]) => [
				id,
				{ name: r.name, freezable: r.freezable, toddlerNotes: r.toddlerNotes }
			])
		) as Record<string, { name: string; freezable: boolean; toddlerNotes: string | null }>,
		mealieError: view.mealieError && mealieErrorText(view.mealieError.status)
	};
};

export const actions: Actions = {
	cookDouble: async ({ request, url }) => {
		const recipeId = String((await request.formData()).get('recipeId') ?? '');
		if (!recipeId) return fail(400, { error: 'Receta no válida' });
		const { deps, weekStart } = context(url);
		try {
			await toggleCookDouble(deps, weekStart, recipeId);
		} catch (e) {
			if (e instanceof MealieError) return fail(502, { error: mealieErrorText(e.status) });
			if (e instanceof NoWeekError) return fail(409, { error: noWeekText(weekStart, deps.today) });
			throw e;
		}
		return null;
	}
};
