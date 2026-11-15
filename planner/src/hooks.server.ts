import type { Handle } from '@sveltejs/kit/hooks';
import { parseTheme, THEME_COOKIE, themeAttribute } from '#lib/ui/theme.ts';

export const handle: Handle = ({ event, resolve }) => {
	const theme = parseTheme(event.cookies.get(THEME_COOKIE));
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', themeAttribute(theme))
	});
};
