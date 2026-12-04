import { describe, expect, it } from 'vitest';
import { favoriteSlugs, fixtureLang, loadRecipes, unusedTags } from './load';

const PLANNER_SLUGS = [
	'main-course',
	'legumes',
	'fish',
	'oily-fish',
	'eggs',
	'meat',
	'white-meat',
	'baby-safe',
	'low-salt'
];
// Names that read the same in both languages.
const SAME_IN_BOTH = ['g', 'ml', 'tahini'];

describe('fixtureLang', () => {
	it('defaults to Spanish', () => {
		expect(fixtureLang(undefined)).toBe('es');
	});
	it('accepts English', () => {
		expect(fixtureLang('en')).toBe('en');
	});
	it('rejects any other language', () => {
		expect(() => fixtureLang('fr')).toThrow();
	});
});

describe('English fixtures', () => {
	const en = loadRecipes('en');
	const es = loadRecipes('es');

	it('hold the same recipes as the Spanish ones', () => {
		expect(en.map((r) => r.id)).toEqual(es.map((r) => r.id));
		en.forEach((r, i) => {
			const s = es[i];
			expect(r.recipeServings).toBe(s.recipeServings);
			expect(Object.keys(r.extras ?? {})).toEqual(Object.keys(s.extras ?? {}));
			expect(r.extras?.fridge_days).toBe(s.extras?.fridge_days);
			expect(r.extras?.freezable).toBe(s.extras?.freezable);
			expect(r.tags.map((t) => t.id)).toEqual(s.tags.map((t) => t.id));
			expect(r.recipeCategory.map((c) => c.id)).toEqual(s.recipeCategory.map((c) => c.id));
			expect(r.recipeIngredient.map((x) => x.quantity)).toEqual(
				s.recipeIngredient.map((x) => x.quantity)
			);
		});
	});

	it('use the English planner slugs', () => {
		const slugs = en.flatMap((r) => [...r.tags, ...r.recipeCategory].map((o) => o.slug));
		const esSlugs = es.flatMap((r) => [...r.tags, ...r.recipeCategory].map((o) => o.slug));
		const planner = slugs.filter((s) => PLANNER_SLUGS.includes(s));
		expect(planner.length).toBe(slugs.length - slugs.filter((s) => s === 'dessert').length);
		expect(new Set(slugs).size).toBe(new Set(esSlugs).size);
	});

	it('translate every visible name', () => {
		en.forEach((r, i) => {
			const s = es[i];
			const pairs: [string | undefined, string | undefined][] = [
				[r.name, s.name],
				...r.tags.map((t, j): [string, string] => [t.name, s.tags[j].name]),
				...r.recipeIngredient.flatMap((x, j): [string | undefined, string | undefined][] => [
					[x.food?.name, s.recipeIngredient[j].food?.name],
					[x.unit?.name, s.recipeIngredient[j].unit?.name],
					[x.note || undefined, s.recipeIngredient[j].note || undefined]
				])
			];
			for (const [a, b] of pairs) {
				if (a === undefined || SAME_IN_BOTH.includes(a)) continue;
				expect(a, `${r.slug}: "${a}" is still Spanish`).not.toBe(b);
			}
			expect(r.extras?.toddler_notes).not.toBe(s.extras?.toddler_notes ?? '\0');
		});
	});

	it('have unique kebab-case slugs', () => {
		const slugs = en.map((r) => r.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
		for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
	});

	it('mark English favourites and unused tags', () => {
		expect(favoriteSlugs('en').every((f) => en.some((r) => r.slug === f))).toBe(true);
		expect(unusedTags('en').map((t) => t.slug)).toEqual(['low-salt', 'white-fish']);
		expect(favoriteSlugs('es')).toEqual(['lentejas-estofadas', 'pollo-al-limon']);
	});
});
