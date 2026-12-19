import type { Recipe, RecipeIssue } from '../../core/types';
import { isEligible, mapRecipe, type MealieRecipeOut, type MealieRecipeSummary } from './map';
import type { Organizer, Organizers, ResolvedTags } from '../../core/tag-map';

export class MealieError extends Error {
	status: number | null; // null = network failure
	constructor(message: string, status: number | null) {
		super(message);
		this.name = 'MealieError';
		this.status = status;
	}
}

export interface PlanEntryInput {
	date: string;
	entryType: 'lunch' | 'dinner' | 'side';
	recipeId?: string;
	title?: string;
	text?: string;
	recipeScale?: number;
}

export interface RecipeList {
	recipes: Recipe[];
	issues: RecipeIssue[];
	/** Mealie rejected the favourites query: the recipes are listed as not favourite. */
	favoritesFailed: boolean;
}

export interface MealieClient {
	ping(): Promise<{ groupSlug: string }>;
	/** `fresh` skips the cache, so Settings lists tags just created in Mealie. */
	listOrganizers(opts?: { fresh?: boolean }): Promise<Organizers>;
	/** Main dishes and their concepts follow the household's resolved tags. */
	listRecipes(resolved: ResolvedTags): Promise<RecipeList>;
	listAllRecipeSlugs(): Promise<string[]>;
	getRecipeRaw(slug: string): Promise<MealieRecipeOut>;
	favoriteRecipeIds(): Promise<Set<string>>;
	createPlanEntry(e: PlanEntryInput): Promise<string>;
	deletePlanEntry(id: string): Promise<void>;
	createShoppingList(name: string, items: { recipeId: string; scale: number }[]): Promise<string>;
	deleteShoppingList(id: string): Promise<void>;
}

export interface CachedRecipe {
	updatedAt: string;
	recipe: MealieRecipeOut;
}

/** Keeps full recipes between listings; Mealie's `updatedAt` tells which ones changed. */
export interface RecipeStore {
	load(): Map<string, CachedRecipe>;
	/** Saves the recipes fetched again and forgets every one not in `keepIds`. */
	update(saved: CachedRecipe[], keepIds: string[]): void;
}

export interface MealieClientOptions {
	baseUrl: string;
	token: string;
	fetch?: typeof fetch;
	cacheTtlMs?: number;
	/** A Mealie that does not answer within this time counts as not responding. */
	timeoutMs?: number;
	store?: RecipeStore;
}

const FETCH_CONCURRENCY = 5;

