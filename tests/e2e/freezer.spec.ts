import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { addDays, addMonths, currentWeekStart, todayIn } from '../../src/lib/core/dates';
import { labelsFor } from '../../src/lib/ui/labels';

const { shortDateText } = labelsFor('es');

const MOCK = 'http://localhost:9926';
const TODAY = todayIn('Europe/Madrid');
const short = (d: string) => shortDateText(d, TODAY);
const item = (page: Page, name: string) => page.locator('[data-item]').filter({ hasText: name });
const portionsField = (page: Page) => page.getByLabel('Raciones', { exact: true });

async function openAdd(page: Page) {
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await page.getByText('Añadir al congelador').click();
}

async function seedFreezer(
	request: APIRequestContext,
	items: { name: string; portions: number; bestBefore: string; reservedWeek?: string }[] = []
) {
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/freezer');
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

test('the inventory comes first and the add form is collapsed', async ({ page, request }) => {
	await seedFreezer(request, [
		{ name: 'Guiso', portions: 2, bestBefore: addMonths(TODAY, 3) },
		{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) }
	]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await expect(page.locator('.summary')).toHaveText('2 platos · 3,5 raciones');
	await expect(page.locator('[data-item] .dish-name')).toHaveText(['Sopa', 'Guiso']);
	await expect(portionsField(page)).toBeHidden();
	await page.getByText('Añadir al congelador').click();
	await expect(portionsField(page)).toBeVisible();
});

test('adds a Mealie recipe with best-before = frozenOn + freezer months (4)', async ({ page }) => {
	await openAdd(page);
	await page.getByLabel('Plato').selectOption({ label: 'Alubias blancas con verduras' });
	await portionsField(page).fill('3.1');
	await page.getByLabel(/^Congelado el/).fill('2026-01-31');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const row = item(page, 'Alubias blancas con verduras');
	await expect(row).toBeVisible();
	await expect(row.getByRole('spinbutton')).toHaveValue('3.1');
	await expect(row).toContainText(`Congelado ${short('2026-01-31')}`);
	// Already past today, so the chip reads "Caduca pronto" rather than "Hasta".
	await expect(row).toContainText(short(addMonths('2026-01-31', 4)));
	await expect(row).not.toContainText('Reservado');
});

test('+ and − change portions and persist', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const row = item(page, 'Crema');
	await row.getByRole('button', { name: 'Añadir una ración de Crema' }).click();
	await expect(row.getByRole('spinbutton')).toHaveValue('3');
	await row.getByRole('button', { name: 'Quitar una ración de Crema' }).click();
	await row.getByRole('button', { name: 'Quitar una ración de Crema' }).click();
	await expect(row.getByRole('spinbutton')).toHaveValue('1');
	await page.reload({ waitUntil: 'networkidle' });
	await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('1');
});

test('− removes an item with one portion left', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 1, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await item(page, 'Crema').getByRole('button', { name: 'Quitar una ración de Crema' }).click();
	await expect(item(page, 'Crema')).toHaveCount(0);
	await expect(page.getByText('El congelador está vacío')).toBeVisible();
});

test('the new portions are announced after − and ＋', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const row = item(page, 'Crema');
	await row.getByRole('button', { name: 'Añadir una ración de Crema' }).click();
	await expect(page.getByRole('status')).toHaveText('Crema: 3 raciones');
	await expect(page.locator('[data-toast]')).toHaveCount(0);
	await row.getByRole('button', { name: 'Quitar una ración de Crema' }).click();
	await row.getByRole('button', { name: 'Quitar una ración de Crema' }).click();
	await expect(page.getByRole('status')).toHaveText('Crema: 1 ración');
});

