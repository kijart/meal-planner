export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = 'theme';

export function parseTheme(value: string | undefined | null): Theme {
	return THEMES.find((t) => t === value) ?? 'system';
}

export function themeAttribute(theme: Theme): string {
	return theme === 'system' ? '' : `data-theme="${theme}"`;
}
