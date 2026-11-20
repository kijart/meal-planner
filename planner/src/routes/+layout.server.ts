import { plannerDeps } from '#lib/server/context.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ language: getConfig(plannerDeps().db).language });
