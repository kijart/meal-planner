import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = [
	{ path: '/semana', link: 'Semana' },
	{ path: '/sesiones', link: 'Sesiones' },
	{ path: '/congelador', link: 'Congelador' },
	{ path: '/ajustes', link: 'Ajustes' },
	{ path: '/ayuda', link: 'Ayuda' }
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

test('GET / redirects to /semana', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/semana$/);
});

test('first Tab focuses the skip link', async ({ page }) => {
	await page.goto('/semana');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('help page explains the weekly flow and links to each page', async ({ page }) => {
	await page.goto('/ayuda');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Cómo usar el planificador' })
	).toBeVisible();
	const main = page.getByRole('main');
	for (const name of ['Semana', 'Sesiones', 'Congelador', 'Ajustes']) {
		await expect(main.getByRole('link', { name, exact: true })).toBeVisible();
	}
});
