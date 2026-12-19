import { describe, expect, it, vi } from 'vitest';
import { emptyMealieTagMap } from '../../core/types';
import { resolveTagMap } from '../../core/tag-map';
import { createMealieClient, MealieError, type CachedRecipe, type RecipeStore } from './client';

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

const summary = (slug: string, cat = 'plato-principal', tag = 'apto-bebe') => ({
	id: `id-${slug}`,
	slug,
	name: slug,
	updatedAt: 't1',
	recipeCategory: [{ id: cat, slug: cat }],
	tags: [
		{ id: tag, slug: tag },
		{ id: 'legumbre', slug: 'legumbre' }
	]
});

// Mealie ids equal the slugs here, so the name proposals resolve every concept.
const RESOLVED = resolveTagMap(emptyMealieTagMap(), {
	tags: ['legumbre', 'apto-bebe'].map((slug) => ({ id: slug, name: slug, slug })),
	categories: [{ id: 'plato-principal', name: 'plato-principal', slug: 'plato-principal' }]
});
const full = (slug: string) => ({
	...summary(slug),
	recipeServings: 4,
	extras: { fridge_days: '3', freezable: 'true' },
	recipeIngredient: []
});

function memoryStore(
	initial: CachedRecipe[] = []
): RecipeStore & { rows: Map<string, CachedRecipe> } {
	const rows = new Map(initial.map((r) => [r.recipe.id, r]));
	return {
		rows,
		load: () => new Map(rows),
		update(saved, keepIds) {
			for (const r of saved) rows.set(r.recipe.id, r);
			for (const id of [...rows.keys()]) if (!keepIds.includes(id)) rows.delete(id);
		}
	};
}

function router(routes: Record<string, (url: URL) => Response>) {
	return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		const key = `${init?.method ?? 'GET'} ${url.pathname}`;
		const h = routes[key];
		if (!h) throw new Error(`unexpected ${key}`);
		return h(url);
	});
}

const HOUSEHOLD_FILTER = 'favoritedBy.householdId = "h1"';
const listRoutes = {
	'GET /api/users/self': () => json({ groupSlug: 'home', householdId: 'h1' }),
	'GET /api/recipes': (url: URL) =>
		url.searchParams.get('queryFilter') === HOUSEHOLD_FILTER
			? json({ items: [{ id: 'id-a' }] })
			: json({
					items: [
						summary('a'),
						summary('b'),
						summary('c', 'base'),
						summary('d', 'plato-principal', 'x')
					]
				}),
	'GET /api/recipes/a': () => json(full('a')),
	'GET /api/recipes/b': () =>
		json({ ...full('b'), extras: {}, recipeServings: 0, recipeYieldQuantity: 0 }),
	'GET /api/recipes/d': () => json({ ...full('d'), tags: [{ id: 'legumbre', slug: 'legumbre' }] })
};

