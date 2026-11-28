import { fail } from '@sveltejs/kit';
import { plannerDeps } from '#lib/server/context.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import {
	addToFreezer,
	loadFreezer,
	removeFromFreezer,
	setFreezerPortions,
	stepFreezerPortions
} from '#lib/server/planner-service.ts';
import { householdLabels } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

function parsePortions(raw: FormDataEntryValue | null): number {
	const text = String(raw ?? '')
		.trim()
		.replace(',', '.');
	return text === '' ? NaN : Number(text);
}

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

export const load: PageServerLoad = async () => {
	const deps = plannerDeps();
	const view = await loadFreezer(deps);
	return {
		today: deps.today,
		items: view.items,
		recipes: view.recipes?.map((r) => ({ id: r.id, name: r.name })) ?? null,
		mealieError: view.mealieError && householdLabels().mealieErrorText(view.mealieError.status)
	};
};

export const actions: Actions = {
	add: async ({ request }) => {
		const data = await request.formData();
		const values = {
			recipeId: text(data, 'recipeId'),
			name: text(data, 'name'),
			portions: String(data.get('portions') ?? ''),
			frozenOn: text(data, 'frozenOn')
		};
		try {
			const result = await addToFreezer(plannerDeps(), {
				...values,
				portions: parsePortions(values.portions)
			});
			if (!result.ok) return fail(400, { action: 'add' as const, errors: result.errors, values });
		} catch (e) {
			// Only a selected recipe needs Mealie; anything else is a bug and stays a 500.
			if (e instanceof MealieError)
				return fail(502, { error: householdLabels().mealieErrorText(e.status) });
			throw e;
		}
		return null;
	},
	portions: async ({ request }) => {
		const data = await request.formData();
		const id = Number(text(data, 'id'));
		const raw = String(data.get('portions') ?? '');
		if (!Number.isInteger(id))
			return fail(400, { error: householdLabels().messages.errors.invalidItem });
		const result = setFreezerPortions(plannerDeps(), id, parsePortions(raw));
		if (!result.ok)
			return fail(400, { action: 'portions' as const, id, errors: result.errors, raw });
		return null;
	},
	step: async ({ request }) => {
		const data = await request.formData();
		const id = Number(text(data, 'id'));
		const delta = Number(text(data, 'delta'));
		if (!Number.isInteger(id) || (delta !== 1 && delta !== -1))
			return fail(400, { error: householdLabels().messages.errors.invalidItem });
		const result = stepFreezerPortions(plannerDeps(), id, delta);
		if (!result.ok) return fail(400, { error: result.errors.portions });
		return null;
	},
	remove: async ({ request }) => {
		const id = Number(text(await request.formData(), 'id'));
		if (!Number.isInteger(id))
			return fail(400, { error: householdLabels().messages.errors.invalidItem });
		removeFromFreezer(plannerDeps(), id);
		return null;
	}
};
