import { fail, redirect } from '@sveltejs/kit';
import { getDb, plannerDeps } from '#lib/server/context.ts';
import {
	CLEAR_TARGETS,
	clearData,
	clearSummary,
	importSettings,
	loadSettings,
	saveSettings,
	type ClearTarget
} from '#lib/server/planner-service.ts';
import { MealieError } from '#lib/server/mealie/client.ts';
import {
	TAG_CONCEPTS,
	type HouseholdConfig,
	type MealieTagMap,
	type MealTime,
	type ProteinTag,
	type RequirementTag,
	type TagConcept
} from '#lib/core/types.ts';
import { householdLabels } from '#lib/server/i18n.ts';
import { getEnv } from '#lib/server/app-env.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import { baseCookieOptions } from '#lib/server/cookies.ts';
import { resignedCookie, SESSION_COOKIE, sessionKey } from '#lib/server/auth.ts';
import { rotateSessionSecret } from '#lib/server/db/secrets-repo.ts';
import { currentSessionKey } from '#lib/server/session.ts';
import { parseTheme, THEME_COOKIE, THEMES } from '#lib/ui/theme.ts';
import type { Actions, PageServerLoad } from './$types';

const TAGS: ProteinTag[] = ['legumes', 'fish', 'oily-fish', 'eggs', 'meat', 'white-meat'];

function num(raw: string): number {
	const text = raw.trim().replace(',', '.');
	return text === '' ? NaN : Number(text);
}

export interface SettingsValues {
	language: string;
	cookingMode: string;
	members: { name: string; factor: string }[];
	quotas: Record<string, string>;
	plannedMeals: string[]; // "weekday-meal", e.g. "1-lunch"
	mainSessionDay: string;
	secondSessionDay: string; // "" = none
	varietyWeeks: string;
	favoriteWeight: string;
	repeatWeight: string;
	requirements: string[];
	mealie: { mainCategory: string; tags: Record<TagConcept, string> };
}

const mealieValues = (map: MealieTagMap): SettingsValues['mealie'] => ({
	mainCategory: map.mainCategory ?? '',
	tags: Object.fromEntries(TAG_CONCEPTS.map((c) => [c, map.tags[c] ?? ''])) as Record<
		TagConcept,
		string
	>
});

function readValues(data: FormData): SettingsValues {
	const text = (key: string) => String(data.get(key) ?? '');
	const indexes = [...data.keys()]
		.map((k) => /^members\.(\d+)\.name$/.exec(k)?.[1])
		.filter((i): i is string => i !== undefined)
		.map(Number)
		.sort((a, b) => a - b);
	return {
		// A form without the selector (a tab opened before it existed) keeps the stored language.
		language: data.has('language') ? text('language') : getConfig(plannerDeps().db).language,
		cookingMode: data.has('cookingMode')
			? text('cookingMode')
			: getConfig(plannerDeps().db).cookingMode,
		members: indexes.map((i) => ({
			name: text(`members.${i}.name`),
			factor: text(`members.${i}.factor`)
		})),
		quotas: Object.fromEntries(TAGS.map((t) => [t, text(`quota.${t}`)])),
		plannedMeals: data.getAll('plannedMeal').map(String),
		mainSessionDay: text('mainSessionDay'),
		secondSessionDay: text('secondSessionDay'),
		varietyWeeks: text('varietyWeeks'),
		favoriteWeight: text('favoriteWeight'),
		repeatWeight: text('repeatWeight'),
		// A form without the Recetas card (a tab opened before it existed) must not clear them.
		requirements: data.has('requirementsShown')
			? data.getAll('requirement').map(String)
			: getConfig(plannerDeps().db).requirements,
		// Same for the Mealie tags section.
		mealie: data.has('mealieShown')
			? {
					mainCategory: text('mealie.mainCategory'),
					tags: Object.fromEntries(TAG_CONCEPTS.map((c) => [c, text(`mealie.tag.${c}`)])) as Record<
						TagConcept,
						string
					>
				}
			: mealieValues(getConfig(plannerDeps().db).mealie)
	};
}