test('when − removes an item, focus moves to the next one and the removal is announced', async ({
	page,
	request
}) => {
	await seedFreezer(request, [
		{ name: 'Sopa', portions: 1, bestBefore: addDays(TODAY, 20) },
		{ name: 'Guiso', portions: 2, bestBefore: addMonths(TODAY, 3) }
	]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await item(page, 'Sopa').getByRole('button', { name: 'Quitar una ración de Sopa' }).focus();
	await page.keyboard.press('Enter');
	await expect(item(page, 'Sopa')).toHaveCount(0);
	await expect(page.getByRole('status')).toHaveText('Sopa: ya no queda en el congelador');
	await expect(page.locator('[data-toast]')).toHaveText('Sopa: ya no queda en el congelador');
	await expect(
		item(page, 'Guiso').getByRole('button', { name: 'Quitar una ración de Guiso' })
	).toBeFocused();
});

test('when − removes the last item, focus moves to the add form', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 1, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await item(page, 'Crema').getByRole('button', { name: 'Quitar una ración de Crema' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByText('El congelador está vacío')).toBeVisible();
	await expect(page.getByText('Añadir al congelador')).toBeFocused();
});

test('typing portions saves them, and 0 removes the item', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const field = item(page, 'Crema').getByRole('spinbutton');
	await field.fill('3.1');
	await field.press('Enter');
	await page.reload({ waitUntil: 'networkidle' });
	await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('3.1');
	await item(page, 'Crema').getByRole('spinbutton').fill('0');
	await item(page, 'Crema').getByRole('spinbutton').press('Enter');
	await expect(item(page, 'Crema')).toHaveCount(0);
});

test('negative portions show an inline error linked to the field', async ({ page }) => {
	await openAdd(page);
	await page.getByLabel('Plato').selectOption({ label: 'Alubias blancas con verduras' });
	await portionsField(page).fill('-2');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const input = portionsField(page);
	await expect(input).toHaveAttribute('aria-invalid', 'true');
	const error = page.getByText('Las raciones no pueden ser negativas');
	await expect(error).toBeVisible();
	await expect(input).toHaveAttribute('aria-describedby', (await error.getAttribute('id'))!);
});

test('a missing dish shows "Indica el plato"', async ({ page }) => {
	await openAdd(page);
	await portionsField(page).fill('2');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	await expect(page.getByText('Indica el plato')).toBeVisible();
});

test('works with an unauthorized Mealie using a free-text dish', async ({ page, request }) => {
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	const res = await page.goto('/freezer', { waitUntil: 'networkidle' });
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	await page.getByText('Añadir al congelador').click();
	await expect(page.locator('select')).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Plato' }).fill('Boloñesa de lentejas');
	await portionsField(page).fill('3.1');
	await page.getByRole('button', { name: 'Añadir', exact: true }).click();
	const row = item(page, 'Boloñesa de lentejas');
	await expect(row).toContainText(`Congelado ${short(TODAY)}`);
	await expect(row).toContainText(`Hasta ${short(addMonths(TODAY, 3))}`);
});

test('removal asks for confirmation in place and can be cancelled', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const row = item(page, 'Crema');
	await row.getByRole('button', { name: 'Quitar Crema', exact: true }).click();
	await expect(row.getByRole('button', { name: /^Confirmar/ })).toBeFocused();
	await row.getByRole('button', { name: /^Cancelar/ }).click();
	await expect(row.getByRole('button', { name: 'Quitar Crema', exact: true })).toBeFocused();
	await row.getByRole('button', { name: 'Quitar Crema', exact: true }).click();
	await row.getByRole('button', { name: /^Confirmar/ }).click();
	await expect(item(page, 'Crema')).toHaveCount(0);
});

test('a failed remove returns focus to that item\'s "Quitar" button', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.route('**/freezer?/remove*', (r) =>
		r.fulfill({
			contentType: 'application/json',
			body: JSON.stringify({
				type: 'failure',
				status: 400,
				data: JSON.stringify([{ error: 1 }, 'Elemento no válido'])
			})
		})
	);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const row = item(page, 'Crema');
	await row.getByRole('button', { name: 'Quitar Crema', exact: true }).click();
	await row.getByRole('button', { name: /^Confirmar/ }).click();
	await expect(page.getByRole('alert')).toContainText('Elemento no válido');
	await expect(row.getByRole('button', { name: 'Quitar Crema', exact: true })).toBeFocused();
});

test('an item that expires soon shows the red chip, a reserved one its reservation', async ({
	page,
	request
}) => {
	const week = addDays(currentWeekStart(TODAY, 0), 7);
	await seedFreezer(request, [
		{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) },
		{ name: 'Guiso', portions: 2, bestBefore: addMonths(TODAY, 3), reservedWeek: week }
	]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	await expect(item(page, 'Sopa').locator('.chip.danger')).toHaveText(
		`Caduca pronto · ${short(addDays(TODAY, 10))}`
	);
	const guiso = item(page, 'Guiso');
	await expect(guiso).not.toContainText('Caduca pronto');
	const [, m, d] = week.split('-');
	await expect(guiso).toContainText(`Reservado · Semana del ${d}/${m} · Cena del lunes`);
});

