import { fail } from '@sveltejs/kit';
import { upcomingWeekStart } from '#lib/core/dates.ts';
import { plannerDeps } from '#lib/server/context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import { loadSessions, NoWeekError, toggleCookDouble } from '#lib/server/planner-service.ts';
import { MEALIE_UNREACHABLE, NO_WEEK } from '#lib/ui/labels.ts';
import type { Actions, PageServerLoad } from './$types';

function context() {
	const deps = plannerDeps();
	return { deps, weekStart: upcomingWeekStart(deps.today) };
}

export const load: PageServerLoad = async () => {
	const { deps, weekStart } = context();
	const view = await loadSessions(deps, weekStart);
	const failed = view.mealieError !== null;
	return {
		weekStart,
		hasWeek: view.week !== null,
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
		mealieError: failed ? MEALIE_UNREACHABLE : null
	};
};

export const actions: Actions = {
	cookDouble: async ({ request }) => {
		const recipeId = String((await request.formData()).get('recipeId') ?? '');
		if (!recipeId) return fail(400, { error: 'Receta no válida' });
		const { deps, weekStart } = context();
		try {
			await toggleCookDouble(deps, weekStart, recipeId);
		} catch (e) {
			if (e instanceof MealieError) return fail(502, { error: MEALIE_UNREACHABLE });
			if (e instanceof NoWeekError) return fail(409, { error: NO_WEEK });
			throw e;
		}
		return null;
	}
};
