import AxeBuilder from '@axe-core/playwright';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { SPANISH, storeConfig } from './config-db';

const PASSWORD = 'test-password';
const WEEK = '2026-11-15';

const passwordField = (page: Page) => page.getByLabel('Contraseña', { exact: true });
const remember = (page: Page) => page.getByLabel('Recordarme en este dispositivo');

async function logIn(page: Page, password = PASSWORD) {
	await passwordField(page).fill(password);
	await page.getByRole('button', { name: 'Entrar' }).click();
}

const openSession = (page: Page) =>
	page.locator('summary', { hasText: 'Cerrar sesión aquí o en los demás dispositivos' }).click();

const sessionCookie = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === 'planner_session');

test('a page asks for the password and then opens the page asked for', async ({ page }) => {
	await page.goto(`/sessions?week=${WEEK}`);
	await expect(page).toHaveURL(/\/login\?next=/);
	await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);
	await logIn(page);
	await expect(page).toHaveURL(new RegExp(`/sessions\\?week=${WEEK}$`));
});

test('a wrong password shows an error and keeps focus on the field', async ({ page }) => {
	await page.goto('/week');
	await logIn(page, 'nope');
	await expect(page.getByRole('alert')).toContainText('Contraseña incorrecta');
	await expect(passwordField(page)).toBeFocused();
	await expect(page).toHaveURL(/\/login/);
});

test('"Recordarme" keeps the session for months, otherwise until the browser closes', async ({
	page
}) => {
	await page.goto('/login');
	await expect(remember(page)).toBeChecked();
	await logIn(page);
	await expect(page).toHaveURL(/\/week$/);
	const remembered = await sessionCookie(page);
	expect(remembered?.httpOnly).toBe(true);
	expect(remembered!.expires).toBeGreaterThan(Date.now() / 1000 + 179 * 24 * 3600);

	await page.context().clearCookies();
	await page.goto('/login');
	await remember(page).uncheck();
	await logIn(page);
	await expect(page).toHaveURL(/\/week$/);
	expect((await sessionCookie(page))?.expires).toBe(-1);
});

test('logging out from Ajustes asks for the password again', async ({ page }) => {
	await page.goto('/settings');
	await logIn(page);
	await expect(page).toHaveURL(/\/settings$/);
	await openSession(page);
	await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
	await expect(page).toHaveURL(/\/login/);
	await page.goto('/week');
	await expect(page).toHaveURL(/\/login\?next=/);
});

test('on the home network over plain http, the session cookie is never marked secure', async ({
	request
}) => {
	const headers = { host: '192.168.1.10:4174', origin: 'http://192.168.1.10:4174' };
	const login = await request.post('/login?/login', {
		headers,
		form: { next: '/week', password: PASSWORD, remember: 'on' },
		maxRedirects: 0
	});
	const setLogin = login.headers()['set-cookie'] ?? '';
	expect(setLogin).toMatch(/^planner_session=/);
	expect(setLogin).not.toMatch(/;\s*Secure/i);

	const logout = await request.post('/login?/logout', { headers, form: {}, maxRedirects: 0 });
	const setLogout = logout.headers()['set-cookie'] ?? '';
	expect(setLogout).toMatch(/^planner_session=;/);
	expect(setLogout).not.toMatch(/;\s*Secure/i);
});

test('the health check is public and nothing else leaks without a session', async ({ request }) => {
	const health = await request.get('/health');
	expect(health.status()).toBe(200);
	expect(await health.text()).toBe('ok');

	const exported = await request.get('/settings/export');
	expect(exported.url()).toContain('/login');
	expect(await exported.text()).not.toContain('"members"');

	const data = await request.get('/week/__data.json');
	expect(await data.text()).not.toContain('recipesById');

	const generated = await request.post(`/week?/generate&week=${WEEK}`, {
		headers: { origin: 'http://localhost:4174', 'x-sveltekit-action': 'true' },
		form: {}
	});
	expect(await generated.text()).not.toContain('"type":"success"');
});

test('the login page is accessible and password-manager friendly', async ({ page }) => {
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto('/login');
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
	await expect(passwordField(page)).toHaveAttribute('autocomplete', 'current-password');
	const username = page.locator('input[autocomplete="username"]');
	await expect(username).toHaveValue('planner');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('logging in works', async ({ page }) => {
		await page.goto('/freezer');
		await logIn(page);
		await expect(page).toHaveURL(/\/freezer$/);
	});
});

async function signOutOthers(javaScriptEnabled: boolean, browser: Browser) {
	const here = await browser.newContext({ javaScriptEnabled });
	const other = await browser.newContext();
	try {
		const page = await here.newPage();
		await page.goto('/settings');
		await logIn(page);
		await expect(page).toHaveURL(/\/settings$/);
		const before = await sessionCookie(page);
		const otherPage = await other.newPage();
		await otherPage.goto('/week');
		await logIn(otherPage);
		await expect(otherPage).toHaveURL(/\/week$/);

		await openSession(page);
		await expect(
			page.getByRole('button', { name: 'Cerrar sesión en los demás dispositivos' })
		).toHaveAccessibleDescription('Este dispositivo sigue dentro.');
		await page.getByRole('button', { name: 'Cerrar sesión en los demás dispositivos' }).click();
		await expect(page.getByRole('status')).toHaveText('Sesión cerrada en los demás dispositivos');
		await expect(page.locator('[data-toast]')).toContainText(
			'Sesión cerrada en los demás dispositivos'
		);
		await expect(page).toHaveURL(/\/settings/);
		const after = await sessionCookie(page);
		expect(after?.value).not.toBe(before?.value);
		expect(Math.abs(after!.expires - before!.expires)).toBeLessThan(5);

		await page.goto('/week');
		await expect(page).toHaveURL(/\/week$/);
		await otherPage.goto('/week');
		await expect(otherPage).toHaveURL(/\/login\?next=/);
	} finally {
		await here.close();
		await other.close();
	}
}

test('signing out on every other device keeps this one signed in', async ({ browser }) => {
	await signOutOthers(true, browser);
});

test('signing out on every other device works without JavaScript', async ({ browser }) => {
	await signOutOthers(false, browser);
});

test('the Session section is accessible', async ({ page }) => {
	await page.goto('/settings');
	await logIn(page);
	await openSession(page);
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
});

// Last: it blocks this client address on the test server for ten minutes.
test('too many wrong passwords block further attempts', async ({ page }) => {
	await page.goto('/login');
	for (let i = 0; i < 5; i++) {
		await logIn(page, `wrong-${i}`);
		await expect(passwordField(page)).toHaveValue('');
	}
	await logIn(page);
	await expect(page.getByRole('alert')).toContainText('Demasiados intentos. Espera unos minutos.');
	await expect(page).toHaveURL(/\/login/);
});

test('the login page speaks the household language', async ({ page }) => {
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_AUTH_DATA_DIR!, 'planner.db'));
	storeConfig(db, { ...SPANISH, language: 'en' });
	try {
		await page.goto('/week');
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
		await page.getByLabel('Password', { exact: true }).fill('nope');
		await page.getByRole('button', { name: 'Sign in' }).click();
		// Earlier tests may have used up the attempts: either message must be in English.
		await expect(page.getByRole('alert')).toContainText(/Wrong password|Too many attempts/);
	} finally {
		storeConfig(db);
		db.close();
	}
});