async function mapLimit<T, R>(
	items: T[],
	limit: number,
	fn: (item: T) => Promise<R>
): Promise<R[]> {
	const results = new Array<R>(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			results[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return results;
}

export function createMealieClient(opts: MealieClientOptions): MealieClient {
	const base = opts.baseUrl.replace(/\/+$/, '');
	const doFetch = opts.fetch ?? fetch;
	const ttl = opts.cacheTtlMs ?? 60000;
	const timeoutMs = opts.timeoutMs ?? 10000;
	let cache: { at: number; key: string; value: RecipeList } | undefined;
	let organizersCache: { at: number; value: Organizers } | undefined;

	async function request<T>(method: string, path: string, body?: unknown): Promise<T | undefined> {
		const headers: Record<string, string> = { Authorization: `Bearer ${opts.token}` };
		if (body !== undefined) headers['Content-Type'] = 'application/json';
		const failed = (e: unknown) =>
			new MealieError(`Mealie request failed: ${method} ${path}: ${String(e)}`, null);
		let res: Response;
		let text: string;
		try {
			res = await doFetch(`${base}${path}`, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(timeoutMs)
			});
			if (!res.ok) {
				throw new MealieError(`Mealie ${method} ${path} returned ${res.status}`, res.status);
			}
			text = await res.text();
		} catch (e) {
			throw e instanceof MealieError ? e : failed(e);
		}
		if (!text) return undefined;
		try {
			return JSON.parse(text) as T;
		} catch {
			throw new MealieError(`Mealie ${method} ${path} returned invalid JSON`, res.status);
		}
	}

	async function required<T>(method: string, path: string, body?: unknown): Promise<T> {
		const v = await request<T>(method, path, body);
		if (v === undefined)
			throw new MealieError(`Mealie ${method} ${path} returned an empty body`, null);
		return v;
	}

	// Mealie only lets a user read their own favourites; its recipe filter sees the whole household's.
	async function favoriteIds(): Promise<Set<string>> {
		const me = await required<{ householdId: string }>('GET', '/api/users/self');
		const filter = `favoritedBy.householdId = "${me.householdId}"`;
		const r = await required<{ items: { id: string }[] }>(
			'GET',
			`/api/recipes?perPage=-1&queryFilter=${encodeURIComponent(filter)}`
		);
		return new Set(r.items.map((i) => i.id));
	}

	// The favourites filter uses Mealie internals: a Mealie that rejects it must
	// not stop planning, so the recipes are listed without favourites.
	async function favoritesOrNull(): Promise<Set<string> | null> {
		try {
			return await favoriteIds();
		} catch (e) {
			if (e instanceof MealieError && e.status === 400) return null;
			throw e;
		}
	}

	async function fetchRecipes(resolved: ResolvedTags): Promise<RecipeList> {
		const list = await required<{ items: MealieRecipeSummary[] }>('GET', '/api/recipes?perPage=-1');
		const eligible = list.items.filter((r) => isEligible(r, resolved));
		const stored = opts.store?.load() ?? new Map<string, CachedRecipe>();
		const version = (s: MealieRecipeSummary) => s.updatedAt ?? s.dateUpdated ?? '';
		const fresh = (s: MealieRecipeSummary) => {
			const hit = stored.get(s.id);
			return hit && version(s) !== '' && hit.updatedAt === version(s) ? hit.recipe : null;
		};
		const missing = eligible.filter((s) => !fresh(s));
		const [favoritesFound, fetched] = await Promise.all([
			favoritesOrNull(),
			mapLimit(missing, FETCH_CONCURRENCY, (s) =>
				required<MealieRecipeOut>('GET', `/api/recipes/${encodeURIComponent(s.slug)}`)
			)
		]);
		const byId = new Map(fetched.map((r, i) => [missing[i].id, r]));
		opts.store?.update(
			fetched.map((recipe, i) => ({ updatedAt: version(missing[i]), recipe })),
			eligible.map((s) => s.id)
		);
		const fulls = eligible.map((s) => fresh(s) ?? byId.get(s.id)!);
		const recipes: Recipe[] = [];
		const issues: RecipeIssue[] = [];
		for (const raw of fulls) {
			const m = mapRecipe(raw, favoritesFound ?? new Set(), resolved);
			if (!m) continue;
			if ('recipe' in m) recipes.push(m.recipe);
			else issues.push(m.issue);
		}
		return { recipes, issues, favoritesFailed: favoritesFound === null };
	}

	return {
		async ping() {
			const u = await required<{ groupSlug: string }>('GET', '/api/users/self');
			return { groupSlug: u.groupSlug };
		},

		async listOrganizers(opts) {
			if (!opts?.fresh && organizersCache && Date.now() - organizersCache.at < ttl)
				return organizersCache.value;
			const list = (path: string) =>
				required<{ items: Organizer[] }>('GET', `${path}?perPage=-1`).then((r) =>
					r.items.map(({ id, name, slug }) => ({ id, name, slug }))
				);
			const [tags, categories] = await Promise.all([
				list('/api/organizers/tags'),
				list('/api/organizers/categories')
			]);
			organizersCache = { at: Date.now(), value: { tags, categories } };
			return organizersCache.value;
		},

		async listRecipes(resolved) {
			const key = JSON.stringify(resolved);
			if (cache && cache.key === key && Date.now() - cache.at < ttl) return cache.value;
			const value = await fetchRecipes(resolved);
			cache = { at: Date.now(), key, value };
			return value;
		},

		async listAllRecipeSlugs() {
			const list = await required<{ items: { slug: string }[] }>('GET', '/api/recipes?perPage=-1');
			return list.items.map((i) => i.slug);
		},

		getRecipeRaw(slug) {
			return required<MealieRecipeOut>('GET', `/api/recipes/${encodeURIComponent(slug)}`);
		},

		favoriteRecipeIds: favoriteIds,

		async createPlanEntry(e) {
			const created = await required<{ id: number | string }>('POST', '/api/households/mealplans', {
				date: e.date,
				entryType: e.entryType,
				title: e.title ?? '',
				text: e.text ?? '',
				recipeId: e.recipeId ?? null,
				recipeScale: e.recipeScale ?? 1
			});
			return String(created.id);
		},

		async deletePlanEntry(id) {
			await request('DELETE', `/api/households/mealplans/${encodeURIComponent(id)}`);
		},

		async createShoppingList(name, items) {
			const list = await required<{ id: string }>('POST', '/api/households/shopping/lists', {
				name
			});
			if (items.length > 0) {
				await request(
					'POST',
					`/api/households/shopping/lists/${encodeURIComponent(list.id)}/recipe`,
					items.map((i) => ({ recipeId: i.recipeId, recipeIncrementQuantity: i.scale }))
				);
			}
			return list.id;
		},

		async deleteShoppingList(id) {
			await request('DELETE', `/api/households/shopping/lists/${encodeURIComponent(id)}`);
		}
	};
}
