import { defineEnvVars } from '@sveltejs/kit/env';

// Raw strings only: validation and defaults live in `$lib/server/env.ts` (parseEnv),
// so scripts can reuse the parser outside SvelteKit.
const optional = { schema: (value: string | undefined) => value };

export const variables = defineEnvVars({
	MEALIE_URL: optional,
	MEALIE_PUBLIC_URL: optional,
	MEALIE_TOKEN: optional,
	DATA_DIR: optional,
	MEALIE_CACHE_TTL_MS: optional,
	TZ: optional,
	PLANNER_PASSWORD: optional
});
