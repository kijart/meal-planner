import { describe, expect, it } from 'vitest';
import { en } from './en';
import { es } from './es';
import { localeOf, messagesFor } from './index';

function leaves(o: object, path = ''): [string, unknown][] {
	return Object.entries(o).flatMap(([k, v]) =>
		v && typeof v === 'object' ? leaves(v, `${path}${k}.`) : [[`${path}${k}`, v]]
	);
}

describe('dictionaries', () => {
	it('every message is a non-empty string or a function, in both languages', () => {
		for (const dict of [es, en])
			for (const [key, v] of leaves(dict))
				expect(typeof v === 'function' || (typeof v === 'string' && v !== ''), key).toBe(true);
		expect(leaves(en).map(([k]) => k)).toEqual(leaves(es).map(([k]) => k));
	});

	it('picks the dictionary and the Intl locale of a language', () => {
		expect(messagesFor('es')).toBe(es);
		expect(messagesFor('en')).toBe(en);
		expect(localeOf('es')).toBe('es-ES');
		expect(localeOf('en')).toBe('en-GB');
	});
});
