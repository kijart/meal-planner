/**
 * Writes every Mealie recipe to a local read-only Markdown mirror (default: `<repo>/recipes/*.md`,
 * git-ignored) so an AI assistant can search the library. Run with `npm run recipes:export`
 * (loads ../.env when present) and optionally `-- --out <dir>`.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseEnv } from '../src/lib/server/env';
import {
	createMealieClient,
	MealieError,
	type MealieClient
} from '../src/lib/server/mealie/client';
import {
	parseBool,
	parseNonNegInt,
	recipeServingsOf,
	type MealieRecipeOut
} from '../src/lib/server/mealie/map';

type Scalar = string | number | boolean | null;

/** Front-matter line that marks a file as written by this exporter; cleanup deletes only these. */
const MARKER = 'source_app: "mealie-export"';

export function isExportedFile(content: string): boolean {
	const lines = content.split('\n');
	if (lines[0] !== '---') return false;
	const end = lines.indexOf('---', 1);
	return end > 0 && lines.slice(1, end).includes(MARKER);
}

function scalar(v: Scalar): string {
	return typeof v === 'string' ? JSON.stringify(v) : String(v);
}

function yamlValue(v: Scalar | string[]): string {
	return Array.isArray(v) ? `[${v.map(scalar).join(', ')}]` : scalar(v);
}

export function toMarkdown(raw: MealieRecipeOut, favorite = false): string {
	const extras = raw.extras ?? {};
	const notes = typeof extras.toddler_notes === 'string' ? extras.toddler_notes.trim() : '';
	const front: [string, Scalar | string[]][] = [
		['id', raw.id],
		['slug', raw.slug],
		['title', raw.name],
		['category', raw.recipeCategory?.[0]?.slug ?? null],
		['tags', (raw.tags ?? []).map((t) => t.slug)],
		['servings', recipeServingsOf(raw)],
		['fridge_days', parseNonNegInt(extras.fridge_days)],
		['freezable', parseBool(extras.freezable)],
		['freezer_months', parseNonNegInt(extras.freezer_months)],
		['toddler_notes', notes || null],
		['favorite', favorite],
		['source', raw.orgURL || null]
	];
	const lines = ['---', MARKER, ...front.map(([k, v]) => `${k}: ${yamlValue(v)}`), '---', ''];
	const description = raw.description?.trim();
	if (description) lines.push(description, '');
	lines.push('## Ingredientes', '');
	for (const i of raw.recipeIngredient ?? []) lines.push(`- ${i.display ?? ''}`);
	lines.push('', '## Preparación', '');
	(raw.recipeInstructions ?? []).forEach((s, n) => lines.push(`${n + 1}. ${s.text ?? ''}`));
	return lines.join('\n') + '\n';
}

export async function exportRecipes(
	client: Pick<MealieClient, 'listAllRecipeSlugs' | 'getRecipeRaw' | 'favoriteRecipeIds'>,
	outDir: string
): Promise<number> {
	const [slugs, favorites] = await Promise.all([
		client.listAllRecipeSlugs(),
		client.favoriteRecipeIds()
	]);
	await mkdir(outDir, { recursive: true });
	const files = new Set<string>();
	for (const slug of slugs) {
		const raw = await client.getRecipeRaw(slug);
		const file = `${path.basename(raw.slug)}.md`;
		await writeFile(path.join(outDir, file), toMarkdown(raw, favorites.has(raw.id)));
		files.add(file);
	}
	for (const entry of await readdir(outDir, { withFileTypes: true })) {
		const f = entry.name;
		if (!entry.isFile() || !f.endsWith('.md') || files.has(f)) continue;
		const file = path.join(outDir, f);
		if (isExportedFile(await readFile(file, 'utf8'))) await rm(file);
	}
	return files.size;
}

function outDirFromArgs(args: string[]): string {
	const i = args.findIndex((a) => a === '--out' || a.startsWith('--out='));
	if (i >= 0) {
		const value = args[i] === '--out' ? args[i + 1] : args[i].slice('--out='.length);
		if (!value) throw new Error('--out requires a directory');
		return path.resolve(value);
	}
	return path.resolve(import.meta.dirname, '..', '..', 'recipes');
}

async function main(): Promise<void> {
	try {
		const env = parseEnv(process.env);
		const outDir = outDirFromArgs(process.argv.slice(2));
		const client = createMealieClient({ baseUrl: env.MEALIE_URL, token: env.MEALIE_TOKEN });
		const count = await exportRecipes(client, outDir);
		console.log(`Exported ${count} recipes to ${outDir}`);
	} catch (e) {
		console.error(e instanceof MealieError || e instanceof Error ? e.message : String(e));
		process.exit(1);
	}
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await main();
