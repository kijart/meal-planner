import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { addDays, currentWeekStart, todayIn } from '../../src/lib/core/dates';
import { labelsFor } from '../../src/lib/ui/labels';
import { SPANISH, storeConfig } from './config-db';

const { weekHeading } = labelsFor('es');

const MOCK = 'http://localhost:9926';
const MONDAY_DINNER = '1-dinner';

const CURRENT_WEEK = currentWeekStart(todayIn('Europe/Madrid'), 0);

interface Call {
	method: string;
	path: string;
	body: { entryType?: string; date?: string } | null;
}

async function mockCalls(request: APIRequestContext): Promise<Call[]> {
	return (await request.get(`${MOCK}/__calls`)).json();
}

const slotEntries = (calls: Call[]) =>
	calls.filter(
		(c) =>
			c.method === 'POST' &&
			c.path === '/api/households/mealplans' &&
			(c.body?.entryType === 'lunch' || c.body?.entryType === 'dinner')
	);

const LENTEJAS = 'bcc6d2de-2d68-4bb7-a365-88636ad74bf4';
const ALL_LEGUMBRES = [
	LENTEJAS,
	'274b30a9-0028-4778-aa68-2b8c27592e88',
	'e2613d8d-3ac2-4762-a560-bae4f2351ebf',
	'9d6311ac-cc25-4694-ab35-f2a27fa5fb66',
	'ac510878-411a-44c4-a382-a2ca08977981',
	'7f37a365-838c-4754-a1ad-408c877429b0'
];

async function seedPlan(
	request: APIRequestContext,
	weekStart: string,
	{ missing = '', recipeIds = [LENTEJAS], confirmed = false } = {}
) {
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/week');
	const keys = ['0-lunch', '0-dinner', '1-dinner', '2-dinner', '3-dinner', '4-dinner', '5-dinner'];
	const slots: unknown[] = keys.flatMap((k, i) => {
		if (k === missing) return [];
		const [day, meal] = k.split('-');
		return [
			{
				slot: { day: Number(day), meal },
				kind: 'recipe',
				recipeId: recipeIds[i % recipeIds.length],
				quotaTag: 'legumes',
				pinned: false,
				freezerItemId: null
			}
		];
	});
	const meals = keys.map((k) => {
		const [day, meal] = k.split('-');
		return { day: Number(day), meal };
	});
	const plan = {
		weekStart,
		slots,
		unmet: [{ tag: 'eggs', missing: 1 }],
		meals,
		secondSessionDay: 3,
		mode: 'batch'
	};
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	db.prepare('DELETE FROM weeks WHERE week_start = ?').run(weekStart);
	db.prepare(
		`INSERT INTO weeks (week_start, plan_json, cook_double_json, mealie_json, confirmed_at)
		 VALUES (?, ?, '[]', NULL, ?)`
	).run(weekStart, JSON.stringify(plan), confirmed ? '2026-01-01T00:00:00.000Z' : null);
	db.close();
}

const card = (page: Page, key: string) => page.locator(`[data-slot="${key}"]`);
const recipeName = (page: Page, key: string) => card(page, key).locator('.name');

async function submit(page: Page, button: Locator) {
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await button.click();
	await reloaded;
}

async function open(page: Page) {
	// networkidle: the page is hydrated, so forms submit through use:enhance.
	await page.goto('/week', { waitUntil: 'networkidle' });
}

async function freshWeek(page: Page) {
	await open(page);
	const pinned = page.getByRole('button', { name: /^Fijado/ });
	for (let n = await pinned.count(); n > 0; n--) {
		await submit(page, pinned.first());
		// The response arrives before the page re-renders: wait for the button to go.
		await expect(pinned).toHaveCount(n - 1);
	}
	await submit(page, page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }));
	await expect(page.locator('[data-slot]')).toHaveCount(8);
}

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
});