describe('MealieClient', () => {
	it('sends the Bearer header and lists every main dish, filtering summaries first', async () => {
		const fetch = router(listRoutes);
		const client = createMealieClient({ baseUrl: 'http://m/', token: 'tok', fetch });
		const res = await client.listRecipes(RESOLVED);
		expect(res.recipes.map((r) => r.slug)).toEqual(['a', 'd']);
		expect(res.recipes.map((r) => r.requirements)).toEqual([['baby-safe'], []]);
		expect(res.recipes[0].favorite).toBe(true);
		expect(res.issues).toMatchObject([
			{ slug: 'b', problems: ['fridgeDays', 'freezable', 'servings'] }
		]);
		const paths = fetch.mock.calls.map((c) => new URL(String(c[0])).pathname);
		expect(paths).not.toContain('/api/recipes/c');
		for (const [, init] of fetch.mock.calls) {
			expect(new Headers(init?.headers).get('authorization')).toBe('Bearer tok');
		}
		expect(String(fetch.mock.calls[0][0])).toBe('http://m/api/recipes?perPage=-1');
	});

	it('rejects with MealieError(401) on unauthorized', async () => {
		const fetch = router({ ...listRoutes, 'GET /api/recipes': () => json({}, 401) });
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		await expect(client.listRecipes(RESOLVED)).rejects.toMatchObject({
			name: 'MealieError',
			status: 401
		});
		await expect(client.listRecipes(RESOLVED)).rejects.toBeInstanceOf(MealieError);
	});

	it('rejects with MealieError(null) on network failure', async () => {
		const fetch = vi.fn().mockRejectedValue(new TypeError('boom'));
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		await expect(client.ping()).rejects.toMatchObject({ status: null });
	});

	it('gives up on a Mealie that never answers, as a network failure', async () => {
		const fetch = vi.fn(
			(_url: string | URL | Request, init?: RequestInit) =>
				new Promise<Response>((_, reject) =>
					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				)
		);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch, timeoutMs: 20 });
		await expect(client.ping()).rejects.toMatchObject({ name: 'MealieError', status: null });
	});

	it('gives up on a response whose body stalls, as a network failure', async () => {
		const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
			const body = new ReadableStream({
				start(controller) {
					init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
				}
			});
			return new Response(body, { status: 200 });
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch, timeoutMs: 20 });
		await expect(client.ping()).rejects.toMatchObject({ name: 'MealieError', status: null });
	});

	it('a favourites query failing for another reason fails the listing', async () => {
		const bad = router({
			...listRoutes,
			'GET /api/recipes': (url: URL) =>
				url.searchParams.has('queryFilter') ? json({}, 500) : listRoutes['GET /api/recipes'](url)
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch: bad });
		await expect(client.listRecipes(RESOLVED)).rejects.toMatchObject({ status: 500 });
	});

	it('caches listRecipes within the TTL and not when TTL is 0', async () => {
		const fetch = router(listRoutes);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		await client.listRecipes(RESOLVED);
		const n = fetch.mock.calls.length;
		await client.listRecipes(RESOLVED);
		expect(fetch.mock.calls.length).toBe(n);

		const fetch0 = router(listRoutes);
		const c0 = createMealieClient({
			baseUrl: 'http://m',
			token: 't',
			fetch: fetch0,
			cacheTtlMs: 0
		});
		await c0.listRecipes(RESOLVED);
		const n0 = fetch0.mock.calls.length;
		await c0.listRecipes(RESOLVED);
		expect(fetch0.mock.calls.length).toBe(2 * n0);
	});

	it('limits full-recipe fetches to 5 at a time', async () => {
		let active = 0;
		let peak = 0;
		const slugs = Array.from({ length: 12 }, (_, i) => `r${i}`);
		const fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(String(input));
			const p = url.pathname;
			if (p === '/api/users/self') return json({ householdId: 'h1' });
			if (p === '/api/recipes' && url.searchParams.has('queryFilter')) return json({ items: [] });
			if (p === '/api/recipes') return json({ items: slugs.map((s) => summary(s)) });
			active++;
			peak = Math.max(peak, active);
			await new Promise((r) => setTimeout(r, 5));
			active--;
			return json(full(p.split('/').pop()!));
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		const res = await client.listRecipes(RESOLVED);
		expect(res.recipes).toHaveLength(12);
		expect(peak).toBeLessThanOrEqual(5);
		expect(peak).toBeGreaterThan(1);
	});

	it('pings and returns the group slug', async () => {
		const fetch = router({ 'GET /api/users/self': () => json({ groupSlug: 'home' }) });
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect(await client.ping()).toEqual({ groupSlug: 'home' });
	});

	it('creates and deletes plan entries', async () => {
		let body: unknown;
		const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const p = new URL(String(input)).pathname;
			if (init?.method === 'POST' && p === '/api/households/mealplans') {
				body = JSON.parse(String(init.body));
				return json({ id: 7 }, 201);
			}
			if (init?.method === 'DELETE' && p === '/api/households/mealplans/7')
				return new Response(null, { status: 204 });
			throw new Error('unexpected');
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		const id = await client.createPlanEntry({
			date: '2026-11-15',
			entryType: 'dinner',
			recipeId: 'r1',
			recipeScale: 1.5
		});
		expect(id).toBe('7');
		expect(body).toEqual({
			date: '2026-11-15',
			entryType: 'dinner',
			title: '',
			text: '',
			recipeId: 'r1',
			recipeScale: 1.5
		});
		await expect(client.deletePlanEntry('7')).resolves.toBeUndefined();
	});

	it('creates and deletes shopping lists', async () => {
		const calls: [string, string, unknown][] = [];
		const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const p = new URL(String(input)).pathname;
			calls.push([
				init?.method ?? 'GET',
				p,
				init?.body ? JSON.parse(String(init.body)) : undefined
			]);
			if (p === '/api/households/shopping/lists') return json({ id: 'L1' }, 201);
			if (init?.method === 'DELETE') return new Response('', { status: 200 });
			return json({});
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		const id = await client.createShoppingList('Semana', [{ recipeId: 'r1', scale: 2 }]);
		expect(id).toBe('L1');
		expect(calls).toEqual([
			['POST', '/api/households/shopping/lists', { name: 'Semana' }],
			[
				'POST',
				'/api/households/shopping/lists/L1/recipe',
				[{ recipeId: 'r1', recipeIncrementQuantity: 2 }]
			]
		]);
		await client.deleteShoppingList('L1');
		expect(calls.at(-1)).toEqual(['DELETE', '/api/households/shopping/lists/L1', undefined]);
	});

	it('listAllRecipeSlugs returns every slug without filtering', async () => {
		const fetch = router(listRoutes);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect(await client.listAllRecipeSlugs()).toEqual(['a', 'b', 'c', 'd']);
		expect(String(fetch.mock.calls[0][0])).toBe('http://m/api/recipes?perPage=-1');
	});

	it('getRecipeRaw fetches one recipe by encoded slug and surfaces errors', async () => {
		const fetch = router({
			'GET /api/recipes/a': () => json(full('a')),
			'GET /api/recipes/gone': () => json({}, 404)
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect((await client.getRecipeRaw('a')).slug).toBe('a');
		await expect(client.getRecipeRaw('gone')).rejects.toMatchObject({ status: 404 });
	});

	it('lists the recipes without favourites when Mealie rejects their query', async () => {
		const fetch = router({
			...listRoutes,
			'GET /api/recipes': (url: URL) =>
				url.searchParams.has('queryFilter')
					? json({ detail: 'invalid attribute string' }, 400)
					: listRoutes['GET /api/recipes'](url)
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		const res = await client.listRecipes(RESOLVED);
		expect(res.recipes.map((r) => [r.slug, r.favorite])).toEqual([
			['a', false],
			['d', false]
		]);
		expect(res.favoritesFailed).toBe(true);
		expect(
			(
				await createMealieClient({
					baseUrl: 'http://m',
					token: 't',
					fetch: router(listRoutes)
				}).listRecipes(RESOLVED)
			).favoritesFailed
		).toBe(false);
	});

	it('favoriteRecipeIds returns the recipes favourited by anyone in the household', async () => {
		const fetch = router(listRoutes);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect([...(await client.favoriteRecipeIds())]).toEqual(['id-a']);
	});

	it('lists the tags and categories of Mealie', async () => {
		const fetch = router({
			'GET /api/organizers/tags': () =>
				json({ items: [{ id: 't1', name: 'Legumbre', slug: 'legumbre' }] }),
			'GET /api/organizers/categories': () =>
				json({ items: [{ id: 'c1', name: 'Plato principal', slug: 'plato-principal' }] })
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect(await client.listOrganizers()).toEqual({
			tags: [{ id: 't1', name: 'Legumbre', slug: 'legumbre' }],
			categories: [{ id: 'c1', name: 'Plato principal', slug: 'plato-principal' }]
		});
	});

	it('reads the tags again when asked for fresh ones', async () => {
		let n = 0;
		const fetch = router({
			'GET /api/organizers/tags': () => json({ items: [{ id: `t${++n}`, name: 'T', slug: 't' }] }),
			'GET /api/organizers/categories': () => json({ items: [] })
		});
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect((await client.listOrganizers()).tags[0].id).toBe('t1');
		expect((await client.listOrganizers()).tags[0].id).toBe('t1');
		expect((await client.listOrganizers({ fresh: true })).tags[0].id).toBe('t2');
	});

	it('reads the recipes again when the tags in use change', async () => {
		const fetch = router(listRoutes);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch });
		expect((await client.listRecipes(RESOLVED)).recipes).toHaveLength(2);
		const noMain = { ...RESOLVED, mainCategory: null };
		expect((await client.listRecipes(noMain)).recipes).toHaveLength(0);
		expect((await client.listRecipes(RESOLVED)).recipes).toHaveLength(2);
	});

	it('fetches only the recipes the store lacks or holds an older version of', async () => {
		const fetch = router(listRoutes);
		const store = memoryStore([
			{ updatedAt: 't1', recipe: full('a') },
			{ updatedAt: 't0', recipe: full('b') }
		]);
		const client = createMealieClient({ baseUrl: 'http://m', token: 't', fetch, store });
		const list = await client.listRecipes(RESOLVED);
		const fetched = fetch.mock.calls.map(([u]) => new URL(String(u)).pathname);
		expect(fetched).not.toContain('/api/recipes/a');
		expect(fetched).toContain('/api/recipes/b');
		expect(list.recipes.map((r) => r.slug)).toContain('a');
		expect(store.rows.get('id-b')?.updatedAt).toBe('t1');
	});

	it('forgets stored recipes Mealie no longer lists as main dishes', async () => {
		const store = memoryStore([{ updatedAt: 't1', recipe: full('gone') }]);
		const client = createMealieClient({
			baseUrl: 'http://m',
			token: 't',
			fetch: router(listRoutes),
			store
		});
		await client.listRecipes(RESOLVED);
		expect([...store.rows.keys()].sort()).toEqual(['id-a', 'id-b', 'id-d']);
	});
});
