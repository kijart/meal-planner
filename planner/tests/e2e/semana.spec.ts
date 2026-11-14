import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

const MOCK = 'http://localhost:9926';
const MONDAY_DINNER = '1-dinner';

interface Call {
	method: string;
	path: string;
	body: { entryType?: string } | null;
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

const card = (page: Page, key: string) => page.locator(`[data-slot="${key}"]`);
const recipeName = (page: Page, key: string) => card(page, key).locator('.name');

/** Clicks a form button and waits for the page data to reload after the action. */
async function submit(page: Page, button: Locator) {
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await button.click();
	await reloaded;
}

async function open(page: Page) {
	// networkidle: the page is hydrated, so forms submit through use:enhance.
	await page.goto('/semana', { waitUntil: 'networkidle' });
}

/** Opens the page with a freshly generated, unpinned week (the database is shared by all tests). */
async function freshWeek(page: Page) {
	await open(page);
	const pinned = page.getByRole('button', { name: /^Fijado/ });
	while ((await pinned.count()) > 0) await submit(page, pinned.first());
	await submit(page, page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }));
	await expect(page.locator('[data-slot]')).toHaveCount(9);
}

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
});

test('shows the week heading and generates 9 slots with one free slot', async ({ page }) => {
	await freshWeek(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		/^Semana del \d+ (de \S+ )?al \d+ de \S+$/
	);
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(7);
	await expect(page.locator('[data-slot]')).toHaveCount(9);
	await expect(page.getByText('Libre', { exact: true })).toHaveCount(1);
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
	expect(changed).toEqual([2]); // Sunday lunch, Sunday dinner, then Monday dinner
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
	const entries = (await mockCalls(request)).filter(
		(c) => c.method === 'POST' && c.path === '/api/households/mealplans'
	);
	expect(entries.length).toBeGreaterThanOrEqual(9);
	expect(slotEntries(await mockCalls(request))).toHaveLength(9);
});

test('double-clicking confirm pushes one set of entries', async ({ page, request }) => {
	await freshWeek(page);
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await page.getByRole('button', { name: 'Confirmar semana' }).dblclick();
	await reloaded;
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');
	await page.waitForLoadState('networkidle');
	expect(slotEntries(await mockCalls(request))).toHaveLength(9);
});

test('an unauthorized Mealie shows the error banner, not a 500', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/semana');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText(
		'No se puede conectar con Mealie. Revisa MEALIE_URL y MEALIE_TOKEN en el archivo .env.'
	);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});

test('lists the incomplete recipe under "Recetas incompletas"', async ({ page }) => {
	await open(page);
	const details = page.locator('details', { hasText: 'Recetas incompletas (1)' });
	await details.getByText('Recetas incompletas (1)').click();
	await expect(details).toContainText('Garbanzos con calabaza');
	await expect(details).toContainText('Falta fridge_days');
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
