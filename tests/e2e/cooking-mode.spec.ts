import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { currentWeekStart, todayIn } from '../../src/lib/core/dates';
import { SPANISH, storeConfig } from './config-db';

const MOCK = 'http://localhost:9926';
const CURRENT_WEEK = currentWeekStart(todayIn('Europe/Madrid'), 0);
const DAILY = { ...SPANISH, cookingMode: 'daily' as const };

const dataDb = () => new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
function withDb(fn: (db: DatabaseSync) => void) {
	const db = dataDb();
	try {
		fn(db);
	} finally {
		db.close();
	}
}
const navLinks = (page: Page) => page.getByRole('navigation').getByRole('listitem');
const axe = (page: Page) =>
	new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();

async function generate(page: Page) {
	await page.goto('/week', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
	await expect(page.locator('[data-slot]').first()).toBeVisible();
}

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/week');
	withDb((db) => {
		db.prepare('DELETE FROM weeks').run();
		storeConfig(db, DAILY);
	});
});

test.afterEach(() =>
	withDb((db) => {
		db.prepare('DELETE FROM weeks').run();
		storeConfig(db);
	})
);

test('cooking day to day hides Sesiones and Congelador', async ({ page }) => {
	await page.goto('/week');
	await expect(navLinks(page)).toHaveText(['Semana', 'Ajustes']);
});

test('a day-to-day week has no cooking sessions', async ({ page }) => {
	await generate(page);
	await expect(page.getByRole('heading', { name: 'Sesiones' })).toHaveCount(0);
	expect((await axe(page)).violations).toEqual([]);
});

test('Sesiones explains that a day-to-day week has no sessions', async ({ page }) => {
	await generate(page);
	await page.goto('/sessions');
	await expect(page.getByText(/se planificó para cocinar día a día/)).toBeVisible();
	await expect(page.getByRole('main').getByRole('link', { name: 'Ajustes' })).toHaveAttribute(
		'href',
		'/settings'
	);
});

test('Congelador says that day-to-day planning does not use it', async ({ page }) => {
	await page.goto('/freezer');
	await expect(
		page.getByText(/Cocinando día a día, la planificación no usa el congelador/)
	).toBeVisible();
});

test('a batch week planned before switching keeps Sesiones in the menu', async ({ page }) => {
	withDb((db) => {
		const plan = {
			weekStart: CURRENT_WEEK,
			slots: [],
			unmet: [],
			meals: [],
			secondSessionDay: 3,
			mode: 'batch'
		};
		db.prepare('INSERT INTO weeks (week_start, plan_json, cook_double_json) VALUES (?, ?, ?)').run(
			CURRENT_WEEK,
			JSON.stringify(plan),
			'[]'
		);
	});
	await page.goto('/week');
	await expect(navLinks(page)).toHaveText(['Semana', 'Sesiones', 'Ajustes']);
});

test.describe('Settings', () => {
	const cooking = (page: Page) =>
		page.locator('details.section').filter({
			has: page.locator('summary .title', { hasText: /^Días de cocina$/ })
		});

	test('shows the cooking mode, the first day of the week and no second session', async ({
		page
	}) => {
		await page.goto('/settings', { waitUntil: 'networkidle' });
		await cooking(page).locator('summary').click();
		await expect(cooking(page).getByLabel('Forma de cocinar')).toHaveValue('daily');
		await expect(cooking(page).getByLabel('La semana empieza el')).toBeVisible();
		await expect(cooking(page).getByLabel('Segunda sesión')).toHaveCount(0);
		await expect(cooking(page).locator('summary')).toContainText('Día a día');
		expect((await axe(page)).violations).toEqual([]);
	});

	test('choosing batch cooking shows the sessions again', async ({ page }) => {
		await page.goto('/settings', { waitUntil: 'networkidle' });
		await cooking(page).locator('summary').click();
		await cooking(page).getByLabel('Forma de cocinar').selectOption('batch');
		await expect(cooking(page).getByLabel('Sesión principal')).toBeVisible();
		await expect(cooking(page).getByLabel('Segunda sesión')).toBeVisible();
		await page.getByRole('button', { name: 'Guardar configuración' }).click();
		await expect(navLinks(page)).toHaveText(['Semana', 'Sesiones', 'Congelador', 'Ajustes']);
	});

	test('back in batch cooking, a second day on the first day shows the field error', async ({
		page
	}) => {
		withDb((db) => storeConfig(db, { ...DAILY, mainSessionDay: 0, secondSessionDay: 0 }));
		await page.goto('/settings', { waitUntil: 'networkidle' });
		await cooking(page).locator('summary').click();
		await cooking(page).getByLabel('Forma de cocinar').selectOption('batch');
		await expect(cooking(page).getByLabel('Segunda sesión')).toHaveValue('0');
		await page.getByRole('button', { name: 'Guardar configuración' }).click();
		await expect(
			cooking(page).getByText('Elige otro día o «Ninguna»', { exact: true })
		).toBeVisible();
		withDb((db) => {
			const c = JSON.parse((db.prepare('SELECT json FROM config').get() as { json: string }).json);
			expect(c.cookingMode).toBe('daily');
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('switching to batch cooking saves and keeps the second session day', async ({ page }) => {
			await page.goto('/settings');
			await cooking(page).locator('summary').click();
			await cooking(page).getByLabel('Forma de cocinar').selectOption('batch');
			await page.getByRole('button', { name: 'Guardar configuración' }).click();
			await expect(navLinks(page)).toHaveText(['Semana', 'Sesiones', 'Congelador', 'Ajustes']);
			withDb((db) => {
				const c = JSON.parse(
					(db.prepare('SELECT json FROM config').get() as { json: string }).json
				);
				expect(c.cookingMode).toBe('batch');
				expect(c.secondSessionDay).toBe(SPANISH.secondSessionDay);
			});
		});
	});
});
