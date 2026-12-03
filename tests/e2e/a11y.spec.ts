import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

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

test('help sections open and use the tab icons', async ({ page }) => {
	await page.goto('/help', { waitUntil: 'networkidle' });
	const sections = page.locator('details.card');
	await expect(sections).toHaveCount(7);
	await expect(page.locator('details.card[open]')).toHaveCount(0);
	await expect(sections.locator('summary svg')).toHaveCount(7);
	// Same open/closed arrow as the sections in Ajustes, instead of the browser's triangle.
	const arrow = await sections
		.first()
		.locator('summary')
		.evaluate((s) => [
			getComputedStyle(s).display,
			getComputedStyle(s, '::after').borderRightWidth
		]);
	expect(arrow).toEqual(['flex', '2px']);
	const week = page.locator('details.card', { hasText: 'El fin de semana' });
	await week.locator('summary').click();
	await expect(week.getByText('Generar semana')).toBeVisible();
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
});

test.describe('theme cookie', () => {
	const setTheme = (context: BrowserContext, value: string) =>
		context.addCookies([{ name: 'theme', value, url: 'http://localhost:4173' }]);
	const bodyBg = (page: Page) =>
		page.evaluate(() => getComputedStyle(document.body).backgroundColor);

	test.describe('under a light system', () => {
		test.use({ colorScheme: 'light' });

		test('dark is forced and passes axe', async ({ page, context }) => {
			await setTheme(context, 'dark');
			for (const path of ['/week', '/settings']) {
				await page.goto(path);
				await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
				expect(await bodyBg(page)).toBe('rgb(21, 24, 22)');
				const results = await new AxeBuilder({ page })
					.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
					.analyze();
				expect(results.violations).toEqual([]);
			}
		});

		test('an unknown value follows the system', async ({ page, context }) => {
			await setTheme(context, 'blue');
			await page.goto('/week');
			await expect(page.locator('html')).not.toHaveAttribute('data-theme');
			expect(await bodyBg(page)).toBe('rgb(246, 247, 245)');
		});
	});

	test.describe('under a dark system', () => {
		test.use({ colorScheme: 'dark' });

		test('light is forced, controls included, and passes axe', async ({ page, context }) => {
			await setTheme(context, 'light');
			for (const path of ['/week', '/settings']) {
				await page.goto(path);
				await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
				expect(await bodyBg(page)).toBe('rgb(246, 247, 245)');
				expect(
					await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
				).toBe('light');
				const results = await new AxeBuilder({ page })
					.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
					.analyze();
				expect(results.violations).toEqual([]);
			}
		});

		test('without a cookie the system theme is used', async ({ page }) => {
			await page.goto('/week');
			expect(await bodyBg(page)).toBe('rgb(21, 24, 22)');
		});
	});
});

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
	await page.goto('/help', { waitUntil: 'networkidle' });
	await expect(
		page.getByRole('heading', { level: 1, name: 'Cómo usar el planificador' })
	).toBeVisible();
	const main = page.getByRole('main');
	for (const summary of await main.locator('summary').all()) await summary.click();
	for (const name of ['Semana', 'Sesiones', 'Congelador', 'Ajustes']) {
		await expect(main.getByRole('link', { name, exact: true })).toBeVisible();
	}
	await expect(main).toContainText('Días de cocina');
	await expect(main).toContainText('Añadir a pantalla de inicio');
	await expect(main).not.toContainText('Debe sumar 9');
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
	expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toEqual([
		'any',
		'any',
		'maskable',
		'maskable'
	]);
	for (const icon of manifest.icons as { src: string }[]) {
		expect(icon.src).not.toMatch(/^\//);
		const url = new URL(icon.src, new URL('/manifest.webmanifest', page.url())).pathname;
		expect((await request.get(url)).status(), url).toBe(200);
	}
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

test('desktop header shows the main links and help at the top', async ({ page }) => {
	await page.goto('/week');
	const nav = page.getByRole('navigation', { name: 'Principal' });
	for (const name of ['Semana', 'Sesiones', 'Congelador', 'Ajustes', 'Ayuda']) {
		const box = await nav.getByRole('link', { name, exact: true }).boundingBox();
		expect(box, name).not.toBeNull();
		expect(box!.y, name).toBeLessThan(100);
	}
});

test.describe('phone', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test('bottom tab bar', async ({ page }) => {
		await page.goto('/week');
		const nav = page.getByRole('navigation', { name: 'Principal' });
		for (const name of ['Semana', 'Sesiones', 'Congelador', 'Ajustes']) {
			const link = nav.getByRole('link', { name, exact: true });
			await expect(link).toBeVisible();
			expect((await link.boundingBox())!.y, name).toBeGreaterThan(844 - 100);
		}
		await expect(nav.getByRole('link', { name: 'Semana', exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
		const help = nav.getByRole('link', { name: 'Ayuda', exact: true });
		await expect(help).toBeVisible();
		expect((await help.boundingBox())!.y).toBeLessThan(100);
	});

	for (const { path } of pages) {
		test(`axe at phone width ${path}`, async ({ page }) => {
			await page.goto(path);
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});

test.describe('dark mode', () => {
	test.use({ colorScheme: 'dark' });

	for (const [size, viewport] of [
		['phone', { width: 390, height: 844 }],
		['desktop', { width: 1280, height: 900 }]
	] as const) {
		test.describe(size, () => {
			test.use({ viewport });

			for (const { path } of pages) {
				test(`axe ${path}`, async ({ page }) => {
					await page.goto(path);
					if (path === '/week') {
						await page.getByRole('button', { name: /^Generar (semana|de nuevo)$/ }).click();
						await expect(page.locator('[data-slot]').first()).toBeVisible();
						await page.locator('[data-slot="1-dinner"] button.name').click();
						await expect(page.locator('h2#dish-1-dinner')).toBeVisible();
					}
					const results = await new AxeBuilder({ page })
						.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
						.analyze();
					expect(results.violations).toEqual([]);
				});
			}
		});
	}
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
	test.describe(`${scheme} form control borders`, () => {
		test.use({ colorScheme: scheme });

		for (const [path, selector] of [
			['/settings', 'input[name="members.0.name"]'],
			['/settings', 'select'],
			['/freezer', 'input[name="portions"]'],
			['/freezer', 'select']
		]) {
			test(`${path} ${selector} border has 3:1 contrast`, async ({ page }) => {
				await page.goto(path);
				const { border, bg } = await page
					.locator(selector)
					.first()
					.evaluate((el) => {
						const cs = getComputedStyle(el);
						return { border: cs.borderTopColor, bg: cs.backgroundColor };
					});
				const [a, b] = [luminance(channels(border)), luminance(channels(bg))].sort((x, y) => y - x);
				expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3);
			});
		}
	});
}

test.describe('phone tab bar', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	for (const { path } of pages) {
		test(`${path}: the last focusable element in main is not covered by the tab bar`, async ({
			page
		}) => {
			await page.goto(path, { waitUntil: 'networkidle' });
			const last = page
				.locator('main')
				.locator(
					'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary'
				)
				.filter({ visible: true })
				.last();
			await last.focus();
			await expect(last).toBeFocused();
			const box = await last.boundingBox();
			const tabs = await page
				.getByRole('navigation', { name: 'Principal' })
				.locator('ul')
				.boundingBox();
			expect(box!.y + box!.height).toBeLessThanOrEqual(tabs!.y);
		});
	}
});
