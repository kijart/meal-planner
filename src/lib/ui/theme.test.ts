import { describe, expect, it } from 'vitest';
import { parseTheme, themeAttribute } from './theme';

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
