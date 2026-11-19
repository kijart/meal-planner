import type { Recipe, RecipeIssue } from '../../core/types';
import { isEligible, mapRecipe, type MealieRecipeOut, type MealieRecipeSummary } from './map';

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

export interface MealieClient {
	ping(): Promise<{ groupSlug: string }>;
	listRecipes(): Promise<{ recipes: Recipe[]; issues: RecipeIssue[] }>;
	listAllRecipeSlugs(): Promise<string[]>;
	getRecipeRaw(slug: string): Promise<MealieRecipeOut>;
	favoriteRecipeIds(): Promise<Set<string>>;
	createPlanEntry(e: PlanEntryInput): Promise<string>;
	deletePlanEntry(id: string): Promise<void>;
	createShoppingList(name: string, items: { recipeId: string; scale: number }[]): Promise<string>;
	deleteShoppingList(id: string): Promise<void>;
}

export interface MealieClientOptions {
	baseUrl: string;
	token: string;
	fetch?: typeof fetch;
	cacheTtlMs?: number;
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
	let cache: { at: number; value: { recipes: Recipe[]; issues: RecipeIssue[] } } | undefined;

	async function request<T>(method: string, path: string, body?: unknown): Promise<T | undefined> {
		const headers: Record<string, string> = { Authorization: `Bearer ${opts.token}` };
		if (body !== undefined) headers['Content-Type'] = 'application/json';
		let res: Response;
		try {
			res = await doFetch(`${base}${path}`, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body)
			});
		} catch (e) {
			throw new MealieError(`Mealie request failed: ${method} ${path}: ${String(e)}`, null);
		}
		if (!res.ok) {
			throw new MealieError(`Mealie ${method} ${path} returned ${res.status}`, res.status);
		}
		const text = await res.text();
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

	async function fetchRecipes() {
		const list = await required<{ items: MealieRecipeSummary[] }>('GET', '/api/recipes?perPage=-1');
		const eligible = list.items.filter(isEligible);
		const [favorites, fulls] = await Promise.all([
			favoriteIds(),
			mapLimit(eligible, FETCH_CONCURRENCY, (s) =>
				required<MealieRecipeOut>('GET', `/api/recipes/${encodeURIComponent(s.slug)}`)
			)
		]);
		const recipes: Recipe[] = [];
		const issues: RecipeIssue[] = [];
		for (const raw of fulls) {
			const m = mapRecipe(raw, favorites);
			if (!m) continue;
			if ('recipe' in m) recipes.push(m.recipe);
			else issues.push(m.issue);
		}
		return { recipes, issues };
	}

	return {
		async ping() {
			const u = await required<{ groupSlug: string }>('GET', '/api/users/self');
			return { groupSlug: u.groupSlug };
		},

		async listRecipes() {
			if (cache && Date.now() - cache.at < ttl) return cache.value;
			const value = await fetchRecipes();
			cache = { at: Date.now(), value };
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
