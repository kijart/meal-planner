/**
 * Regenerates the README and landing page screenshots, in English (docs/images/) and Spanish
 * (docs/images/es/), from a batch-cooking household against the mock Mealie.
 * Run with `npm run screenshots`; it builds the app first.
 */
import { spawn, execSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { addDays, addMonths, todayIn } from '../src/lib/core/dates';
import { defaultConfig, type Language } from '../src/lib/core/types';
import { messagesFor } from '../src/lib/i18n';
import { openDb } from '../src/lib/server/db/db';
import { saveConfig } from '../src/lib/server/db/config-repo';
import { loadRecipes } from './fixtures/load';

const MOCK_PORT = 9927;
const APP_PORT = 4175;
const APP = `http://localhost:${APP_PORT}`;
const DESKTOP = { width: 1280, height: 940 };
const PHONE = { width: 390, height: 844 };
const ACCENT = '#1f6b45';
const PAGES = ['week', 'sessions', 'freezer', 'settings', 'help'] as const;
const FROZEN = [
	'lentejas-estofadas',
	'albondigas-en-salsa',
	'estofado-de-ternera',
	'garbanzos-con-calabaza'
];
const HEADLINE: Record<Language, string> = {
	en: 'Less time deciding what to eat.',
	es: 'Menos tiempo pensando qué comer.'
};

type Theme = 'light' | 'dark';

const children = new Set<ChildProcess>();

function start(command: string, args: string[], env: Record<string, string>): ChildProcess {
	const child = spawn(command, args, {
		env: { ...process.env, ...env },
		detached: true,
		stdio: 'ignore'
	});
	children.add(child);
	return child;
}

function stop(child: ChildProcess): void {
	children.delete(child);
	try {
		if (child.pid) process.kill(-child.pid, 'SIGTERM');
	} catch {
		// Already gone.
	}
}

// The servers run in their own process group, so Ctrl+C would not reach them.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.on(signal, () => {
		children.forEach(stop);
		process.exit(130);
	});
}

async function assertFree(port: number): Promise<void> {
	const busy = await fetch(`http://localhost:${port}/`).then(
		() => true,
		() => false
	);
	if (busy) throw new Error(`Port ${port} is in use: stop the server left on it and run again`);
}

async function waitFor(url: string): Promise<void> {
	for (let i = 0; i < 120; i++) {
		if (
			await fetch(url).then(
				(r) => r.ok,
				() => false
			)
		)
			return;
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error(`${url} did not come up`);
}

function seed(dir: string, lang: Language): void {
	const db = openDb(join(dir, 'planner.db'));
	saveConfig(db, { ...defaultConfig(lang), cookingMode: 'batch' });
	const today = todayIn('Europe/Madrid');
	const es = loadRecipes('es');
	const local = loadRecipes(lang);
	FROZEN.forEach((slug, i) => {
		const recipe = local[es.findIndex((r) => r.slug === slug)];
		db.prepare(
			`INSERT INTO freezer_items (recipe_id, recipe_name, portions, frozen_on, best_before)
			 VALUES (?, ?, ?, ?, ?)`
		).run(
			recipe.id,
			recipe.name,
			2 + (i % 3),
			addDays(today, -7 * (i + 1)),
			addMonths(today, i + 1)
		);
	});
	db.close();
}

async function capture(
	browser: Browser,
	path: string,
	theme: Theme,
	viewport: { width: number; height: number },
	scale: number
): Promise<Buffer> {
	const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
	await context.addCookies([{ name: 'theme', value: theme, url: APP }]);
	const page = await context.newPage();
	await page.goto(`${APP}/${path}`, { waitUntil: 'networkidle' });
	const png = await page.screenshot();
	await context.close();
	return png;
}

/** Draws `light` over `dark` clipped to the left of a diagonal, and returns PNG and WebP. */
async function encode(
	page: Page,
	images: { light: Buffer; dark?: Buffer },
	size: { width: number; height: number }
): Promise<{ png: Buffer; webp: Buffer }> {
	const urls = await page.evaluate(
		async ({ light, dark, width, height, accent }) => {
			const load = (b64: string) =>
				new Promise<HTMLImageElement>((resolve, reject) => {
					const img = new Image();
					img.onload = () => resolve(img);
					img.onerror = () => reject(new Error('A capture could not be decoded'));
					img.src = `data:image/png;base64,${b64}`;
				});
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d')!;
			if (dark) {
				ctx.drawImage(await load(dark), 0, 0);
				ctx.save();
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.lineTo(width * 0.6, 0);
				ctx.lineTo(width * 0.4, height);
				ctx.lineTo(0, height);
				ctx.closePath();
				ctx.clip();
				ctx.drawImage(await load(light), 0, 0);
				ctx.restore();
				ctx.strokeStyle = accent;
				ctx.lineWidth = 3;
				ctx.beginPath();
				ctx.moveTo(width * 0.6, 0);
				ctx.lineTo(width * 0.4, height);
				ctx.stroke();
			} else {
				ctx.drawImage(await load(light), 0, 0);
			}
			return [canvas.toDataURL('image/png'), canvas.toDataURL('image/webp', 0.85)];
		},
		{
			light: images.light.toString('base64'),
			dark: images.dark?.toString('base64'),
			...size,
			accent: ACCENT
		}
	);
	const [png, webp] = urls.map((u) => Buffer.from(u.split(',')[1], 'base64'));
	return { png, webp };
}

async function socialImage(browser: Browser, lang: Language, phone: Buffer): Promise<Buffer> {
	const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
	const logo = readFileSync('static/logo.svg').toString('base64');
	await page.setContent(`
		<body style="margin:0;width:1200px;height:630px;background:#dff3e6;font-family:system-ui,-apple-system,sans-serif;
			display:flex;align-items:center;gap:56px;padding:0 80px;box-sizing:border-box;overflow:hidden;color:#1f2421">
			<div style="flex:1">
				<div style="display:flex;align-items:center;gap:14px;color:${ACCENT};font-weight:700;font-size:34px">
					<img src="data:image/svg+xml;base64,${logo}" width="56" height="56">Meal Planner</div>
				<h1 style="font-size:68px;line-height:1.05;letter-spacing:-.02em;margin:36px 0 0">${HEADLINE[lang]}</h1>
			</div>
			<img src="data:image/png;base64,${phone.toString('base64')}" style="width:300px;margin-top:260px;
				border:8px solid #1f2421;border-radius:36px;box-shadow:0 24px 60px rgba(0,0,0,.25)">
		</body>`);
	const png = await page.screenshot();
	await page.close();
	return png;
}

async function generateWeek(browser: Browser, lang: Language): Promise<void> {
	const t = messagesFor(lang).week;
	const page = await browser.newPage();
	await page.goto(`${APP}/week`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: t.generate }).click();
	await page.getByRole('button', { name: t.confirm }).waitFor();
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: t.confirm }).click();
	await page.getByText(t.confirmed, { exact: true }).first().waitFor();
	await page.close();
}