test('has no axe violations', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) }]);
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto('/freezer', { waitUntil: 'networkidle' });
		await page.getByText('Añadir al congelador').click();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
});

test.describe('on a phone', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test('the add form fits the screen with long recipe names', async ({ page }) => {
		await openAdd(page);
		const dish = page.getByLabel('Plato');
		await dish.evaluate((select) => {
			const option = document.createElement('option');
			option.text = 'Guiso de garbanzos con espinacas, bacalao y huevo duro al estilo de la abuela';
			select.append(option);
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		const box = await dish.boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(390);
	});

	test('items are cards without horizontal scroll and keep the remove flow', async ({
		page,
		request
	}) => {
		await seedFreezer(request, [
			{
				name: 'Crema de calabacín con queso y nueces',
				portions: 2,
				bestBefore: addMonths(TODAY, 3)
			},
			{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) }
		]);
		await page.goto('/freezer', { waitUntil: 'networkidle' });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		const cards = page.locator('[data-item].card');
		await expect(cards).toHaveCount(2);
		const card = item(page, 'Crema de calabacín');
		await expect(card.getByRole('spinbutton')).toHaveValue('2');
		const remove = card.getByRole('button', {
			name: 'Quitar Crema de calabacín con queso y nueces',
			exact: true
		});
		await remove.click();
		await card.getByRole('button', { name: /^Confirmar/ }).click();
		await expect(cards).toHaveCount(1);
	});

	test('has no axe violations', async ({ page, request }) => {
		await seedFreezer(request, [{ name: 'Sopa', portions: 1.5, bestBefore: addDays(TODAY, 10) }]);
		await page.goto('/freezer', { waitUntil: 'networkidle' });
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
});

test('the add button shows a spinner while saving', async ({ page }) => {
	await page.route('**/freezer?/add*', (r) => setTimeout(() => r.continue(), 800));
	await openAdd(page);
	await page.getByLabel('Plato').selectOption({ label: 'Alubias blancas con verduras' });
	await portionsField(page).fill('3');
	const button = page.locator('.add').getByRole('button');
	await button.click();
	await expect(button).toBeDisabled();
	await expect(button).toContainText('Añadiendo…');
	await expect(button.locator('.spinner')).toBeVisible();
	await expect(button).toBeEnabled();
	await expect(button.locator('.spinner')).toHaveCount(0);
});

test('a stepper tap shows a busy state and ignores double taps', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	let steps = 0;
	await page.route('**/freezer?/step*', (r) => {
		steps++;
		setTimeout(() => r.continue(), 800);
	});
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const plus = item(page, 'Crema').getByRole('button', { name: 'Añadir una ración de Crema' });
	await plus.click();
	await expect(plus).toHaveAttribute('aria-disabled', 'true');
	await plus.click({ force: true });
	await expect(plus).toHaveAttribute('aria-disabled', 'false');
	expect(steps).toBe(1);
	await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('3');
});

test('keyboard focus stays on the stepper button after a tap', async ({ page, request }) => {
	await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
	await page.goto('/freezer', { waitUntil: 'networkidle' });
	const plus = item(page, 'Crema').getByRole('button', { name: 'Añadir una ración de Crema' });
	await plus.focus();
	await page.keyboard.press('Enter');
	await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('3');
	await expect(plus).toBeFocused();
	expect(
		await page
			.locator('.stepper')
			.first()
			.evaluate((el) => getComputedStyle(el).overflow)
	).toBe('visible');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the stepper and the portions field work without JavaScript', async ({ page, request }) => {
		await seedFreezer(request, [{ name: 'Crema', portions: 2, bestBefore: addMonths(TODAY, 3) }]);
		await page.goto('/freezer');
		await item(page, 'Crema').getByRole('button', { name: 'Añadir una ración de Crema' }).click();
		await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('3');
		await item(page, 'Crema').getByRole('spinbutton').fill('1.5');
		await item(page, 'Crema')
			.getByRole('button', { name: /^Guardar/ })
			.click();
		await expect(item(page, 'Crema').getByRole('spinbutton')).toHaveValue('1.5');
	});

	test('a failed add shows its errors without JavaScript', async ({ page }) => {
		await page.goto('/freezer');
		await page.getByText('Añadir al congelador').click();
		await page.getByRole('button', { name: 'Añadir', exact: true }).click();
		await expect(page.getByText('Indica las raciones')).toBeVisible();
	});
});
