import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { addDays, addMonths, todayIn } from '../../src/lib/core/dates';

const MOCK = 'http://localhost:9926';
const TODAY = todayIn('Europe/Madrid');
const dmy = (d: string) => d.split('-').reverse().join('/');

/** Empties the freezer and optionally seeds items, straight in the shared e2e database. */
async function seedFreezer(
	request: APIRequestContext,
	items: { name: string; portions: number; bestBefore: string; reservedWeek?: string }[] = []
) {
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/congelador');
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	db.prepare('DELETE FROM freezer_items').run();
	for (const i of items) {
		db.prepare(
			`INSERT INTO freezer_items (recipe_id, recipe_name, portions, frozen_on, best_before,
			   reserved_week, reserved_day, reserved_meal)
			 VALUES ('', ?, ?, ?, ?, ?, ?, ?)`
		).run(
			i.name,
			i.portions,
			TODAY,
			i.bestBefore,
			i.reservedWeek ?? null,
			i.reservedWeek ? 1 : null,
			i.reservedWeek ? 'dinner' : null
		);
	}
	db.close();
}

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
	await seedFreezer(request);
});

test('adds a Mealie recipe with best-before = frozenOn + freezer months (4)', async ({ page }) => {
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	await page.getByLabel('Plato').selectOption({ label: 'Alubias blancas con verduras' });
	await page.getByLabel('Raciones').fill('3.1');
	await page.getByLabel(/^Congelado el/).fill('2026-01-31');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const row = page.getByRole('row', { name: /Alubias blancas con verduras/ });
	await expect(row).toBeVisible();
	await expect(row.getByRole('spinbutton')).toHaveValue('3.1');
	await expect(row).toContainText('31/01/2026');
	await expect(row).toContainText(dmy(addMonths('2026-01-31', 4)));
	await expect(row).toContainText('—');
});

test('editing portions to 0 removes the item', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	const row = page.getByRole('row', { name: /Crema/ });
	await row.getByRole('spinbutton').fill('0');
	await row.getByRole('button', { name: /^Guardar/ }).click();
	await expect(page.getByRole('row', { name: /Crema/ })).toHaveCount(0);
});

test('negative portions show an inline error linked to the field', async ({ page }) => {
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	await page.getByLabel('Plato').selectOption({ label: 'Alubias blancas con verduras' });
	await page.getByLabel('Raciones').fill('-2');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const input = page.getByLabel('Raciones');
	await expect(input).toHaveAttribute('aria-invalid', 'true');
	const error = page.getByText('Las raciones no pueden ser negativas');
	await expect(error).toBeVisible();
	await expect(input).toHaveAttribute('aria-describedby', (await error.getAttribute('id'))!);
});

test('a missing dish shows "Indica el plato"', async ({ page }) => {
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	await page.getByLabel('Raciones').fill('2');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	await expect(page.getByText('Indica el plato')).toBeVisible();
});

test('works with an unauthorized Mealie using a free-text dish', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/congelador', { waitUntil: 'networkidle' });
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	await expect(page.locator('select')).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Plato' }).fill('Boloñesa de lentejas');
	await page.getByLabel('Raciones').fill('3.1');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const row = page.getByRole('row', { name: /Boloñesa de lentejas/ });
	await expect(row).toContainText(dmy(TODAY));
	await expect(row).toContainText(dmy(addMonths(TODAY, 3)));
});

test('removal asks for confirmation in place and can be cancelled', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	const row = page.getByRole('row', { name: /Crema/ });
	await row.getByRole('button', { name: /^Quitar/ }).click();
	await expect(row.getByRole('button', { name: /^Confirmar/ })).toBeFocused();
	await row.getByRole('button', { name: /^Cancelar/ }).click();
	await expect(row.getByRole('button', { name: /^Quitar/ })).toBeFocused();
	await row.getByRole('button', { name: /^Quitar/ }).click();
	await row.getByRole('button', { name: /^Confirmar/ }).click();
	await expect(page.getByRole('row', { name: /Crema/ })).toHaveCount(0);
});

test('shows "Caduca pronto" and the reservation text', async ({ page, request }) => {
	const week = addDays(TODAY, 7);
	await seedFreezer(request, [
		{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) },
		{ name: 'Guiso', portions: 2, bestBefore: addMonths(TODAY, 3), reservedWeek: week }
	]);
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	await expect(page.getByRole('row', { name: /Sopa/ })).toContainText('Caduca pronto');
	const guiso = page.getByRole('row', { name: /Guiso/ });
	await expect(guiso).not.toContainText('Caduca pronto');
	const [, m, d] = week.split('-');
	await expect(guiso).toContainText(`Semana del ${d}/${m} · Cena del lunes`);
});

test('has no axe violations', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) }]);
	await page.goto('/congelador', { waitUntil: 'networkidle' });
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});
