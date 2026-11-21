import { plannerDeps } from '#lib/server/context.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import { getWeek } from '#lib/server/db/weeks-repo.ts';
import { resolveWeek } from '#lib/server/week-context.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const deps = plannerDeps();
	const { language, cookingMode } = getConfig(deps.db);
	const batch = cookingMode === 'batch';
	// A batch week planned before switching to day to day still needs its sessions.
	const current = getWeek(deps.db, resolveWeek(deps, null).weekStart);
	return {
		language,
		nav: { sessions: batch || current?.plan.mode === 'batch', freezer: batch }
	};
};