test('shows the week heading and generates the 8 planned meals, none "Libre"', async ({ page }) => {
	await freshWeek(page);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		/^Semana del \d+ (de \S+ )?al \d+ de \S+$/
	);
	await expect(page.locator('[aria-labelledby^="day-"] h2')).toHaveCount(7);
	await expect(page.locator('[data-slot]')).toHaveCount(8);
	await expect(page.locator('.pill')).toHaveText('Borrador');
	await expect(page.getByText('Libre', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Generar de nuevo' })).toBeVisible();
});

test('"Cambiar" on Monday dinner changes only that recipe', async ({ page }) => {
	await freshWeek(page);
	const before = await page.locator('[data-slot] .name').allTextContents();
	const monday = await recipeName(page, MONDAY_DINNER).textContent();

	await submit(page, card(page, MONDAY_DINNER).getByRole('button', { name: /^Cambiar/ }));
	await expect(recipeName(page, MONDAY_DINNER)).not.toHaveText(monday!);

	const after = await page.locator('[data-slot] .name').allTextContents();
	const changed = after.flatMap((name, i) => (name === before[i] ? [] : [i]));
	expect(changed).toEqual([2]);
});

test('a pinned recipe survives "Generar de nuevo"', async ({ page }) => {
	await freshWeek(page);
	const name = await recipeName(page, MONDAY_DINNER).textContent();
	const pin = card(page, MONDAY_DINNER).getByRole('button', { name: /^Fijar/ });
	await submit(page, pin);
	const pinned = card(page, MONDAY_DINNER).getByRole('button', { name: /^Fijado/ });
	await expect(pinned).toHaveAttribute('aria-pressed', 'true');
	await expect(card(page, MONDAY_DINNER).getByRole('button', { name: /^Cambiar/ })).toBeDisabled();

	for (let i = 0; i < 3; i++) {
		await submit(page, page.getByRole('button', { name: 'Generar de nuevo' }));
		await expect(recipeName(page, MONDAY_DINNER)).toHaveText(name!);
		await expect(pinned).toHaveAttribute('aria-pressed', 'true');
	}
	await submit(page, pinned);
	await expect(
		card(page, MONDAY_DINNER).getByRole('button', { name: /^Fijar/, pressed: false })
	).toBeVisible();
});

test('confirming pushes the week to Mealie and announces it', async ({ page, request }) => {
	await freshWeek(page);
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	await expect(page.locator('.pill')).toHaveText('Confirmada');
	const entries = (await mockCalls(request)).filter(
		(c) => c.method === 'POST' && c.path === '/api/households/mealplans'
	);
	expect(entries.length).toBeGreaterThanOrEqual(8);
	expect(slotEntries(await mockCalls(request))).toHaveLength(8);
});

test('double-clicking confirm pushes one set of entries', async ({ page, request }) => {
	await freshWeek(page);
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await page.getByRole('button', { name: 'Confirmar semana' }).dblclick();
	await reloaded;
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	await page.waitForLoadState('networkidle');
	expect(slotEntries(await mockCalls(request))).toHaveLength(8);
});

test('an unauthorized Mealie shows the error banner, not a 500', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/week');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText(
		'Mealie no acepta el token. Revisa MEALIE_TOKEN en el archivo .env.'
	);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});

test('a stopped Mealie behind a proxy says Mealie is not responding', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'down' } });
	const res = await page.goto('/week');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText(
		'Mealie no responde. Comprueba que está arrancado y que MEALIE_URL en el archivo .env es correcta.'
	);
});

test('a Mealie 4xx on confirm shows the "rechazó" copy, not the .env one', async ({
	page,
	request
}) => {
	await freshWeek(page);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'reject' } });
	// A failed action returns the error without reloading the page data.
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Mealie rechazó la operación. Puede que una receta se haya borrado o cambiado en Mealie: revisa la semana.'
	);
	await expect(page.locator('.pill')).toHaveText('Borrador');
});

test('"Cambiar" with no alternative says so politely', async ({ page, request }) => {
	const week = addDays(CURRENT_WEEK, 63);
	// The week before used every legumbre recipe, so the variety rule leaves none for Monday.
	await seedPlan(request, addDays(week, -7), { recipeIds: ALL_LEGUMBRES, confirmed: true });
	await seedPlan(request, week);
	await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
	const name = await recipeName(page, MONDAY_DINNER).textContent();
	await submit(page, card(page, MONDAY_DINNER).getByRole('button', { name: /^Cambiar/ }));
	await expect(page.getByRole('status')).toHaveText(
		'No hay otra receta que encaje para esta comida.'
	);
	await expect(recipeName(page, MONDAY_DINNER)).toHaveText(name!);
	await expect(card(page, MONDAY_DINNER)).toContainText('No hay otra receta que encaje');
	await expect(card(page, '2-dinner')).not.toContainText('No hay otra receta');
});

test('incomplete recipes show plain problems and a Mealie link in a new tab', async ({ page }) => {
	await open(page);
	const card = page.locator('details.warning');
	await expect(card).not.toHaveAttribute('open', '');
	const summary = card.locator('summary');
	await expect(summary).toContainText('⚠ 1 receta no se puede usar');
	await expect(summary).toContainText('Ver cuál');
	expect(await summary.evaluate((el) => getComputedStyle(el).cursor)).toBe('pointer');
	await summary.click();
	await expect(card).toContainText('Les falta información en Mealie.');
	await expect(summary).toContainText('Ocultar');
	const recipe = card.locator('li', { hasText: 'Garbanzos con calabaza' });
	await expect(recipe.locator('.chip')).toContainText(['Días en nevera']);
	const link = recipe.getByRole('link', { name: /en Mealie/ });
	await expect(link).toHaveAttribute('target', '_blank');
	await expect(link).toHaveAttribute('rel', /noopener/);
	await expect(link).toHaveAttribute('href', /\/g\/casa\/r\/garbanzos-con-calabaza$/);
	await expect(link).toHaveAccessibleName(
		'Abrir Garbanzos con calabaza en Mealie (se abre en una pestaña nueva)'
	);
});

