import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { SPANISH, storeConfig } from './config-db';

const MOCK = 'http://localhost:9926';
const dataDb = () => new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));

function setLanguage(language: 'es' | 'en') {
	const db = dataDb();
	storeConfig(db, { ...SPANISH, language });
	db.close();
}

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.get('/settings');
});
test.afterEach(() => setLanguage('es'));

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });

test.describe('in English', () => {
	test.beforeEach(() => setLanguage('en'));

	for (const [path, heading, title] of [
		['/week', /^Week of /, 'Week · Meal Planner'],
		['/sessions', 'Cooking sessions', 'Cooking sessions · Meal Planner'],
		['/freezer', 'Freezer', 'Freezer · Meal Planner'],
		['/settings', 'Settings', 'Settings · Meal Planner']
	] as const) {
		test(`${path} speaks English`, async ({ page }) => {
			await page.goto(path, { waitUntil: 'networkidle' });
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			await expect(page).toHaveTitle(title);
			await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
			await expect(nav(page).getByRole('link')).toHaveText([
				'Week',
				'Sessions',
				'Freezer',
				'Settings',
				'Help'
			]);
		});
	}
});

async function switchTo(page: Page, from: string, to: string) {
	await page.goto('/settings', { waitUntil: 'networkidle' });
	await page.getByLabel(from, { exact: true }).selectOption(to);
}

test('choosing English in Ajustes switches the app at once', async ({ page }) => {
	await switchTo(page, 'Idioma', 'en');
	await page.getByRole('button', { name: 'Guardar configuración' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page.getByLabel('Language', { exact: true })).toHaveValue('en');
	await page.goto('/week', { waitUntil: 'networkidle' });
	await expect(nav(page).getByRole('link', { name: 'Week' })).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('choosing English and saving shows English', async ({ page }) => {
		await switchTo(page, 'Idioma', 'en');
		await page.getByRole('button', { name: 'Guardar configuración' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	});
});

test('the help page speaks the household language', async ({ page }) => {
	setLanguage('en');
	await page.goto('/help', { waitUntil: 'networkidle' });
	await expect(page).toHaveTitle('Help · Meal Planner');
	await expect(
		page.getByRole('heading', { level: 1, name: 'How to use the planner' })
	).toBeVisible();
	await page.locator('summary').filter({ hasText: 'Settings' }).click();
	await expect(page.getByText('Language:')).toBeVisible();
	await expect(page.getByText('Cómo usar el planificador')).toHaveCount(0);
});
