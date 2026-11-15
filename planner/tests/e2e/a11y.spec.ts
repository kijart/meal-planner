import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = [
	{ path: '/week', link: 'Semana' },
	{ path: '/sessions', link: 'Sesiones' },
	{ path: '/freezer', link: 'Congelador' },
	{ path: '/settings', link: 'Ajustes' },
	{ path: '/help', link: 'Ayuda' }
];

for (const { path, link } of pages) {
	test(`${path} has no axe violations and a correct shell`, async ({ page }) => {
		await page.goto(path);
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		await expect(
			page.getByRole('navigation', { name: 'Principal' }).locator('[aria-current="page"]')
		).toHaveText(link);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}

test('GET / redirects to /week', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/week$/);
});

test('first Tab focuses the skip link', async ({ page }) => {
	await page.goto('/week');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('help page explains the weekly flow and links to each page', async ({ page }) => {
	await page.goto('/help');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Cómo usar el planificador' })
	).toBeVisible();
	const main = page.getByRole('main');
	for (const name of ['Semana', 'Sesiones', 'Congelador', 'Ajustes']) {
		await expect(main.getByRole('link', { name, exact: true })).toBeVisible();
	}
});

test('serves the favicon, manifest and icons', async ({ page, request }) => {
	await page.goto('/week');
	await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /favicon\.svg$/);
	for (const path of [
		'/favicon.svg',
		'/logo.svg',
		'/manifest.webmanifest',
		'/icons/icon-192.png',
		'/icons/icon-512.png',
		'/icons/apple-touch-icon.png'
	]) {
		expect((await request.get(path)).status(), path).toBe(200);
	}
	const manifest = await (await request.get('/manifest.webmanifest')).json();
	expect(manifest.name).toBe('Meal Planner');
	expect(manifest.icons).toHaveLength(2);
});

test('header shows the brand linking to the week', async ({ page }) => {
	await page.goto('/help');
	const brand = page.getByRole('link', { name: 'Meal Planner', exact: true });
	await expect(brand).toBeVisible();
	await expect(brand).toHaveAttribute('href', /\/week$/);
});

test('page titles carry the app name', async ({ page }) => {
	await page.goto('/week');
	await expect(page).toHaveTitle('Semana · Meal Planner');
	await page.goto('/help');
	await expect(page).toHaveTitle('Ayuda · Meal Planner');
});

test('/week has no axe violations in dark mode', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/week');
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});
