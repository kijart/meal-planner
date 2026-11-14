import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const MOCK = 'http://localhost:9926';

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
});

/** Regenerates the week on the Semana page (the database is shared by all tests). */
async function generate(page: Page) {
	await page.goto('/semana', { waitUntil: 'networkidle' });
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
	await reloaded;
	await expect(page.locator('[data-slot]')).toHaveCount(9);
}

/** Generates weeks until the Sesiones page shows `selector`. */
async function sesionesWith(page: Page, selector: string) {
	for (let i = 0; i < 15; i++) {
		await generate(page);
		await page.goto('/sesiones', { waitUntil: 'networkidle' });
		if ((await page.locator(selector).count()) > 0) return;
	}
	throw new Error(`No generated week showed ${selector}`);
}

const SESSION = 'section';
const TOGGLE = 'button:has-text("Cocinar doble para congelar")';

test('the Sunday section lists dishes and ingredients', async ({ page }) => {
	await generate(page);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo \d\d\/\d\d$/ });
	await expect(sunday.getByRole('heading', { name: 'Qué cocinar' })).toBeVisible();
	expect(await sunday.locator('.dishes li').count()).toBeGreaterThan(0);
	await expect(sunday.getByRole('group', { name: 'Ingredientes' })).toBeVisible();
	expect(await sunday.getByRole('checkbox').count()).toBeGreaterThan(0);
	await expect(sunday.locator('.portions').first()).toHaveText(/^[\d,]+ raciones$/);
});

test('an ingredient checkbox can be ticked', async ({ page }) => {
	await generate(page);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const box = page.getByRole('checkbox').first();
	await box.check();
	await expect(box).toBeChecked();
});

test('toggling "Cocinar doble" changes the portions', async ({ page }) => {
	await sesionesWith(page, TOGGLE);
	const item = page.locator('.dishes li', { has: page.locator(TOGGLE) }).first();
	const recipe = await item.getAttribute('data-recipe');
	const li = page.locator(`[data-recipe="${recipe}"]`);
	const before = await li.locator('.portions').textContent();
	const button = li.getByRole('button', { name: /^Cocinar doble para congelar/ });
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await button.click();
	await reloaded;
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	await expect(li.locator('.portions')).not.toHaveText(before!);
});

test('unparsed ingredients appear under "Revisar a mano"', async ({ page }) => {
	await sesionesWith(page, 'h3:has-text("Revisar a mano")');
	const heading = page.getByRole('heading', { name: 'Revisar a mano' }).first();
	await expect(heading.locator('xpath=following-sibling::ul[1]/li').first()).toContainText(
		/al gusto|Perejil fresco/
	);
});

test('without a week the empty state links to /semana', async ({ page }) => {
	// The database is shared by all tests: drop the stored weeks so this does not depend on order.
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	db.exec('DELETE FROM weeks');
	db.close();
	await page.goto('/sesiones');
	await expect(page.getByText('Aún no hay semana planificada')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Ir a Semana' })).toHaveAttribute('href', '/semana');
});

test('an unauthorized Mealie shows the banner with status 200', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/sesiones');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	await expect(page.locator(SESSION)).toHaveCount(0);
});

test('has no axe violations with a generated week', async ({ page }) => {
	await generate(page);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});
