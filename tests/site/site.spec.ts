import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const BASE = 'https://kijart.github.io/meal-planner/';
const PAGES = [
	{ path: '/', lang: 'en', og: `${BASE}images/og.png` },
	{ path: '/es/', lang: 'es', og: `${BASE}images/es/og.png` }
];
const themeButton = (page: Page) => page.locator('[data-theme-toggle]');

for (const { path, lang, og } of PAGES) {
	test.describe(`${lang} page`, () => {
		test('starts light', async ({ page }) => {
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
			await expect(themeButton(page)).toHaveAttribute('aria-pressed', 'false');
		});

		test('remembers the theme', async ({ page }) => {
			await page.goto(path);
			await themeButton(page).click();
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
			await expect(themeButton(page)).toHaveAttribute('aria-pressed', 'true');
			await page.reload();
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		});

		test('the browser bar follows the page theme', async ({ page }) => {
			await page.emulateMedia({ colorScheme: 'dark' });
			await page.goto(path);
			const color = page.locator('meta[name="theme-color"]');
			await expect(color).toHaveAttribute('content', '#dff3e6');
			await themeButton(page).click();
			await expect(color).toHaveAttribute('content', '#1d3a2a');
		});

		test('the lightbox enlarges on a narrow phone', async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			await page.goto(path);
			await page.locator('[data-gallery] button').first().click();
			const width = await page
				.getByRole('dialog')
				.locator('img')
				.evaluate((img) => img.getBoundingClientRect().width);
			expect(width).toBeGreaterThan(600);
		});

		test('theme toggles when storage throws', async ({ page }) => {
			await page.addInitScript(() => {
				const fail = () => {
					throw new Error('blocked');
				};
				Object.defineProperty(window, 'localStorage', { get: fail });
			});
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
			await themeButton(page).click();
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		});

		test('external links open in a new tab', async ({ page }) => {
			await page.goto(path);
			const external = page.locator('a[href^="http"]');
			expect(await external.count()).toBeGreaterThan(0);
			for (const link of await external.all()) {
				await expect(link).toHaveAttribute('target', '_blank');
				await expect(link).toHaveAttribute('rel', /noopener/);
			}
			for (const link of await page.locator('[data-lang-switch] a').all()) {
				await expect(link).not.toHaveAttribute('target', '_blank');
			}
		});

		test('uses only relative internal URLs', async ({ page }) => {
			await page.goto(path);
			const absolute = await page
				.locator('[src^="/"], [href^="/"], [srcset^="/"]')
				.evaluateAll((els) => els.map((e) => e.outerHTML));
			expect(absolute).toEqual([]);
		});

		test('head is complete', async ({ page }) => {
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await expect(page.locator('h1')).toHaveCount(1);
			await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{50,}/);
			await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
				'href',
				lang === 'en' ? BASE : `${BASE}es/`
			);
			for (const hreflang of ['en', 'es', 'x-default']) {
				await expect(page.locator(`link[rel="alternate"][hreflang="${hreflang}"]`)).toHaveCount(1);
			}
			await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', og);
			await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
				'content',
				'summary_large_image'
			);
			await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
			await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /logo\.svg$/);
			await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
			const ld = JSON.parse(
				(await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}'
			);
			expect(ld['@type']).toBe('SoftwareApplication');
			expect(ld.inLanguage).toBe(lang);
		});

		test('images do not shift', async ({ page }) => {
			await page.goto(path);
			for (const img of await page.locator('img').all()) {
				await expect(img).toHaveAttribute('width', /\d+/);
				await expect(img).toHaveAttribute('height', /\d+/);
			}
			for (const img of await page.locator('main section:not(.hero) img').all()) {
				await expect(img).toHaveAttribute('loading', 'lazy');
			}
		});

		test('lightbox is keyboard operable', async ({ page }) => {
			await page.goto(path);
			const thumb = page.locator('[data-gallery] button').first();
			await thumb.focus();
			await page.keyboard.press('Enter');
			const dialog = page.getByRole('dialog');
			await expect(dialog).toBeVisible();
			await expect(dialog.locator('img')).toHaveAttribute('src', /screen-week\.webp$/);
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await expect(thumb).toBeFocused();
		});

		test('has no horizontal scroll at 320 px', async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			await page.goto(path);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(overflow).toBeLessThanOrEqual(0);
		});

		for (const theme of ['light', 'dark']) {
			test(`passes axe in ${theme}`, async ({ page }) => {
				await page.goto(path);
				if (theme === 'dark') await themeButton(page).click();
				const { violations } = await new AxeBuilder({ page }).analyze();
				expect(violations).toEqual([]);
			});
		}
	});
}

test('the English and Spanish pages differ', async ({ page }) => {
	await page.goto('/');
	const en = await page.title();
	await page.goto('/es/');
	expect(await page.title()).not.toBe(en);
});

test('unknown pages get the 404 page', async ({ page }) => {
	const res = await page.goto('/nope');
	expect(res?.status()).toBe(404);
	await expect(page.locator('a[href="/meal-planner/"]')).toBeVisible();
});

test('a folder without its trailing slash redirects', async ({ page }) => {
	const res = await page.goto('/es');
	expect(res?.status()).toBe(200);
	expect(new URL(page.url()).pathname).toBe('/es/');
});

test('a malformed URL gets 400 and the server stays up', async ({ request }) => {
	expect((await request.get('/%E0%A4%A')).status()).toBe(400);
	expect((await request.get('/')).status()).toBe(200);
});
