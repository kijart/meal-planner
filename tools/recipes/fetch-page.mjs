// Render a JavaScript-heavy recipe page (e.g. mycook.es) and print its text and image.
// Usage: node tools/recipes/fetch-page.mjs <url> [variant-text]
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../planner/package.json', import.meta.url));
const { chromium } = require('playwright');

const [url, variant] = process.argv.slice(2);
if (!url) {
	console.error('Usage: node tools/recipes/fetch-page.mjs <url> [variant-text]');
	process.exit(1);
}

const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
	if (variant) {
		const option = page.getByText(variant, { exact: false }).first();
		if (await option.count()) {
			await option.click();
			await page.waitForLoadState('networkidle');
		}
	}
	const image = await page
		.$eval('meta[property="og:image"]', (m) => m.getAttribute('content'))
		.catch(() => null);
	const text = await page.innerText('main').catch(() => page.innerText('body'));
	console.log(JSON.stringify({ url: page.url(), image, text }, null, 1));
} finally {
	await browser.close();
}
