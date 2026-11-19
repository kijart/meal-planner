import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { addDays, currentWeekStart, todayIn } from '../../src/lib/core/dates';
import { weekHeading } from '../../src/lib/ui/labels';
import { DEFAULT_CONFIG } from '../../src/lib/core/types';

const MOCK = 'http://localhost:9926';

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
});

const LENTEJAS = 'bcc6d2de-2d68-4bb7-a365-88636ad74bf4'; // freezable, has toddler notes
const HUMMUS = '9d6311ac-cc25-4694-ab35-f2a27fa5fb66'; // has the "Sal y comino al gusto" free-text ingredient twice
const TOGGLE = 'Cocinar doble para congelar';

const CURRENT_WEEK = currentWeekStart(todayIn('Europe/Madrid'), 0);

async function seedWeek(request: APIRequestContext, weeks = true) {
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/sessions');
	const weekStart = CURRENT_WEEK;
	const recipe = (day: number, meal: string, recipeId: string) => ({
		slot: { day, meal },
		kind: 'recipe',
		recipeId,
		quotaTag: 'legumbre',
		pinned: false,
		freezerItemId: null
	});
	const plan = {
		weekStart,
		slots: [recipe(0, 'lunch', LENTEJAS), recipe(0, 'dinner', HUMMUS)],
		unmet: []
	};
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	db.prepare('DELETE FROM weeks').run();
	if (weeks) {
		db.prepare(
			`INSERT INTO weeks (week_start, plan_json, cook_double_json, mealie_json, confirmed_at)
		 VALUES (?, ?, '[]', NULL, NULL)`
		).run(weekStart, JSON.stringify(plan));
	}
	db.close();
}

test('the Sunday section lists dishes with their chips', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo \d\d\/\d\d$/ });
	await expect(sunday.getByRole('heading', { name: 'Qué cocinar' })).toBeVisible();
	await expect(sunday.locator('.name')).toHaveText([
		'Lentejas estofadas',
		'Hummus con verduras asadas'
	]);
	await expect(sunday.locator('.portions').first()).toHaveText(/^[\d,]+ raciones$/);
	await expect(sunday.locator('.baby')).toHaveText(/Para el bebé:\s*Triturar un poco para la bebé/);
	await expect(sunday.getByRole('heading', { name: 'Ingredientes' })).toBeVisible();
	await expect(sunday.getByRole('checkbox', { name: /lentejas/ })).toBeVisible();
});

test('ingredients are grouped by dish with readable quantities', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const panel = page.getByRole('region', { name: /^Domingo/ }).locator('.ingredients');
	await expect(panel.getByRole('heading', { name: 'Lentejas estofadas' })).toBeVisible();
	await expect(panel.getByRole('heading', { name: 'Hummus con verduras asadas' })).toBeVisible();
	expect(await panel.getByRole('checkbox').count()).toBeGreaterThan(3);
	await expect(panel.locator('label').filter({ hasText: /\d,\d\d/ })).toHaveCount(0);
});

test('more than one piece uses the plural name from Mealie', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo/ });
	const lentejas = sunday.locator('.ingredients .dish').filter({
		has: page.getByRole('heading', { name: 'Lentejas estofadas' })
	});
	await expect(lentejas.getByRole('checkbox', { name: '1 cebolla', exact: true })).toHaveCount(1);
	await sunday.getByRole('switch', { name: /Lentejas/ }).click();
	await expect(lentejas.getByRole('checkbox', { name: '2 cebollas', exact: true })).toHaveCount(1);
});

test('ticking ingredients updates the counter', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const panel = page.getByRole('region', { name: /^Domingo/ }).locator('.ingredients');
	const total = await panel.getByRole('checkbox').count();
	await expect(panel.locator('.count')).toHaveText(`0 de ${total} en casa`);
	await panel.getByRole('checkbox').first().check();
	await expect(panel.locator('.count')).toHaveText(`1 de ${total} en casa`);
});

test('the counter starts again after changing week', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const panel = page.getByRole('region', { name: /^Domingo/ }).locator('.ingredients');
	const total = await panel.getByRole('checkbox').count();
	await panel.getByRole('checkbox').first().check();
	await expect(panel.locator('.count')).toHaveText(`1 de ${total} en casa`);
	await page.getByRole('link', { name: 'Semana siguiente' }).click();
	await page.getByRole('link', { name: 'Semana anterior' }).click();
	await expect(panel.locator('.count')).toHaveText(`0 de ${total} en casa`);
	await expect(panel.getByRole('checkbox').first()).not.toBeChecked();
});

