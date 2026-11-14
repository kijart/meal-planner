import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { addDays, currentWeekStart, todayIn } from '../../src/lib/core/dates';
import { weekHeading } from '../../src/lib/ui/labels';

const MOCK = 'http://localhost:9926';

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
});

const LENTEJAS = 'bcc6d2de-2d68-4bb7-a365-88636ad74bf4'; // freezable, has toddler notes
const HUMMUS = '9d6311ac-cc25-4694-ab35-f2a27fa5fb66'; // has the "Sal y comino al gusto" free-text ingredient twice
const TOGGLE = 'Cocinar doble para congelar';

const CURRENT_WEEK = currentWeekStart(todayIn('Europe/Madrid'));

/** Stores a deterministic draft for the current week straight in the shared e2e database. */
async function seedWeek(request: APIRequestContext, weeks = true) {
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/sesiones');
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
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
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

test('an ingredient checkbox can be ticked', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const box = page.getByRole('checkbox').first();
	await box.check();
	await expect(box).toBeChecked();
});

test('toggling "Cocinar doble" changes the portions', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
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
	await page.goto('/semana', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Confirmar semana' }).click();
	await expect(page.getByRole('status')).toHaveText('Semana guardada en Mealie');

	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const notice = page.getByText('Borrador sin confirmar: confirma la semana en Semana');
	await expect(notice).toHaveCount(0);
	const reloaded = page.waitForResponse((r) => r.url().includes('__data.json'));
	await page.locator(`[data-recipe="${LENTEJAS}"]`).getByRole('button').click();
	await reloaded;
	await expect(notice).toBeVisible();
	await expect(notice.getByRole('link', { name: 'Semana' })).toHaveAttribute(
		'href',
		`/semana?semana=${CURRENT_WEEK}`
	);
});

test('unparsed ingredients appear under "Revisar a mano"', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const heading = page.getByRole('heading', { name: 'Revisar a mano' });
	await expect(heading).toHaveCount(1);
	// Listed twice on purpose: identical lines must not break the page (duplicate keys).
	await expect(heading.locator('xpath=following-sibling::ul[1]/li')).toHaveText([
		'Sal y comino al gusto (Hummus con verduras asadas)',
		'Sal y comino al gusto (Hummus con verduras asadas)'
	]);
});

test('without a week the empty state links to /semana', async ({ page, request }) => {
	await seedWeek(request, false);
	await page.goto('/sesiones');
	await expect(page.getByText('Aún no hay plan para esta semana')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Ir a Semana' })).toHaveAttribute(
		'href',
		`/semana?semana=${CURRENT_WEEK}`
	);
});

test('previous and next week links change the week shown', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const week = page.locator('p.week');
	await expect(week).toHaveText(weekHeading(CURRENT_WEEK));
	await page.getByRole('link', { name: 'Semana siguiente' }).click();
	const next = addDays(CURRENT_WEEK, 7);
	await expect(week).toHaveText(weekHeading(next));
	await expect(page).toHaveURL(new RegExp(`semana=${next}$`));
	await expect(page.locator('section')).toHaveCount(0);
	await expect(page.getByText(/^Aún no hay plan para la semana del/)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Ir a Semana' })).toHaveAttribute(
		'href',
		`/semana?semana=${next}`
	);
	await page.getByRole('link', { name: 'Semana anterior' }).click();
	await expect(week).toHaveText(weekHeading(CURRENT_WEEK));
	await expect(page.getByRole('region', { name: /^Domingo/ })).toBeVisible();
});

test('an unauthorized Mealie shows the banner with status 200', async ({ page, request }) => {
	await seedWeek(request);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/sesiones');
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	await expect(page.locator('section')).toHaveCount(0);
});

test('has no axe violations with a week', async ({ page, request }) => {
	await seedWeek(request);
	await page.goto('/sesiones', { waitUntil: 'networkidle' });
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});
