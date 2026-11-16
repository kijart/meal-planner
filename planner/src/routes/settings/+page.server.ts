import { fail } from '@sveltejs/kit';
import { plannerDeps } from '#lib/server/context.ts';
import { importSettings, loadSettings, saveSettings } from '#lib/server/planner-service.ts';
import type { HouseholdConfig, ProteinTag, RequirementTag, Slot } from '#lib/core/types.ts';
import { mealieErrorText } from '#lib/ui/labels.ts';
import { getEnv } from '#lib/server/app-env.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import { baseCookieOptions } from '#lib/server/cookies.ts';
import { parseTheme, THEME_COOKIE, THEMES } from '#lib/ui/theme.ts';
import type { Actions, PageServerLoad } from './$types';

const TAGS: ProteinTag[] = [
	'legumbre',
	'pescado',
	'pescado-azul',
	'huevo',
	'carne',
	'carne-blanca'
];

function num(raw: string): number {
	const text = raw.trim().replace(',', '.');
	return text === '' ? NaN : Number(text);
}

export interface SettingsValues {
	members: { name: string; factor: string }[];
	quotas: Record<string, string>;
	freeSlots: string[]; // "day-meal", e.g. "6-dinner"
	varietyWeeks: string;
	favoriteWeight: string;
	repeatWeight: string;
	midweekSessionDay: string;
	requirements: string[];
}

function readValues(data: FormData): SettingsValues {
	const text = (key: string) => String(data.get(key) ?? '');
	const indexes = [...data.keys()]
		.map((k) => /^members\.(\d+)\.name$/.exec(k)?.[1])
		.filter((i): i is string => i !== undefined)
		.map(Number)
		.sort((a, b) => a - b);
	return {
		members: indexes.map((i) => ({
			name: text(`members.${i}.name`),
			factor: text(`members.${i}.factor`)
		})),
		quotas: Object.fromEntries(TAGS.map((t) => [t, text(`quota.${t}`)])),
		freeSlots: data.getAll('freeSlot').map(String),
		varietyWeeks: text('varietyWeeks'),
		favoriteWeight: text('favoriteWeight'),
		repeatWeight: text('repeatWeight'),
		midweekSessionDay: text('midweekSessionDay'),
		// A form without the Recetas card (a tab opened before it existed) must not clear them.
		requirements: data.has('requirementsShown')
			? data.getAll('requirement').map(String)
			: getConfig(plannerDeps().db).requirements
	};
}

function toConfig(v: SettingsValues): HouseholdConfig {
	return {
		members: v.members.map((m) => ({ name: m.name, factor: num(m.factor) })),
		quotas: TAGS.map((tag) => ({ tag, count: num(v.quotas[tag]) })),
		freeSlots: v.freeSlots.map((s) => {
			const [day, meal] = s.split('-');
			return { day: Number(day), meal } as Slot;
		}),
		varietyWeeks: num(v.varietyWeeks),
		favoriteWeight: num(v.favoriteWeight),
		repeatWeight: num(v.repeatWeight),
		midweekSessionDay: num(v.midweekSessionDay) as HouseholdConfig['midweekSessionDay'],
		requirements: v.requirements as RequirementTag[]
	};
}

export const load: PageServerLoad = async ({ cookies }) => {
	const { config, mealie } = await loadSettings(plannerDeps());
	return {
		config,
		theme: parseTheme(cookies.get(THEME_COOKIE)),
		passwordProtected: Boolean(getEnv().PLANNER_PASSWORD),
		mealie: mealie.ok ? { ok: true as const, groupSlug: mealie.groupSlug } : { ok: false as const },
		mealieError: mealie.ok ? null : mealieErrorText(mealie.status)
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
				: ({ ok: false, errors: {}, formError: 'Archivo de configuración no válido' } as const);
		if (!result.ok) return fail(400, { action: 'import' as const, formError: result.formError });
		return { action: 'import' as const, saved: true as const };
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
