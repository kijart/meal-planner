import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
	it('throws a clear message when the token is missing', () => {
		expect(() => parseEnv({ MEALIE_URL: 'http://m' })).toThrow(/MEALIE_TOKEN is required/);
	});

	it('throws when the URL is missing', () => {
		expect(() => parseEnv({ MEALIE_TOKEN: 't' })).toThrow(/MEALIE_URL is required/);
	});

	it('applies defaults and strips trailing slashes', () => {
		expect(parseEnv({ MEALIE_URL: 'http://m:9000//', MEALIE_TOKEN: 't' })).toEqual({
			MEALIE_URL: 'http://m:9000',
			MEALIE_PUBLIC_URL: 'http://m:9000',
			MEALIE_TOKEN: 't',
			DATA_DIR: './data/dev',
			MEALIE_CACHE_TTL_MS: 60000,
			TZ: 'Europe/Madrid'
		});
	});

	it('honours explicit values, including a zero cache TTL', () => {
		const env = parseEnv({
			MEALIE_URL: 'http://m',
			MEALIE_PUBLIC_URL: 'https://pub/',
			MEALIE_TOKEN: 't',
			DATA_DIR: '/d',
			MEALIE_CACHE_TTL_MS: '0'
		});
		expect(env.MEALIE_PUBLIC_URL).toBe('https://pub');
		expect(env.DATA_DIR).toBe('/d');
		expect(env.MEALIE_CACHE_TTL_MS).toBe(0);
	});

	it('accepts a valid TZ and rejects an unknown one', () => {
		const base = { MEALIE_URL: 'http://m', MEALIE_TOKEN: 't' };
		expect(parseEnv({ ...base, TZ: 'UTC' }).TZ).toBe('UTC');
		expect(() => parseEnv({ ...base, TZ: 'Mars/Olympus' })).toThrow(/TZ/);
	});
});

describe('PLANNER_PASSWORD', () => {
	const base = { MEALIE_URL: 'http://m', MEALIE_TOKEN: 't' };

	it('is off when unset or empty', () => {
		expect(parseEnv(base).PLANNER_PASSWORD).toBeUndefined();
		expect(parseEnv({ ...base, PLANNER_PASSWORD: '' }).PLANNER_PASSWORD).toBeUndefined();
	});

	it('is kept as given when set', () => {
		expect(parseEnv({ ...base, PLANNER_PASSWORD: ' s3cret ' }).PLANNER_PASSWORD).toBe(' s3cret ');
	});
});
