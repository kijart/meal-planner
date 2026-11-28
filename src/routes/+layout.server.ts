import { plannerDeps } from '#lib/server/context.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import { hasRecentBatchWeek } from '#lib/server/db/weeks-repo.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const { db, today } = plannerDeps();
	const { language, cookingMode } = getConfig(db);
	const batch = cookingMode === 'batch';
	// A batch week planned before switching to day to day still needs its sessions.
	return {
		language,
		nav: { sessions: batch || hasRecentBatchWeek(db, today), freezer: batch }
	};
};
