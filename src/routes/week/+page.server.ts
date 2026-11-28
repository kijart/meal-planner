import { fail } from '@sveltejs/kit';
import { parseSlotKey, slotKey } from '#lib/core/slot-key.ts';
import { quotaSummary, sessionCounts, slotCooking } from '#lib/core/week-summary.ts';
import { getEnv } from '#lib/server/app-env.ts';
import { plannerDeps } from '#lib/server/context.ts';
import { resolveWeek } from '#lib/server/week-context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import {
	confirmWeek,
	generateDraft,
	loadWeek,
	HistoryWeekError,
	NoWeekError,
	swapDraftSlot,
	togglePin
} from '#lib/server/planner-service.ts';
import { householdLabels } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

interface RecipeCard {
	name: string;
	slug: string;
	fridgeDays: number | null;
	freezable: boolean | null;
	toddlerNotes: string | null;
	imageUrl: string | null;
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function context(url: URL) {
	const deps = plannerDeps();
	const param = url.searchParams.get('week');
	const week = resolveWeek(deps, param);
	return { deps, ...week, stale: param !== null && param !== week.weekStart };
}

async function run(ctx: ReturnType<typeof context>, fn: () => Promise<unknown>) {
	// Acting on another week than the one shown would be a surprise: refuse instead.
	if (ctx.stale) return fail(409, { error: householdLabels().staleWeek });
	try {
		await fn();
	} catch (e) {
		if (e instanceof MealieError)
			return fail(502, { error: householdLabels().mealieErrorText(e.status) });
		if (e instanceof NoWeekError)
			return fail(409, { error: householdLabels().noWeekText(ctx.weekStart, ctx.deps.today) });
		if (e instanceof HistoryWeekError)
			return fail(409, {
				error: householdLabels().messages.errors.historyWeek
			});
		throw e;
	}
	return null;
}

async function slotFrom(request: Request) {
	return parseSlotKey(String((await request.formData()).get('slot') ?? ''));
}

export const load: PageServerLoad = async ({ url }) => {
	const { deps, weekStart, prevWeek, nextWeek, history } = context(url);
	const view = await loadWeek(deps, weekStart);
	const plan = view.week?.plan ?? null;
	const publicUrl = getEnv().MEALIE_PUBLIC_URL;
	return {
		weekStart,
		prevWeek,
		nextWeek,
		history,
		noWeek: householdLabels().noWeekText(weekStart, deps.today),
		plan,
		quotaSummary: plan && quotaSummary(plan, view.quotas),
		sessionCounts:
			plan?.mode === 'batch' && view.sessions ? sessionCounts(plan, view.sessions) : null,
		slotCooking: plan && view.sessions && slotCooking(plan, view.sessions),
		recipesById: Object.fromEntries(
			view.recipes.map((r) => [
				r.id,
				{
					name: r.name,
					slug: r.slug,
					fridgeDays: r.fridgeDays,
					freezable: r.freezable,
					toddlerNotes: view.babyNotes ? r.toddlerNotes : null,
					imageUrl: r.hasImage
						? `${publicUrl}/api/media/recipes/${r.id}/images/min-original.webp`
						: null
				}
			])
		) as Record<string, RecipeCard>,
		issues: view.issues,
		unresolved: view.unresolved,
		favoritesFailed: view.favoritesFailed,
		mealieError: view.mealieError && householdLabels().mealieErrorText(view.mealieError.status),
		confirmed: view.week?.confirmedAt != null,
		recipeBaseUrl:
			view.groupSlug === null ? null : `${publicUrl}/g/${encodeURIComponent(view.groupSlug)}/r/`
	};
};

export const actions: Actions = {
	generate: async ({ url }) => {
		const ctx = context(url);
		const failed = await run(ctx, () => generateDraft(ctx.deps, ctx.weekStart, randomSeed()));
		return failed ?? { generated: true };
	},
	swap: async ({ request, url }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: householdLabels().messages.errors.invalidMeal });
		const ctx = context(url);
		let swapped = true;
		const failed = await run(ctx, async () => {
			({ swapped } = await swapDraftSlot(ctx.deps, ctx.weekStart, slot, randomSeed()));
		});
		return failed ?? (swapped ? null : { noAlternative: true, slot: slotKey(slot) });
	},
	pin: async ({ request, url }) => {
		const slot = await slotFrom(request);
		if (!slot) return fail(400, { error: householdLabels().messages.errors.invalidMeal });
		const ctx = context(url);
		return run(ctx, () => togglePin(ctx.deps, ctx.weekStart, slot));
	},
	confirm: async ({ url }) => {
		const ctx = context(url);
		return (await run(ctx, () => confirmWeek(ctx.deps, ctx.weekStart))) ?? { confirmed: true };
	}
};
