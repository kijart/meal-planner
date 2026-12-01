import { redirect } from '@sveltejs/kit';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { getEnv } from '#lib/server/app-env.ts';
import { SESSION_COOKIE, verifySession } from '#lib/server/auth.ts';
import { closeDb, plannerDeps } from '#lib/server/context.ts';
import { currentSessionKey } from '#lib/server/session.ts';
import { getConfig } from '#lib/server/db/config-repo.ts';
import { parseTheme, THEME_COOKIE, themeAttribute } from '#lib/ui/theme.ts';

// adapter-node emits this once the server has stopped taking requests.
process.on('sveltekit:shutdown', closeDb);

const PUBLIC_PATHS = new Set(['/login', '/health']);

const auth: Handle = ({ event, resolve }) => {
	const password = getEnv().PLANNER_PASSWORD;
	const path = event.url.pathname;
	if (
		!password ||
		PUBLIC_PATHS.has(path) ||
		verifySession(currentSessionKey(password), event.cookies.get(SESSION_COOKIE), Date.now())
	) {
		return resolve(event);
	}
	redirect(303, `/login?next=${encodeURIComponent(path + event.url.search)}`);
};

const theme: Handle = ({ event, resolve }) => {
	let lang: string | undefined;
	return resolve(event, {
		// Read while rendering, so a theme or language just saved by a form action applies at once.
		transformPageChunk: ({ html }) =>
			html
				.replace('%theme%', themeAttribute(parseTheme(event.cookies.get(THEME_COOKIE))))
				.replace('%lang%', () => (lang ??= getConfig(plannerDeps().db).language))
	});
};

export const handle = sequence(auth, theme);
