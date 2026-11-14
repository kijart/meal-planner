import { fail } from '@sveltejs/kit';
import { selectedWeekStart } from '#lib/core/dates.ts';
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
import { mealieErrorText, noWeekText } from '#lib/ui/labels.ts';
import type { Actions, PageServerLoad } from './$types';

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** The week shown (and acted on): `?semana=` when it is a valid Sunday, else the current week. */
function context(url: URL) {
	const deps = plannerDeps();
	return { deps, weekStart: selectedWeekStart(url.searchParams.get('semana'), deps.today) };
}

/** Maps expected failures to a 4xx/5xx form result; anything else is a bug and stays a 500. */
async function run(ctx: ReturnType<typeof context>, fn: () => Promise<unknown>) {
	try {
		await fn();
	} catch (e) {
		if (e instanceof MealieError) return fail(502, { error: mealieErrorText(e.status) });
		if (e instanceof NoWeekError)
			return fail(409, { error: noWeekText(ctx.weekStart, ctx.deps.today) });
		throw e;
	}
	return null;
}

async function slotFrom(request: Request) {
	return parseSlotKey(String((await request.formData()).get('slot') ?? ''));
}

export const load: PageServerLoad = async ({ url }) => {
	const { deps, weekStart } = context(url);
	const view = await loadWeek(deps, weekStart);
	return {
		weekStart,
		noWeek: noWeekText(weekStart, deps.today),
		plan: view.week?.plan ?? null,
		recipesById: Object.fromEntries(
			view.recipes.map((r) => [r.id, { name: r.name, slug: r.slug }])
		) as Record<string, { name: string; slug: string }>,
		issues: view.issues,
		mealieError: view.mealieError && mealieErrorText(view.mealieError.status),
		confirmed: view.week?.confirmedAt != null,
		recipeBaseUrl:
			view.groupSlug === null
				? null
				: `${getEnv().MEALIE_PUBLIC_URL}/g/${encodeURIComponent(view.groupSlug)}/r/`
	};
};

export const actions: Actions = {
	generate: async ({ url }) => {
		const ctx = context(url);
		return run(ctx, () => generateDraft(ctx.deps, ctx.weekStart, randomSeed()));
	},
	swap: async ({ request, url }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: 'Hueco no válido' });
		const ctx = context(url);
		let swapped = true;
		const failed = await run(ctx, async () => {
			({ swapped } = await swapDraftSlot(ctx.deps, ctx.weekStart, slot, randomSeed()));
		});
		return failed ?? (swapped ? null : { noAlternative: true });
	},
	pin: async ({ request, url }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: 'Hueco no válido' });
		const ctx = context(url);
		return run(ctx, () => togglePin(ctx.deps, ctx.weekStart, slot));
	},
	confirm: async ({ url }) => {
		const ctx = context(url);
		return (await run(ctx, () => confirmWeek(ctx.deps, ctx.weekStart))) ?? { confirmed: true };
	}
};
