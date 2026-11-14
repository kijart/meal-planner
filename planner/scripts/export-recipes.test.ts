import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MealieClient } from '../src/lib/server/mealie/client';
import type { MealieRecipeOut } from '../src/lib/server/mealie/map';
import { exportRecipes, toMarkdown } from './export-recipes';

const raw = (slug: string, over: Partial<MealieRecipeOut> = {}): MealieRecipeOut => ({
	id: `id-${slug}`,
	slug,
	name: `Receta ${slug}`,
	recipeCategory: [{ slug: 'plato-principal' }],
	tags: [{ slug: 'legumbre' }, { slug: 'apto-bebe' }],
	recipeServings: 4,
	extras: { fridge_days: '4', freezable: 'true', freezer_months: '3', toddler_notes: 'Sin sal' },
	description: 'Un guiso.',
	orgURL: 'https://example.com/r',
	recipeIngredient: [{ display: '200 g lentejas' }, { display: '1 cebolla' }],
	recipeInstructions: [{ text: 'Sofreír.' }, { text: 'Cocer.' }],
	...over
});

describe('toMarkdown', () => {
	it('writes front matter and Spanish sections', () => {
		const md = toMarkdown(raw('a'), true);
		expect(md.startsWith('---\nsource_app: "mealie-export"\nid: ')).toBe(true);
		expect(md).toContain('fridge_days: 4');
		expect(md).toContain('freezable: true');
		expect(md).toContain('category: "plato-principal"');
		expect(md).toContain('tags: ["legumbre", "apto-bebe"]');
		expect(md).toContain('favorite: true');
		expect(md).toContain('source: "https://example.com/r"');
		expect(md).toContain('toddler_notes: "Sin sal"');
		expect(md).toContain('---\n\nUn guiso.\n\n## Ingredientes\n\n- 200 g lentejas\n- 1 cebolla');
		expect(md).toContain('## Preparación\n\n1. Sofreír.\n2. Cocer.');
	});

	it('writes null for missing values and omits an empty description', () => {
		const md = toMarkdown(
			raw('b', {
				recipeCategory: [],
				tags: [],
				recipeServings: null,
				extras: null,
				description: '',
				orgURL: null
			}),
			false
		);
		for (const k of ['category', 'servings', 'fridge_days', 'freezable', 'freezer_months'])
			expect(md).toContain(`${k}: null`);
		expect(md).toContain('toddler_notes: null');
		expect(md).toContain('tags: []');
		expect(md).toContain('source: null');
		expect(md).toContain('favorite: false');
		expect(md).toContain('---\n\n## Ingredientes');
	});

	it('escapes titles safely via JSON quoting', () => {
		expect(toMarkdown(raw('c', { name: 'Sopa: "dura"\nlinea' }), false)).toContain(
			'title: "Sopa: \\"dura\\"\\nlinea"'
		);
	});
});

describe('exportRecipes', () => {
	let dir: string;
	beforeEach(async () => {
		dir = await mkdtemp(path.join(tmpdir(), 'mirror-'));
	});
	afterEach(() => rm(dir, { recursive: true, force: true }));

	const client = {
		listAllRecipeSlugs: async () => ['a', 'b'],
		getRecipeRaw: async (slug: string) => raw(slug),
		favoriteRecipeIds: async () => new Set(['id-a'])
	} as unknown as MealieClient;

	it('writes one file per recipe and removes only stale files it marked', async () => {
		await writeFile(path.join(dir, 'old.md'), toMarkdown(raw('old')));
		await writeFile(path.join(dir, 'notes.md'), '# My notes\n');
		await writeFile(path.join(dir, 'fake.md'), '---\ntitle: x\n---\nsource_app: "mealie-export"\n');
		await writeFile(path.join(dir, 'keep.txt'), 'keep');
		expect(await exportRecipes(client, dir)).toBe(2);
		expect((await readdir(dir)).sort()).toEqual([
			'a.md',
			'b.md',
			'fake.md',
			'keep.txt',
			'notes.md'
		]);
		expect(await readFile(path.join(dir, 'a.md'), 'utf8')).toContain('favorite: true');
		expect(await readFile(path.join(dir, 'b.md'), 'utf8')).toContain('favorite: false');
	});

	it('creates the output directory when missing', async () => {
		const nested = path.join(dir, 'x', 'recipes');
		expect(await exportRecipes(client, nested)).toBe(2);
		expect((await readdir(nested)).sort()).toEqual(['a.md', 'b.md']);
	});
});