test('has no axe violations after generating', async ({ page }) => {
	await freshWeek(page);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});

test('keyboard only: Tab reaches "Cambiar" and Enter swaps the recipe', async ({ page }) => {
	await freshWeek(page);
	await page.locator('body').focus();
	let found = false;
	for (let i = 0; i < 40 && !found; i++) {
		await page.keyboard.press('Tab');
		found = await page.evaluate(() =>
			(document.activeElement?.textContent ?? '').trim().startsWith('Cambiar')
		);
	}
	expect(found).toBe(true);
	const key = await page.evaluate(
		() => document.activeElement?.closest('[data-slot]')?.getAttribute('data-slot') ?? ''
	);
	const name = await recipeName(page, key).textContent();
	await page.keyboard.press('Enter');
	await expect(recipeName(page, key)).not.toHaveText(name!);
});

test('previous and next week links change the heading', async ({ page }) => {
	await open(page);
	const h1 = page.getByRole('heading', { level: 1 });
	await expect(h1).toHaveText(weekHeading(CURRENT_WEEK));
	await page.getByRole('link', { name: 'Semana siguiente' }).click();
	await expect(h1).toHaveText(weekHeading(addDays(CURRENT_WEEK, 7)));
	await expect(page).toHaveURL(new RegExp(`week=${addDays(CURRENT_WEEK, 7)}$`));
	await page.getByRole('link', { name: 'Semana anterior' }).click();
	await page.getByRole('link', { name: 'Semana anterior' }).click();
	await expect(h1).toHaveText(weekHeading(addDays(CURRENT_WEEK, -7)));
});

test('the "Semana generada" status does not follow to another week', async ({ page }) => {
	await open(page);
	await submit(page, page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }));
	await expect(page.getByRole('status')).toHaveText('Semana generada');
	await expect(page.locator('[data-toast]')).toHaveText('Semana generada');
	await page.getByRole('link', { name: 'Semana siguiente' }).click();
	await expect(page).toHaveURL(new RegExp(`week=${addDays(CURRENT_WEEK, 7)}$`));
	await expect(page.getByRole('status')).not.toHaveText('Semana generada');
	await expect(page.locator('[data-toast]')).toHaveCount(0);
});

