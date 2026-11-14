import { fail } from '@sveltejs/kit';
import { upcomingWeekStart } from '#lib/core/dates.ts';
import { parseSlotKey } from '#lib/core/slot-key.ts';
import { getEnv } from '#lib/server/app-env.ts';
import { plannerDeps } from '#lib/server/context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import {
	confirmWeek,
	generateDraft,
	loadWeek,
	NoWeekError,
	swapDraftSlot,
	togglePin
} from '#lib/server/planner-service.ts';
import { MEALIE_UNREACHABLE, NO_WEEK } from '#lib/ui/labels.ts';
import type { Actions, PageServerLoad } from './$types';

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function context() {
	const deps = plannerDeps();
	return { deps, weekStart: upcomingWeekStart(deps.today) };
}

/** Maps expected failures to a 4xx/5xx form result; anything else is a bug and stays a 500. */
async function run(fn: () => Promise<unknown>) {
	try {
		await fn();
	} catch (e) {
		if (e instanceof MealieError) return fail(502, { error: MEALIE_UNREACHABLE });
		if (e instanceof NoWeekError) return fail(409, { error: NO_WEEK });
		throw e;
	}
	return null;
}

async function slotFrom(request: Request) {
	return parseSlotKey(String((await request.formData()).get('slot') ?? ''));
}

export const load: PageServerLoad = async () => {
	const { deps, weekStart } = context();
	const view = await loadWeek(deps, weekStart);
	return {
		weekStart,
		plan: view.week?.plan ?? null,
		recipesById: Object.fromEntries(
			view.recipes.map((r) => [r.id, { name: r.name, slug: r.slug }])
		) as Record<string, { name: string; slug: string }>,
		issues: view.issues,
		mealieError: view.mealieError === null ? null : MEALIE_UNREACHABLE,
		confirmed: view.week?.confirmedAt != null,
		recipeBaseUrl:
			view.groupSlug === null
				? null
				: `${getEnv().MEALIE_PUBLIC_URL}/g/${encodeURIComponent(view.groupSlug)}/r/`
	};
};

export const actions: Actions = {
	generate: async () => {
		const { deps, weekStart } = context();
		return run(() => generateDraft(deps, weekStart, randomSeed()));
	},
	swap: async ({ request }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: 'Hueco no válido' });
		const { deps, weekStart } = context();
		return run(() => swapDraftSlot(deps, weekStart, slot, randomSeed()));
	},
	pin: async ({ request }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: 'Hueco no válido' });
		const { deps, weekStart } = context();
		return run(() => togglePin(deps, weekStart, slot));
	},
	confirm: async () => {
		const { deps, weekStart } = context();
		return (await run(() => confirmWeek(deps, weekStart))) ?? { confirmed: true };
	}
};
