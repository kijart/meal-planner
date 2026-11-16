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

const CURRENT_WEEK = currentWeekStart(todayIn('Europe/Madrid'));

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

test('the Sunday section lists dishes and ingredients', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sunday = page.getByRole('region', { name: /^Domingo \d\d\/\d\d$/ });
	await expect(sunday.getByRole('heading', { name: 'Qué cocinar' })).toBeVisible();
	await expect(sunday.locator('.name')).toHaveText([
		'Lentejas estofadas',
		'Hummus con verduras asadas'
	]);
	await expect(sunday.locator('.portions').first()).toHaveText(/^[\d,]+ raciones$/);
	await expect(sunday.getByText('Para el bebé: Triturar un poco para la bebé')).toBeVisible();
	await expect(sunday.getByRole('group', { name: 'Ingredientes' })).toBeVisible();
	await expect(sunday.getByRole('checkbox', { name: /lentejas/ })).toBeVisible();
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
	await expect(page.locator(`[data-recipe="${HUMMUS}"]`).getByRole('button')).toHaveCount(0);
	const before = await li.locator('.portions').textContent();
	const button = li.getByRole('button');
	await expect(button).toHaveAccessibleName(new RegExp(`^${TOGGLE}\\s*: Lentejas estofadas$`));
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await button.click();
	await reloaded;
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	await expect(button).toHaveAccessibleName(/^Se cocinará doble\s*: Lentejas estofadas$/);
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
	await page.locator(`[data-recipe="${LENTEJAS}"]`).getByRole('button').click();
	await reloaded;
	await expect(notice).toBeVisible();
	await expect(notice.getByRole('link', { name: 'Semana' })).toHaveAttribute(
		'href',
		`/week?week=${CURRENT_WEEK}`
	);
});

test('unparsed ingredients appear under "Revisar a mano"', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const heading = page.getByRole('heading', { name: 'Revisar a mano' });
	await expect(heading).toHaveCount(1);
	// Listed twice on purpose: identical lines must not break the page (duplicate keys).
	await expect(heading.locator('xpath=following-sibling::ul[1]/li')).toHaveText([
		'Sal y comino al gusto (Hummus con verduras asadas)',
		'Sal y comino al gusto (Hummus con verduras asadas)'
	]);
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

test('sessions sit side by side on desktop and stack on phones', async ({ page, request }) => {
	await seedWeek(request);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	const row = db.prepare('SELECT plan_json FROM weeks').get() as { plan_json: string };
	const plan = JSON.parse(row.plan_json);
	plan.slots[1].slot.day = 5;
	db.prepare('UPDATE weeks SET plan_json = ?').run(JSON.stringify(plan));
	db.close();
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const sections = page.locator('section');
	await expect(sections).toHaveCount(2);
	const a = await sections.nth(0).boundingBox();
	const b = await sections.nth(1).boundingBox();
	expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
	expect(b!.x).toBeGreaterThan(a!.x + a!.width - 2);
	await page.setViewportSize({ width: 390, height: 844 });
	const a2 = await sections.nth(0).boundingBox();
	const b2 = await sections.nth(1).boundingBox();
	expect(b2!.y).toBeGreaterThan(a2!.y + a2!.height - 2);
});

test('the cook-double button shows a spinner while saving', async ({ page, request }) => {
	await seedWeek(request);
	await page.route('**/sessions?/cookDouble*', (r) => setTimeout(() => r.continue(), 800));
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const button = page.locator(`[data-recipe="${LENTEJAS}"]`).getByRole('button');
	await button.click();
	await expect(button).toBeDisabled();
	await expect(button.locator('.spinner')).toBeVisible();
	await expect(button).toBeEnabled();
	await expect(button.locator('.spinner')).toHaveCount(0);
});

test('has no axe violations with a week', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sessions', { waitUntil: 'networkidle' });
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});