test('an invalid week param falls back to the current week', async ({ page }) => {
	for (const bad of [addDays(CURRENT_WEEK, 1), '2026-02-30', 'hoy']) {
		await page.goto(`/week?week=${bad}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(weekHeading(CURRENT_WEEK));
	}
});

test('actions on a non-default week act on that week', async ({ page, request }) => {
	const week = addDays(CURRENT_WEEK, 28);
	await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
	await expect(page.getByText(/^Aún no hay plan para la semana del/)).toBeVisible();
	await submit(page, page.getByRole('button', { name: 'Generar semana' }));
	await expect(page.locator('[data-slot]')).toHaveCount(8);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(weekHeading(week));
	await expect(page).toHaveURL(new RegExp(`week=${week}$`));

	await submit(page, card(page, MONDAY_DINNER).getByRole('button', { name: /^Fijar/ }));
	await page.reload({ waitUntil: 'networkidle' });
	await expect(card(page, MONDAY_DINNER).getByRole('button', { name: /^Fijado/ })).toBeVisible();

	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	const dates = slotEntries(await mockCalls(request)).map((c) => c.body?.date ?? '');
	expect(dates).toHaveLength(8);
	for (const d of dates) expect(d >= week && d <= addDays(week, 6)).toBe(true);

	await page.goto(`/week?week=${addDays(week, 7)}`);
	await expect(page.locator('[data-slot]')).toHaveCount(0);
});

test('a slot missing from the plan shows "Sin plato" without buttons', async ({
	page,
	request
}) => {
	const week = addDays(CURRENT_WEEK, 56);
	await seedPlan(request, week, { missing: MONDAY_DINNER });
	await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
	await expect(page.locator('[data-slot]')).toHaveCount(7);
	await expect(recipeName(page, MONDAY_DINNER)).toHaveText('Sin plato');
	await expect(card(page, MONDAY_DINNER).getByRole('heading', { name: 'Cena' })).toBeVisible();
	await expect(card(page, MONDAY_DINNER).getByRole('button')).toHaveCount(0);
	await expect(card(page, MONDAY_DINNER).locator('button.name')).toHaveCount(0);
	await expect(page.getByRole('alert')).toContainText('huevo');
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});

test('desktop shows the summary panel and two day columns', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await freshWeek(page);
	const summary = page.getByRole('complementary', { name: 'Resumen de la semana' });
	await expect(summary).toBeVisible();
	await expect(summary.getByText('Legumbre')).toBeVisible();
	await expect(summary.getByText(/\d+ \/ \d+/).first()).toBeVisible();
	const h2s = page.locator('[aria-labelledby^="day-"] h2');
	const first = await h2s.nth(0).boundingBox();
	const second = await h2s.nth(1).boundingBox();
	expect(second!.y).toBe(first!.y);
	expect(second!.x).toBeGreaterThan(first!.x);
});

test('phone keeps confirm in view above the tab bar and has no summary region', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await freshWeek(page);
	await expect(page.getByRole('complementary', { name: 'Resumen de la semana' })).toHaveCount(0);
	const confirm = await page.getByRole('button', { name: 'Confirmar semana' }).boundingBox();
	const tabs = await page
		.getByRole('navigation', { name: 'Principal' })
		.locator('ul')
		.boundingBox();
	expect(confirm!.y).toBeGreaterThanOrEqual(0);
	expect(confirm!.y + confirm!.height).toBeLessThanOrEqual(tabs!.y);
});

test('phone: the toast sits above the sticky confirm bar', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await freshWeek(page);
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	const toast = page.locator('[data-toast]');
	await expect(toast).toHaveText('Semana guardada en Mealie');
	const box = await toast.boundingBox();
	const confirm = await page.getByRole('button', { name: 'Confirmar semana' }).boundingBox();
	expect(box!.y + box!.height).toBeLessThanOrEqual(confirm!.y);
});

test('phone: a tabbed-to row is not covered by the sticky confirm bar', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await freshWeek(page);
	const last = card(page, '5-dinner').getByRole('button', { name: /^Cambiar/ });
	await page.locator('body').focus();
	for (let i = 0; i < 80 && !(await last.evaluate((el) => el === document.activeElement)); i++)
		await page.keyboard.press('Tab');
	await expect(last).toBeFocused();
	const row = await last.boundingBox();
	const confirm = await page.getByRole('button', { name: 'Confirmar semana' }).boundingBox();
	expect(row!.y + row!.height).toBeLessThanOrEqual(confirm!.y);
});

test('the status pill comes right after the week header in DOM order at every width', async ({
	page
}) => {
	await freshWeek(page);
	for (const size of [
		{ width: 390, height: 844 },
		{ width: 1280, height: 900 }
	]) {
		await page.setViewportSize(size);
		const before = await page.evaluate(() => {
			const pill = document.querySelector('.pill')!;
			const day = document.querySelector('[data-slot]')!;
			return !!(pill.compareDocumentPosition(day) & Node.DOCUMENT_POSITION_FOLLOWING);
		});
		expect(before).toBe(true);
	}
});

test('swap busy only on its slot', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/swap*', (r) => setTimeout(() => r.continue(), 800));
	const swaps: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('?/swap')) swaps.push(r.url());
	});
	const swap = card(page, MONDAY_DINNER).getByRole('button', { name: 'Cambiar cena del lunes' });
	await swap.click();
	await expect(card(page, MONDAY_DINNER).locator('.skeleton')).toBeVisible();
	await expect(card(page, '2-dinner').locator('.skeleton')).toHaveCount(0);
	await expect(
		card(page, '2-dinner').getByRole('button', { name: 'Cambiar cena del martes' })
	).toBeEnabled();
	await swap.click({ force: true });
	await expect(card(page, MONDAY_DINNER).locator('.skeleton')).toHaveCount(0);
	expect(swaps).toHaveLength(1);
});

test('confirm locks week actions', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/confirm*', (r) => setTimeout(() => r.continue(), 800));
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(
		card(page, MONDAY_DINNER).getByRole('button', { name: 'Cambiar cena del lunes' })
	).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Generar de nuevo' })).toBeDisabled();
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
});

test('confirm shows busy state', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/confirm*', (r) => setTimeout(() => r.continue(), 800));
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('button', { name: 'Confirmando…' })).toBeDisabled();
	await expect(page.getByRole('status')).toHaveText('Confirmando semana…');
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	await expect(page.getByRole('button', { name: 'Confirmar semana' })).toBeEnabled();
});

test('generate blocks the page', async ({ page }) => {
	await open(page);
	await page.route('**/week?/generate*', (r) => setTimeout(() => r.continue(), 800));
	await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
	await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true');
	await expect(page.getByTestId('progress')).toBeVisible();
	await expect(page.getByRole('status')).toHaveText('Generando semana…');
	await expect(page.locator('main').getByRole('status')).toHaveCount(0);
	await expect(page.locator('[data-slot]')).toHaveCount(8);
	await expect(page.locator('main')).not.toHaveAttribute('aria-busy', /.*/);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('"Confirmar semana" is disabled while generating again', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/generate*', (r) => setTimeout(() => r.continue(), 800));
	await page.getByRole('button', { name: 'Generar de nuevo' }).click();
	await expect(page.getByRole('button', { name: 'Confirmar semana' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Confirmar semana' })).toBeEnabled();
});

test('failed confirm resets the busy state', async ({ page, request }) => {
	await freshWeek(page);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'reject' } });
	await page.route('**/week?/confirm*', (r) => setTimeout(() => r.continue(), 300));
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Confirmar semana' })).toBeEnabled();
	await expect(page.locator('main')).not.toHaveAttribute('aria-busy', /.*/);
});

test('two consecutive swaps leave no stale "Cambiando" status', async ({ page }) => {
	await freshWeek(page);
	await submit(page, card(page, MONDAY_DINNER).getByRole('button', { name: /^Cambiar/ }));
	await submit(page, card(page, '2-dinner').getByRole('button', { name: /^Cambiar/ }));
	await expect(page.getByRole('status')).toHaveText('');
});

test('confirm after a no-alternative result still announces "Confirmando semana…"', async ({
	page,
	request
}) => {
	const week = addDays(CURRENT_WEEK, 63);
	await seedPlan(request, addDays(week, -7), { recipeIds: ALL_LEGUMBRES, confirmed: true });
	await seedPlan(request, week);
	await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
	await submit(page, card(page, MONDAY_DINNER).getByRole('button', { name: /^Cambiar/ }));
	await expect(page.getByRole('status')).toHaveText(
		'No hay otra receta que encaje para esta comida.'
	);
	await page.route('**/week?/confirm*', (r) => setTimeout(() => r.continue(), 800));
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('status')).toHaveText('Confirmando semana…');
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
});

test('a Saturday week shows Saturday first and weekday lunches', async ({ page, request }) => {
	await request.get('/week');
	const weekStart = currentWeekStart(todayIn('Europe/Madrid'), 6);
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	storeConfig(db, {
		...SPANISH,
		mainSessionDay: 6,
		secondSessionDay: 2,
		plannedMeals: [...SPANISH.plannedMeals, { weekday: 1, meal: 'lunch' }],
		quotas: SPANISH.quotas.map((q) => (q.tag === 'legumes' ? { ...q, count: q.count + 1 } : q))
	});
	try {
		await page.goto(`/week?week=${weekStart}`, { waitUntil: 'networkidle' });
		await submit(page, page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }));
		const days = page.locator('[aria-labelledby^="day-"]');
		await expect(days.first().getByRole('heading', { level: 2 })).toHaveText(/^Sábado/);
		const monday = days.filter({ has: page.getByRole('heading', { name: /^Lunes/ }) });
		await expect(monday.getByRole('heading', { name: 'Comida' })).toBeVisible();
		await expect(monday.getByRole('button', { name: 'Cambiar comida del lunes' })).toBeVisible();
		await expect(page.getByText('Libre', { exact: true })).toHaveCount(0);
	} finally {
		storeConfig(db);
		db.prepare('DELETE FROM weeks WHERE week_start = ?').run(weekStart);
		db.close();
	}
});

test('a week from before changing the main day is read-only history', async ({ page, request }) => {
	const sunday = addDays(CURRENT_WEEK, 84);
	await seedPlan(request, sunday);
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	storeConfig(db, { ...SPANISH, mainSessionDay: 6, secondSessionDay: 2 });
	try {
		await page.goto(`/week?week=${sunday}`, { waitUntil: 'networkidle' });
		await expect(
			page.getByText(
				'Esta semana empieza el domingo, de antes de cambiar el día de la sesión principal.'
			)
		).toBeVisible();
		await expect(page.locator('[data-slot]')).toHaveCount(7);
		await expect(page.getByRole('button', { name: 'Generar de nuevo' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Cambiar/ })).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Fijar/ })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Confirmar semana' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Semana siguiente' })).toHaveAttribute(
			'href',
			new RegExp(`week=${addDays(sunday, 6)}$`)
		);
	} finally {
		storeConfig(db);
		db.prepare('DELETE FROM weeks WHERE week_start = ?').run(sunday);
		db.close();
	}
});

test('an action on a week that is no longer valid changes nothing', async ({ request }) => {
	await request.get('/week');
	const sunday = addDays(CURRENT_WEEK, 91);
	const saturday = currentWeekStart(todayIn('Europe/Madrid'), 6);
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	storeConfig(db, { ...SPANISH, mainSessionDay: 6, secondSessionDay: 2 });
	try {
		const res = await request.post(`/week?/generate&week=${sunday}`, {
			headers: { origin: 'http://localhost:4173' },
			form: {},
			maxRedirects: 0
		});
		expect(res.status()).toBe(409);
		expect(await res.text()).toContain('Esta semana ya no está en el planificador');
		expect(db.prepare('SELECT 1 FROM weeks WHERE week_start = ?').get(saturday)).toBeUndefined();
	} finally {
		storeConfig(db);
		db.close();
	}
});

test('a Mealie that rejects the favourites query still plans, with a warning', async ({
	page,
	request
}) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'no-favorites' } });
	await freshWeek(page);
	await expect(
		page.getByText('Mealie no ha aceptado la consulta de favoritas', { exact: false })
	).toBeVisible();
});

test('a swap with an unknown meal is rejected in plain words', async ({ request }) => {
	await request.get('/week');
	const res = await request.post(`/week?/swap&week=${CURRENT_WEEK}`, {
		headers: { origin: 'http://localhost:4173' },
		form: { slot: 'x' },
		maxRedirects: 0
	});
	expect(res.status()).toBe(400);
	expect(await res.text()).toContain('Comida no válida');
});

test('a failed request does not leave the in-flight status behind', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/swap*', (r) => r.abort());
	await card(page, MONDAY_DINNER)
		.getByRole('button', { name: /^Cambiar/ })
		.click();
	await expect(page.getByRole('status')).not.toContainText('Cambiando');
});

test('phone: Tab reaches the days before the summary actions', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await freshWeek(page);
	const order = await page.evaluate(() => {
		const first = document.querySelector('[data-slot] button')!;
		const before = (name: string) =>
			[...document.querySelectorAll('main button')].find((b) => b.textContent?.includes(name))!;
		const follows = (a: Element, b: Element) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
		return [follows(first, before('Generar de nuevo')), follows(first, before('Confirmar semana'))];
	});
	expect(order).toEqual([true, true]);
});

function luminance(rgb: number[]) {
	const [r, g, b] = rgb.map((v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const channels = (css: string) =>
	css
		.match(/[\d.]+/g)!
		.slice(0, 3)
		.map(Number);

for (const scheme of ['light', 'dark'] as const) {
	test(`busy "Confirmando…" is readable in ${scheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await freshWeek(page);
		await page.route('**/week?/confirm*', (r) => setTimeout(() => r.continue(), 1500));
		await page.getByRole('button', { name: 'Confirmar semana' }).click();
		const busy = page.getByRole('button', { name: 'Confirmando…' });
		await expect(busy).toBeDisabled();
		const [fg, bg] = await busy.evaluate((el) => {
			const s = getComputedStyle(el);
			return [s.color, s.backgroundColor];
		});
		const [hi, lo] = [luminance(channels(fg)), luminance(channels(bg))].sort((x, y) => y - x);
		expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
	});
}

test('pin shows busy state and sends one request', async ({ page }) => {
	await freshWeek(page);
	await page.route('**/week?/pin*', (r) => setTimeout(() => r.continue(), 800));
	const pins: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('?/pin')) pins.push(r.url());
	});
	const pin = card(page, MONDAY_DINNER).getByRole('button', { name: 'Fijar cena del lunes' });
	await pin.click();
	await expect(pin).toBeDisabled();
	await expect(pin).toHaveAttribute('aria-busy', 'true');
	await expect(pin.locator('.spinner')).toBeVisible();
	await pin.click({ force: true });
	await expect(
		card(page, MONDAY_DINNER).getByRole('button', { name: 'Fijado cena del lunes' })
	).toBeEnabled();
	expect(pins).toHaveLength(1);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('confirming still shows the saved status', async ({ page, request }) => {
		const week = addDays(CURRENT_WEEK, 70);
		await seedPlan(request, week);
		await page.goto(`/week?week=${week}`);
		await page.getByRole('button', { name: 'Confirmar semana' }).click();
		await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	});

	test('generating shows the toast', async ({ page }) => {
		await page.goto('/week');
		await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
		await expect(page.locator('[data-toast]')).toHaveText('Semana generada');
		await expect(page.getByRole('status')).toHaveText('Semana generada');
	});
});

