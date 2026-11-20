import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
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

function frontMatter(content: string): string[] | null {
	const lines = content.split('\n');
	if (lines[0] !== '---') return null;
	const end = lines.indexOf('---', 1);
	return end > 0 ? lines.slice(1, end) : null;
}

export function isExportedFile(content: string): boolean {
	return frontMatter(content)?.includes(MARKER) ?? false;
}

/** The photo version an exported file recorded, or null. */
function imageVersionOf(content: string): string | null {
	const line = frontMatter(content)?.find((l) => l.startsWith('image_version: '));
	return line ? (JSON.parse(line.slice('image_version: '.length)) as string) : null;
}

const photoName = (slug: string) => `${path.basename(slug)}.webp`;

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
		['source', raw.orgURL || null],
		// The recipe loader stores remarks about the variant or adaptation as the «Origen» note.
		['source_note', raw.notes?.find((n) => n.title === 'Origen')?.text?.trim() || null],
		...(raw.image
			? ([
					['image', photoName(raw.slug)],
					['image_version', raw.image]
				] as [string, Scalar][])
			: [])
	];
	const lines = ['---', MARKER, ...front.map(([k, v]) => `${k}: ${yamlValue(v)}`), '---', ''];
	if (raw.image) lines.push(`![${raw.name}](${photoName(raw.slug)})`, '');
	const description = raw.description?.trim();
	if (description) lines.push(description, '');
	lines.push('## Ingredientes', '');
	for (const i of raw.recipeIngredient ?? []) lines.push(`- ${i.display ?? ''}`);
	lines.push('', '## Preparación', '');
	(raw.recipeInstructions ?? []).forEach((s, n) => lines.push(`${n + 1}. ${s.text ?? ''}`));
	return lines.join('\n') + '\n';
}

/** Downloads a recipe's photo from Mealie. */
export type PhotoDownload = (recipeId: string) => Promise<Uint8Array>;

async function readIfExists(file: string): Promise<string | null> {
	try {
		return await readFile(file, 'utf8');
	} catch {
		return null;
	}
}

const exists = async (file: string) => (await stat(file).catch(() => null)) !== null;

export async function exportRecipes(
	client: Pick<MealieClient, 'listAllRecipeSlugs' | 'getRecipeRaw' | 'favoriteRecipeIds'>,
	outDir: string,
	download: PhotoDownload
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
		const photo = path.join(outDir, photoName(raw.slug));
		const previous = await readIfExists(path.join(outDir, file));
		const before = previous && isExportedFile(previous) ? imageVersionOf(previous) : null;
		if (!raw.image) {
			if (before) await rm(photo, { force: true });
		} else if (raw.image !== before || !(await exists(photo))) {
			await writeFile(photo, await download(raw.id));
		}
		await writeFile(path.join(outDir, file), toMarkdown(raw, favorites.has(raw.id)));
		files.add(file);
	}
	for (const entry of await readdir(outDir, { withFileTypes: true })) {
		const f = entry.name;
		if (!entry.isFile() || !f.endsWith('.md') || files.has(f)) continue;
		const file = path.join(outDir, f);
		const content = await readFile(file, 'utf8');
		if (!isExportedFile(content)) continue;
		await rm(file);
		if (imageVersionOf(content))
			await rm(path.join(outDir, photoName(f.slice(0, -3))), { force: true });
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
		const base = env.MEALIE_URL.replace(/\/+$/, '');
		const download: PhotoDownload = async (id) => {
			const res = await fetch(
				`${base}/api/media/recipes/${encodeURIComponent(id)}/images/original.webp`
			);
			if (!res.ok) throw new Error(`Photo of recipe ${id}: Mealie returned ${res.status}`);
			return new Uint8Array(await res.arrayBuffer());
		};
		const count = await exportRecipes(client, outDir, download);
		console.log(`Exported ${count} recipes to ${outDir}`);
	} catch (e) {
		console.error(e instanceof MealieError || e instanceof Error ? e.message : String(e));
		process.exit(1);
	}
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await main();
