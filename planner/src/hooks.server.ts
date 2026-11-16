import type { Handle } from '@sveltejs/kit/hooks';
import { parseTheme, THEME_COOKIE, themeAttribute } from '#lib/ui/theme.ts';

export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		// Read the cookie while rendering, so a theme just saved by a form action applies at once.
		transformPageChunk: ({ html }) =>
			html.replace('%theme%', themeAttribute(parseTheme(event.cookies.get(THEME_COOKIE))))
	});
