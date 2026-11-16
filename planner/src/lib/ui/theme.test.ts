import { describe, expect, it } from 'vitest';
import { parseTheme, themeAttribute, themeCookieOptions } from './theme';

describe('parseTheme', () => {
	it('accepts the known themes', () => {
		expect(parseTheme('light')).toBe('light');
		expect(parseTheme('dark')).toBe('dark');
		expect(parseTheme('system')).toBe('system');
	});

	it('falls back to system for missing or unknown values', () => {
		expect(parseTheme(undefined)).toBe('system');
		expect(parseTheme(null)).toBe('system');
		expect(parseTheme('')).toBe('system');
		expect(parseTheme('blue')).toBe('system');
	});
});

describe('themeAttribute', () => {
	it('adds no attribute for the system theme', () => {
		expect(themeAttribute('system')).toBe('');
	});

	it('forces light or dark', () => {
		expect(themeAttribute('light')).toBe('data-theme="light"');
		expect(themeAttribute('dark')).toBe('data-theme="dark"');
	});
});

describe('themeCookieOptions', () => {
	it('keeps the cookie on plain http, as used on the home network', () => {
		expect(themeCookieOptions(new URL('http://192.168.1.10:3000/settings')).secure).toBe(false);
		expect(themeCookieOptions(new URL('http://casa.local:3000/settings')).secure).toBe(false);
	});

	it('marks it secure over https and lasts a year', () => {
		const options = themeCookieOptions(new URL('https://planner.example/settings'));
		expect(options).toEqual({
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			sameSite: 'lax',
			httpOnly: true,
			secure: true
		});
	});
});