test('a week generated after leaving the page shows no toast on the new page', async ({ page }) => {
	await open(page);
	await page.route(/\/week\?.*\/generate/, async (route) => {
		await new Promise((r) => setTimeout(r, 1500));
		await route.continue();
	});
	const generated = page.waitForResponse(/\/generate/);
	await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
	await page.getByRole('link', { name: 'Ajustes' }).click();
	await expect(page).toHaveURL(/\/settings$/);
	await generated;
	await page.waitForTimeout(500);
	await expect(page.locator('[data-toast]')).toHaveCount(0);
	await expect(page.getByRole('status')).not.toHaveText('Semana generada');
});

test.describe('dish detail', () => {
	const axe = async (page: Page) =>
		(
			await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
				.analyze()
		).violations;

	test('desktop: opens in the side panel and Esc returns to the summary', async ({
		page,
		request
	}) => {
		const week = addDays(CURRENT_WEEK, 77);
		await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
		const name = (await recipeName(page, MONDAY_DINNER).textContent())!;
		await recipeName(page, MONDAY_DINNER).click();
		const panel = page.getByRole('complementary', { name });
		await expect(panel.getByRole('heading', { name })).toBeVisible();
		await expect(panel).toContainText('Se cocina el domingo');
		await expect(panel).toContainText(/Se congela · aguanta \d+ días? en nevera|No se congela/);
		await expect(page.getByRole('complementary', { name: 'Resumen de la semana' })).toHaveCount(0);
		expect(await axe(page)).toEqual([]);

		await page.keyboard.press('Escape');
		await expect(
			page
				.getByRole('complementary', { name: 'Resumen de la semana' })
				.getByRole('heading', { name: 'Reparto de la semana' })
		).toBeVisible();
		await expect(recipeName(page, MONDAY_DINNER)).toBeFocused();
		await expect(page).toHaveURL(new RegExp(`week=${week}$`));
	});

	test('desktop: shows the photo only when the recipe has one; Back closes after switching', async ({
		page,
		request
	}) => {
		const week = addDays(CURRENT_WEEK, 84);
		await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
		await recipeName(page, '0-lunch').click();
		const panel = page.getByRole('complementary', { name: 'Lentejas estofadas' });
		await expect(panel.locator('img')).toHaveAttribute('src', /\/images\/min-original\.webp$/);
		const mealie = panel.getByRole('link', { name: /^Abrir en Mealie/ });
		await expect(mealie).toHaveAttribute('target', '_blank');
		await expect(mealie).toHaveAttribute('rel', /noopener/);
		await expect(mealie).toHaveAccessibleName(/se abre en una pestaña nueva/);

		const other = (await recipeName(page, MONDAY_DINNER).textContent())!;
		await recipeName(page, MONDAY_DINNER).click();
		const next = page.getByRole('complementary', { name: other });
		await expect(next.getByRole('heading', { name: other })).toBeVisible();
		await expect(next.locator('img')).toHaveCount(0);

		await page.goBack();
		await expect(page.getByRole('complementary', { name: 'Resumen de la semana' })).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`week=${week}$`));
	});

	test('a swap from the detail shows a photo skeleton only when the dish has a photo', async ({
		page,
		request
	}) => {
		const week = addDays(CURRENT_WEEK, 91);
		await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
		await page.route('**/week?/swap*', (r) => setTimeout(() => r.continue(), 800));

		await recipeName(page, MONDAY_DINNER).click();
		const panel = page.getByRole('complementary');
		await expect(panel.locator('img')).toHaveCount(0);
		await panel.getByRole('button', { name: /^Cambiar/ }).click();
		await expect(panel.locator('.skeleton.title')).toBeVisible();
		await expect(panel.locator('.skeleton.photo')).toHaveCount(0);
		await expect(panel.locator('.skeleton.title')).toHaveCount(0);

		await recipeName(page, '0-lunch').click();
		await expect(panel.locator('img')).toHaveCount(1);
		await panel.getByRole('button', { name: /^Cambiar/ }).click();
		await expect(panel.locator('.skeleton.title')).toBeVisible();
		await expect(panel.locator('.skeleton.photo')).toBeVisible();
	});

	test('the detail has a single labelled container in each presentation', async ({
		page,
		request
	}) => {
		const week = addDays(CURRENT_WEEK, 98);
		await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
		await recipeName(page, MONDAY_DINNER).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(page.locator('dialog [aria-labelledby]')).toHaveCount(0);
		await page.setViewportSize({ width: 1280, height: 900 });
		await expect(page.locator('aside[aria-labelledby]')).toHaveCount(1);
		await expect(page.locator('dialog [aria-labelledby]')).toHaveCount(0);
	});

	test('resizing with the detail open moves focus to its heading', async ({ page, request }) => {
		const week = addDays(CURRENT_WEEK, 105);
		await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
		const name = (await recipeName(page, MONDAY_DINNER).textContent())!;
		await recipeName(page, MONDAY_DINNER).click();
		const heading = page.getByRole('heading', { level: 2, name });
		await expect(heading).toBeFocused();
		await page.setViewportSize({ width: 1280, height: 900 });
		await expect(page.getByRole('complementary', { name })).toBeVisible();
		await expect(heading).toBeFocused();
		await page.setViewportSize({ width: 390, height: 844 });
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(heading).toBeFocused();
	});

	test.describe('phone', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('Esc closes the sheet and focus returns to the dish', async ({ page }) => {
			await freshWeek(page);
			await recipeName(page, MONDAY_DINNER).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(dialog).toHaveCount(0);
			await expect(recipeName(page, MONDAY_DINNER)).toBeFocused();
		});

		test('a backdrop click closes the sheet and focus returns to the dish', async ({ page }) => {
			await freshWeek(page);
			await recipeName(page, MONDAY_DINNER).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog).toBeVisible();
			await page.mouse.click(195, 20);
			await expect(dialog).toHaveCount(0);
			await expect(recipeName(page, MONDAY_DINNER)).toBeFocused();
		});

		test('opens as a sheet and Back closes it without leaving the week', async ({
			page,
			request
		}) => {
			const week = addDays(CURRENT_WEEK, 77);
			await seedPlan(request, week, { recipeIds: ALL_LEGUMBRES });
			await page.goto(`/week?week=${week}`, { waitUntil: 'networkidle' });
			const name = (await recipeName(page, MONDAY_DINNER).textContent())!;
			await recipeName(page, MONDAY_DINNER).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog.getByRole('heading', { name })).toBeVisible();
			await expect(dialog).toContainText('Se cocina el domingo');
			expect(await axe(page)).toEqual([]);

			await page.goBack();
			await expect(dialog).toHaveCount(0);
			await expect(page).toHaveURL(new RegExp(`/week\\?week=${week}$`));
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		});

		test('the close button closes it and focus returns to the dish', async ({ page }) => {
			await freshWeek(page);
			await recipeName(page, MONDAY_DINNER).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog).toBeVisible();
			await dialog.getByRole('button', { name: 'Cerrar' }).click();
			await expect(dialog).toHaveCount(0);
			await expect(recipeName(page, MONDAY_DINNER)).toBeFocused();
		});

		test('"Cambiar" in the sheet keeps it open with the new dish', async ({ page }) => {
			await freshWeek(page);
			const before = (await recipeName(page, MONDAY_DINNER).textContent())!;
			const url = page.url();
			await recipeName(page, MONDAY_DINNER).click();
			const dialog = page.getByRole('dialog');
			await page.route('**/week?/swap*', (r) => setTimeout(() => r.continue(), 500));
			const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
			await dialog.getByRole('button', { name: 'Cambiar cena del lunes' }).click();
			await expect(dialog.locator('.skeleton').first()).toBeVisible();
			await expect(card(page, MONDAY_DINNER).locator('.skeleton')).toBeVisible();
			await reloaded;
			await expect(recipeName(page, MONDAY_DINNER)).not.toHaveText(before);
			await expect(dialog.getByRole('button', { name: 'Cambiar cena del lunes' })).toBeFocused();
			const after = (await recipeName(page, MONDAY_DINNER).textContent())!;
			await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(after);
			await page.goBack();
			await expect(dialog).toHaveCount(0);
			await expect(page).toHaveURL(url);
		});
	});
});

test('a concept without a Mealie tag shows what to choose in Settings', async ({
	page,
	request
}) => {
	await request.post(`${MOCK}/__hide`, { data: { slugs: ['huevo', 'plato-principal'] } });
	await open(page);
	await expect(
		page.getByText('Falta la categoría de Mealie de los platos principales')
	).toBeVisible();
	await expect(
		page.getByText('«Huevo» no tiene etiqueta de Mealie: elígela en Ajustes → Etiquetas de Mealie.')
	).toBeVisible();
	await expect(
		page.getByRole('link', { name: 'Ajustes → Etiquetas de Mealie' }).first()
	).toHaveAttribute('href', '/settings#mealie-tags');
});

test('without a main-dish category the short quotas are not blamed on missing recipes', async ({
	page,
	request
}) => {
	await seedPlan(request, CURRENT_WEEK);
	await request.post(`${MOCK}/__hide`, { data: { slugs: ['plato-principal'] } });
	await open(page);
	await expect(
		page.getByText('Falta la categoría de Mealie de los platos principales')
	).toBeVisible();
	await expect(page.getByText(/Faltan? \d+ recetas? de/)).toHaveCount(0);
});
