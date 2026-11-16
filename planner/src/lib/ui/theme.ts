export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = 'theme';

export function parseTheme(value: string | undefined | null): Theme {
	return THEMES.find((t) => t === value) ?? 'system';
}

export function themeAttribute(theme: Theme): string {
	return theme === 'system' ? '' : `data-theme="${theme}"`;
}

// SvelteKit marks cookies secure by default, which browsers drop on the plain-http home network.
export function themeCookieOptions(url: URL) {
	return {
		path: '/',
		maxAge: 60 * 60 * 24 * 365,
		sameSite: 'lax' as const,
		httpOnly: true,
		secure: url.protocol === 'https:'
	};
}
