import { plannerDeps } from '#lib/server/context.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	new Response(`${JSON.stringify(getConfig(plannerDeps().db), null, 2)}\n`, {
		headers: {
			'Content-Type': 'application/json',
			'Content-Disposition': 'attachment; filename="config.json"'
		}
	});