test('phones show one tab at a time', async ({ page, request }) => {
	await seedWeek(request);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo/ });
	await expect(sunday.locator('.name').first()).toBeVisible();
	await expect(sunday.locator('.ingredients')).toBeHidden();
	await sunday.getByRole('radio', { name: 'Ingredientes' }).check();
	await expect(sunday.locator('.ingredients')).toBeVisible();
	await expect(sunday.locator('.name').first()).toBeHidden();
	// The chosen tab is marked by a line, not only by a slightly lighter background.
	const line = (name: string) =>
		sunday
			.locator('.tabs label', { hasText: name })
			.evaluate((l) => getComputedStyle(l).borderBottomColor);
	expect(await line('Qué cocinar')).toBe('rgba(0, 0, 0, 0)');
	expect(await line('Ingredientes')).toBe('rgb(31, 107, 69)');
});

test('the session heading and tabs stay at the top while scrolling', async ({ page, request }) => {
	await seedWeek(request);
	await page.setViewportSize({ width: 390, height: 500 });
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo/ });
	await sunday.getByRole('radio', { name: 'Ingredientes' }).check();
	await sunday.getByRole('checkbox').last().scrollIntoViewIfNeeded();
	expect((await sunday.boundingBox())!.y).toBeLessThan(-100);
	const heading = await sunday.getByRole('heading', { level: 2 }).boundingBox();
	expect(heading!.y).toBeGreaterThanOrEqual(0);
	expect(heading!.y).toBeLessThan(20);
	await expect(sunday.getByRole('radio', { name: 'Qué cocinar' })).toBeInViewport();
	// A box hidden behind the sticky heading scrolls clear of it when it gets keyboard focus.
	const headBottom = await sunday
		.locator('.tabs')
		.evaluate((tabs) => tabs.getBoundingClientRect().bottom);
	const boxes = sunday.getByRole('checkbox');
	const tops = await boxes.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top));
	const hidden = tops.findIndex((top) => top > 0 && top < headBottom);
	expect(hidden).toBeGreaterThan(-1);
	await boxes.nth(hidden + 1).focus();
	await page.keyboard.press('Shift+Tab');
	await expect(boxes.nth(hidden)).toBeFocused();
	const top = await boxes.nth(hidden).evaluate((b) => b.getBoundingClientRect().top);
	expect(top).toBeGreaterThanOrEqual(headBottom - 1);
});

test('baby notes disappear when "Aptas para bebé" is off', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	await expect(page.getByText(/^Para el bebé:/).first()).toBeVisible();
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	try {
		db.prepare('DELETE FROM config').run();
		db.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(
			JSON.stringify({ ...DEFAULT_CONFIG, requirements: [] })
		);
		await page.goto('/sessions', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Qué cocinar' }).first()).toBeVisible();
		await expect(page.getByText(/^Para el bebé:/)).toHaveCount(0);
	} finally {
		db.prepare('DELETE FROM config').run();
		db.close();
	}
});

test('an ingredient checkbox can be ticked', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const box = page.getByRole('checkbox').first();
	await box.check();
	await expect(box).toBeChecked();
	const label = await page.locator('label', { has: box }).first().boundingBox();
	expect(label!.height).toBeGreaterThanOrEqual(44);
});

test('toggling "Cocinar doble" changes the portions', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const li = page.locator(`[data-recipe="${LENTEJAS}"]`);
	await expect(page.locator(`[data-recipe="${HUMMUS}"]`).getByRole('switch')).toHaveCount(0);
	const before = await li.locator('.portions').textContent();
	const button = li.getByRole('switch');
	await expect(button).toHaveAccessibleName(new RegExp(`^${TOGGLE}\\s*: Lentejas estofadas$`));
	await expect(button).toHaveAttribute('aria-checked', 'false');
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await button.click();
	await reloaded;
	await expect(button).toHaveAttribute('aria-checked', 'true');
	await expect(button).toHaveAccessibleName(new RegExp(`^${TOGGLE}\\s*: Lentejas estofadas$`));
	await expect(li.locator('.portions')).not.toHaveText(before!);
});

