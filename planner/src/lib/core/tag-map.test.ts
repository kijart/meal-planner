import { describe, expect, it } from 'vitest';
import { emptyMealieTagMap } from './types';
import { resolveTagMap, unresolvedConcepts } from './tag-map';

const org = (id: string, slug: string) => ({ id, name: slug, slug });
const ORGANIZERS = {
	tags: [
		org('t-leg', 'legumbre'),
		org('t-fish', 'fish'),
		org('t-oily', 'pescado-azul'),
		org('t-baby', 'apto-bebe'),
		org('t-other', 'crock-pot')
	],
	categories: [org('c-main', 'plato-principal'), org('c-dessert', 'postre')]
};

describe('resolveTagMap', () => {
	it('proposes Mealie tags by their English or Spanish name when nothing is chosen', () => {
		const r = resolveTagMap(emptyMealieTagMap(), ORGANIZERS);
		expect(r.mainCategory).toBe('c-main');
		expect(r.tags.legumes).toBe('t-leg');
		expect(r.tags.fish).toBe('t-fish');
		expect(r.tags['oily-fish']).toBe('t-oily');
		expect(r.tags['baby-safe']).toBe('t-baby');
		expect(r.tags.eggs).toBeNull();
		expect(r.tags['low-salt']).toBeNull();
	});

	it('a chosen id wins, whatever its name', () => {
		const map = emptyMealieTagMap();
		map.tags.legumes = 't-other';
		map.mainCategory = 'c-dessert';
		const r = resolveTagMap(map, ORGANIZERS);
		expect(r.tags.legumes).toBe('t-other');
		expect(r.mainCategory).toBe('c-dessert');
	});

	it('does not propose a tag another concept has chosen', () => {
		const map = emptyMealieTagMap();
		map.tags['oily-fish'] = 't-fish';
		const r = resolveTagMap(map, ORGANIZERS);
		expect(r.tags['oily-fish']).toBe('t-fish');
		expect(r.tags.fish).toBeNull();
	});

	it('a chosen id that no longer exists in Mealie falls back to the proposal', () => {
		const map = emptyMealieTagMap();
		map.tags.legumes = 'gone';
		map.mainCategory = 'gone';
		const r = resolveTagMap(map, ORGANIZERS);
		expect(r.tags.legumes).toBe('t-leg');
		expect(r.mainCategory).toBe('c-main');
	});
});

describe('unresolvedConcepts', () => {
	it('lists the main category, types with a quota and required requirements left without a tag', () => {
		const r = resolveTagMap(emptyMealieTagMap(), { tags: ORGANIZERS.tags, categories: [] });
		expect(
			unresolvedConcepts(r, {
				quotas: [
					{ tag: 'legumes', count: 3 },
					{ tag: 'eggs', count: 2 },
					{ tag: 'meat', count: 0 }
				],
				requirements: ['baby-safe', 'low-salt']
			})
		).toEqual(['mainCategory', 'eggs', 'low-salt']);
	});
});