async function shoot(browser: Browser, lang: Language): Promise<void> {
	const out = lang === 'en' ? 'docs/images' : 'docs/images/es';
	mkdirSync(out, { recursive: true });
	await assertFree(MOCK_PORT);
	await assertFree(APP_PORT);
	const dir = mkdtempSync(join(tmpdir(), 'planner-shots-'));
	seed(dir, lang);
	const mock = start('npx', ['tsx', 'scripts/mock-mealie.ts'], {
		MOCK_PORT: String(MOCK_PORT),
		MOCK_LANG: lang
	});
	const app = start('npx', ['vite', 'preview', '--port', String(APP_PORT), '--strictPort'], {
		DATA_DIR: dir,
		MEALIE_URL: `http://localhost:${MOCK_PORT}`,
		MEALIE_TOKEN: 'screenshots',
		MEALIE_CACHE_TTL_MS: '0'
	});
	try {
		await waitFor(`http://localhost:${MOCK_PORT}/__calls`);
		await waitFor(`${APP}/health`);
		await generateWeek(browser, lang);
		const canvas = await browser.newPage();
		// tsx keeps function names with a __name helper the browser does not have.
		await canvas.evaluate('window.__name = (f) => f');
		const write = (name: string, files: { png: Buffer; webp: Buffer }) => {
			writeFileSync(join(out, `${name}.png`), files.png);
			writeFileSync(join(out, `${name}.webp`), files.webp);
		};
		for (const path of PAGES) {
			const light = await capture(browser, path, 'light', DESKTOP, 1);
			const dark = await capture(browser, path, 'dark', DESKTOP, 1);
			write(`screen-${path}`, await encode(canvas, { light, dark }, DESKTOP));
		}
		const phoneSize = { width: PHONE.width * 2, height: PHONE.height * 2 };
		for (const theme of ['light', 'dark'] as const) {
			const shot = await capture(browser, 'week', theme, PHONE, 2);
			const files = await encode(canvas, { light: shot }, phoneSize);
			write(`week-phone-${theme}`, files);
			if (theme === 'light')
				writeFileSync(join(out, 'og.png'), await socialImage(browser, lang, shot));
		}
		await canvas.close();
	} finally {
		stop(app);
		stop(mock);
		rmSync(dir, { recursive: true, force: true });
	}
}

execSync('npm run build', { stdio: 'inherit' });
const browser = await chromium.launch();
try {
	for (const lang of ['en', 'es'] as const) {
		await shoot(browser, lang);
		console.log(`Screenshots in ${lang} written`);
	}
} finally {
	await browser.close();
}
