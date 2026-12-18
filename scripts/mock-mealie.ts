/**
 * Minimal Mealie API stand-in for e2e tests. Run with `tsx scripts/mock-mealie.ts`.
 * MOCK_LANG=en serves the English recipe fixtures (Spanish by default).
 *
 * Serves the recipe fixtures and records every POST/DELETE under /api. Test control endpoints:
 * - POST /__mode {"mode":"ok"|"unauthorized"|"down"|"reject"|"no-favorites"}: in "unauthorized" every
 *   /api call returns 401; in "down" 503 (a proxy in front of a stopped Mealie); in "reject" creating a meal plan entry returns 422 (as for a deleted recipe);
 *   in "no-favorites" the favourites filter returns 400 (as a Mealie that no longer accepts it)
 * - POST /__reset: back to the initial mode, clears recorded calls and generated ids
 * - GET /__calls: the recorded calls, oldest first
 * - POST /__hide {"slugs":[...]}: tags and categories with those slugs disappear until /__reset
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
	favoriteSlugs,
	fixtureLang,
	loadRecipes,
	unusedTags,
	type FixtureRecipe
} from './fixtures/load';

type Mode = 'ok' | 'unauthorized' | 'down' | 'reject' | 'no-favorites';
interface RecordedCall {
	method: string;
	path: string;
	body: unknown;
}

const PORT = Number(process.env.MOCK_PORT ?? 9926);
const GROUP_SLUG = 'casa';
const HOUSEHOLD_ID = 'household-1';
const MODES: Mode[] = ['ok', 'unauthorized', 'down', 'reject', 'no-favorites'];

const LANG = fixtureLang(process.env.MOCK_LANG);
const recipes = loadRecipes(LANG);
const UNUSED_TAGS = unusedTags(LANG);
const FAVORITE_SLUGS = favoriteSlugs(LANG);

let hidden = new Set<string>();
const initialMode = parseMode(process.env.MOCK_MODE ?? 'ok');
if (!initialMode) throw new Error(`MOCK_MODE must be one of: ${MODES.join(', ')}`);
let mode: Mode = initialMode;
let calls: RecordedCall[] = [];
let nextPlanId = 1;

function parseMode(v: unknown): Mode | null {
	return MODES.includes(v as Mode) ? (v as Mode) : null;
}

function send(res: ServerResponse, status: number, body?: unknown): void {
	if (body === undefined) {
		res.writeHead(status).end();
		return;
	}
	res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
	let raw = '';
	for await (const chunk of req) raw += chunk;
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

function summary(r: FixtureRecipe) {
	return {
		id: r.id,
		slug: r.slug,
		name: r.name,
		recipeCategory: r.recipeCategory,
		tags: r.tags,
		updatedAt: r.updatedAt
	};
}

function handleApi(
	method: string,
	path: string,
	query: URLSearchParams,
	res: ServerResponse
): void {
	if (method === 'GET') {
		if (path === '/api/users/self') {
			return send(res, 200, {
				id: 'user-1',
				username: 'familia',
				groupSlug: GROUP_SLUG,
				householdId: HOUSEHOLD_ID
			});
		}
		const organizers = /^\/api\/organizers\/(tags|categories)$/.exec(path)?.[1];
		if (organizers) {
			const all = [
				...recipes.flatMap((r) => (organizers === 'tags' ? r.tags : r.recipeCategory)),
				...(organizers === 'tags' ? UNUSED_TAGS : [])
			];
			const items = [...new Map(all.map((o) => [o.id, o])).values()]
				.filter((o) => !hidden.has(o.slug))
				.map(({ id, name, slug }) => ({ id, name, slug }));
			return send(res, 200, { page: 1, per_page: -1, total: items.length, total_pages: 1, items });
		}
		if (path === '/api/recipes' && query.has('queryFilter')) {
			if (
				mode === 'no-favorites' ||
				query.get('queryFilter') !== `favoritedBy.householdId = "${HOUSEHOLD_ID}"`
			)
				return send(res, 400, { detail: 'invalid query filter' });
			const items = recipes.filter((r) => FAVORITE_SLUGS.includes(r.slug)).map(summary);
			return send(res, 200, { page: 1, per_page: -1, total: items.length, total_pages: 1, items });
		}
		if (path === '/api/recipes') {
			return send(res, 200, {
				page: 1,
				per_page: -1,
				total: recipes.length,
				total_pages: 1,
				items: recipes.map(summary)
			});
		}
		const slug = /^\/api\/recipes\/([^/]+)$/.exec(path)?.[1];
		const recipe = slug && recipes.find((r) => r.slug === decodeURIComponent(slug));
		if (recipe) return send(res, 200, recipe);
		return send(res, 404, { detail: 'Not found' });
	}
	if (method === 'POST') {
		if (path === '/api/households/mealplans') {
			if (mode === 'reject') return send(res, 422, { detail: 'Unprocessable Entity' });
			return send(res, 201, { id: nextPlanId++ });
		}
		if (path === '/api/households/shopping/lists') return send(res, 201, { id: randomUUID() });
		if (/^\/api\/households\/shopping\/lists\/[^/]+\/recipe$/.test(path)) return send(res, 200, {});
	}
	if (method === 'DELETE') {
		if (/^\/api\/households\/(mealplans|shopping\/lists)\/[^/]+$/.test(path)) {
			return send(res, 200, {});
		}
	}
	send(res, 404, { detail: 'Not found' });
}

const server = createServer(async (req, res) => {
	const method = req.method ?? 'GET';
	const url = new URL(req.url ?? '/', 'http://mock');
	const path = url.pathname;
	const body = await readBody(req);

	if (path === '/__mode' && method === 'POST') {
		const next = parseMode((body as { mode?: unknown } | null)?.mode);
		if (!next) return send(res, 400, { detail: `mode must be one of: ${MODES.join(', ')}` });
		mode = next;
		return send(res, 200, { mode });
	}
	if (path === '/__hide' && method === 'POST') {
		hidden = new Set((body as { slugs?: string[] } | null)?.slugs ?? []);
		return send(res, 200, { hidden: [...hidden] });
	}
	if (path === '/__reset' && method === 'POST') {
		mode = initialMode;
		calls = [];
		hidden = new Set();
		nextPlanId = 1;
		return send(res, 200, { mode });
	}
	if (path === '/__calls' && method === 'GET') return send(res, 200, calls);

	if (!path.startsWith('/api/')) return send(res, 404, { detail: 'Not found' });
	if (mode === 'unauthorized') return send(res, 401, { detail: 'Unauthorized' });
	if (mode === 'down') return send(res, 503, { detail: 'Service Unavailable' });
	if (method !== 'GET') calls.push({ method, path, body });
	handleApi(method, path, url.searchParams, res);
});

server.listen(PORT, () => {
	console.log(`mock-mealie listening on http://localhost:${PORT} (mode: ${mode}, lang: ${LANG})`);
});