function toConfig(v: SettingsValues): HouseholdConfig {
	return {
		language: v.language as HouseholdConfig['language'],
		cookingMode: v.cookingMode as HouseholdConfig['cookingMode'],
		mealie: {
			mainCategory: v.mealie.mainCategory || null,
			tags: Object.fromEntries(TAG_CONCEPTS.map((c) => [c, v.mealie.tags[c] || null])) as Record<
				TagConcept,
				string | null
			>
		},
		members: v.members.map((m) => ({ name: m.name, factor: num(m.factor) })),
		quotas: TAGS.map((tag) => ({ tag, count: num(v.quotas[tag]) })),
		plannedMeals: v.plannedMeals.map((m) => {
			const [weekday, meal] = m.split('-');
			return { weekday: Number(weekday), meal } as MealTime;
		}),
		mainSessionDay: num(v.mainSessionDay) as HouseholdConfig['mainSessionDay'],
		secondSessionDay:
			v.secondSessionDay === ''
				? null
				: (num(v.secondSessionDay) as HouseholdConfig['mainSessionDay']),
		varietyWeeks: num(v.varietyWeeks),
		favoriteWeight: num(v.favoriteWeight),
		repeatWeight: num(v.repeatWeight),
		requirements: v.requirements as RequirementTag[]
	};
}

function readTargets(data: FormData): ClearTarget[] {
	const picked = data.getAll('target').map(String);
	return CLEAR_TARGETS.filter((t) => picked.includes(t));
}

export const load: PageServerLoad = async ({ cookies }) => {
	const { config, mealie, organizers, resolved } = await loadSettings(plannerDeps());
	return {
		config,
		organizers,
		resolved,
		theme: parseTheme(cookies.get(THEME_COOKIE)),
		passwordProtected: Boolean(getEnv().PLANNER_PASSWORD),
		mealie: mealie.ok ? { ok: true as const, groupSlug: mealie.groupSlug } : { ok: false as const },
		mealieError: mealie.ok ? null : householdLabels().mealieErrorText(mealie.status)
	};
};

export const actions: Actions = {
	save: async ({ request }) => {
		const values = readValues(await request.formData());
		const result = saveSettings(plannerDeps(), toConfig(values));
		if (!result.ok) return fail(400, { action: 'save' as const, errors: result.errors, values });
		return { action: 'save' as const, saved: true as const };
	},
	import: async ({ request }) => {
		const file = (await request.formData()).get('file');
		const result =
			file instanceof File
				? importSettings(plannerDeps(), await file.text())
				: ({
						ok: false,
						errors: {},
						formError: householdLabels().messages.errors.invalidFile
					} as const);
		if (!result.ok) return fail(400, { action: 'import' as const, formError: result.formError });
		return { action: 'import' as const, saved: true as const };
	},
	clearPreview: async ({ request }) => {
		const targets = readTargets(await request.formData());
		if (targets.length === 0)
			return fail(400, {
				action: 'clearPreview' as const,
				clearError: householdLabels().messages.errors.noTarget
			});
		return {
			action: 'clearPreview' as const,
			targets,
			summary: clearSummary(plannerDeps(), targets)
		};
	},
	clear: async ({ request }) => {
		const targets = readTargets(await request.formData());
		if (targets.length === 0)
			return fail(400, {
				action: 'clear' as const,
				clearError: householdLabels().messages.errors.noTarget
			});
		try {
			await clearData(plannerDeps(), targets);
		} catch (e) {
			if (e instanceof MealieError)
				return fail(502, {
					action: 'clear' as const,
					clearError: householdLabels().messages.errors.clearFailed,
					targets
				});
			throw e;
		}
		return { action: 'clear' as const, cleared: targets };
	},
	logoutOthers: ({ cookies, url }) => {
		const password = getEnv().PLANNER_PASSWORD;
		if (!password) redirect(303, '/settings');
		const oldKey = currentSessionKey(password);
		const newKey = sessionKey(rotateSessionSecret(getDb()), password);
		const cookie = resignedCookie(cookies.get(SESSION_COOKIE), oldKey, newKey, Date.now());
		if (cookie) {
			const { value, maxAge } = cookie;
			cookies.set(SESSION_COOKIE, value, {
				...baseCookieOptions(url),
				...(maxAge ? { maxAge } : {})
			});
		}
		return { action: 'logoutOthers' as const, loggedOutOthers: true as const };
	},
	theme: async ({ request, cookies, url }) => {
		const value = String((await request.formData()).get('theme') ?? '');
		if (!THEMES.some((t) => t === value)) return fail(400, { action: 'theme' as const });
		cookies.set(THEME_COOKIE, parseTheme(value), {
			...baseCookieOptions(url),
			maxAge: 60 * 60 * 24 * 365
		});
		return { action: 'theme' as const, themeSaved: true as const };
	}
};