test('toggling "Cocinar doble" on a confirmed week shows the unconfirmed notice', async ({
	page,
	request
}) => {
	await seedWeek(request);
	await page.goto('/week', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');

	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const notice = page.getByText('Borrador sin confirmar: confirma la semana en Semana');
	await expect(notice).toHaveCount(0);
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await page.locator(`[data-recipe="${LENTEJAS}"]`).getByRole('switch').click();
	await reloaded;
	await expect(notice).toBeVisible();
	await expect(notice.getByRole('link', { name: 'Semana' })).toHaveAttribute(
		'href',
		`/week?week=${CURRENT_WEEK}`
	);
});

test('unparsed ingredients appear inside their dish', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const hummus = page.locator('.ingredients .dish').filter({
		has: page.getByRole('heading', { name: 'Hummus con verduras asadas' })
	});
	// Listed twice on purpose: identical lines must not break the page (duplicate keys).
	await expect(hummus.getByRole('checkbox', { name: 'Sal y comino al gusto' })).toHaveCount(2);
});

test('without a week the empty state links to /week', async ({ page, request }) => {
	await seedWeek(request, false);
	await page.goto('/sessions');
	await expect(page.getByText('Aún no hay plan para esta semana')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Ir a Semana' })).toHaveAttribute(
		'href',
		`/week?week=${CURRENT_WEEK}`
	);
});

test('previous and next week links change the week shown', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const week = page.locator('p.week');
	await expect(week).toHaveText(weekHeading(CURRENT_WEEK));
	await page.getByRole('link', { name: 'Semana siguiente' }).click();
	const next = addDays(CURRENT_WEEK, 7);
	await expect(week).toHaveText(weekHeading(next));
	await expect(page).toHaveURL(new RegExp(`week=${next}$`));
	await expect(page.locator('section')).toHaveCount(0);
	await expect(page.getByText(/^Aún no hay plan para la semana del/)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Ir a Semana' })).toHaveAttribute(
		'href',
		`/week?week=${next}`
	);
	await page.getByRole('link', { name: 'Semana anterior' }).click();
	await expect(week).toHaveText(weekHeading(CURRENT_WEEK));
	await expect(page.getByRole('region', { name: /^Domingo/ })).toBeVisible();
});

test('an unauthorized Mealie shows the banner with status 200', async ({ page, request }) => {
	await seedWeek(request);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/sessions');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	await expect(page.locator('section')).toHaveCount(0);
});

test('on desktop each session shows dishes and ingredients side by side', async ({
	page,
	request
}) => {
	await seedWeek(request);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo/ });
	await expect(sunday.getByRole('radio')).toHaveCount(0);
	const cook = await sunday.locator('.cook').boundingBox();
	const ingredients = await sunday.locator('.ingredients').boundingBox();
	expect(Math.abs(cook!.y - ingredients!.y)).toBeLessThan(2);
	expect(ingredients!.x).toBeGreaterThan(cook!.x + cook!.width - 2);
});

test('the cook-double button shows a spinner while saving', async ({ page, request }) => {
	await seedWeek(request);
	await page.route('**/sessions?/cookDouble*', (r) => setTimeout(() => r.continue(), 800));
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const button = page.locator(`[data-recipe="${LENTEJAS}"]`).getByRole('switch');
	await button.click();
	await expect(button).toBeDisabled();
	await expect(button.locator('.spinner')).toBeVisible();
	await expect(button).toBeEnabled();
	await expect(button.locator('.spinner')).toHaveCount(0);
});

test('has no axe violations with a week', async ({ page, request }) => {
	await seedWeek(request);
	for (const colorScheme of ['light', 'dark'] as const) {
		for (const width of [390, 1280]) {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/sessions', { waitUntil: 'networkidle' });
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		}
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

	test('both tabs work without JavaScript', async ({ page, request }) => {
		await seedWeek(request);
		await page.goto('/sessions');
		const sunday = page.getByRole('region', { name: /^Domingo/ });
		await sunday.getByRole('radio', { name: 'Ingredientes' }).check();
		const box = sunday.locator('.ingredients').getByRole('checkbox').first();
		await expect(box).toBeVisible();
		await box.check();
		await expect(box).toBeChecked();
	});
});

test('a week from before changing the main day says so', async ({ page, request }) => {
	await seedWeek(request);
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	try {
		db.prepare('DELETE FROM config').run();
		db.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(
			JSON.stringify({ ...DEFAULT_CONFIG, mainSessionDay: 6, secondSessionDay: 2 })
		);
		await page.goto(`/sessions?week=${CURRENT_WEEK}`, { waitUntil: 'networkidle' });
		await expect(
			page.getByText(
				'Esta semana empieza el domingo, de antes de cambiar el día de la sesión principal.'
			)
		).toBeVisible();
	} finally {
		db.prepare('DELETE FROM config').run();
		db.close();
	}
});
