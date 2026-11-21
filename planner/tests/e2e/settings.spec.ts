import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { SPANISH, storeConfig } from './config-db';

const MOCK = 'http://localhost:9926';

test.beforeEach(async ({ request }) => {
	await request.post(`${MOCK}/__reset`);
	await request.post(`${MOCK}/__mode`, { data: { mode: 'ok' } });
	// The app opens (and migrates) its database lazily: touch a page first.
	await request.get('/settings');
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	storeConfig(db);
	db.close();
});

const open = (page: Page) => page.goto('/settings', { waitUntil: 'networkidle' });
const save = (page: Page) => page.getByRole('button', { name: 'Guardar configuración' }).click();
const member = (page: Page, n: number) =>
	page.getByRole('group', { name: `Persona ${n}`, exact: true });

const sectionSummary = (page: Page, title: string) =>
	page.locator('summary').filter({
		has: page.locator('.title', { hasText: new RegExp(`^${title}$`) })
	});

async function openSection(page: Page, title: string) {
	const section = page.locator('details.section').filter({
		has: page.locator('summary .title', { hasText: new RegExp(`^${title}$`) })
	});
	if (!(await section.evaluate((d: HTMLDetailsElement) => d.open)))
		await section.locator('summary').click();
}
const exported = async (request: APIRequestContext) =>
	(await request.get('/settings/export')).text();

test('changing a portion factor updates the total and persists', async ({ page }) => {
	await open(page);
	await openSection(page, 'Familia');
	await expect(page.getByText('Total: 3,1 raciones')).toBeVisible();
	await member(page, 2).getByLabel('Ración').fill('1.5');
	await expect(page.getByText('Total: 3,3 raciones')).toBeVisible();
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	await page.reload({ waitUntil: 'networkidle' });
	await openSection(page, 'Familia');
	await expect(member(page, 2).getByLabel('Ración')).toHaveValue('1.5');
	await expect(page.getByText('Total: 3,3 raciones')).toBeVisible();
});

test('members can be added and removed, keeping at least one', async ({ page }) => {
	await open(page);
	await openSection(page, 'Familia');
	await page.getByRole('button', { name: 'Añadir persona' }).click();
	await expect(member(page, 5).getByLabel('Nombre')).toBeFocused();
	await member(page, 5).getByLabel('Nombre').fill('Abuela');
	await expect(page.getByText('Total: 4,1 raciones')).toBeVisible();
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	await page.reload({ waitUntil: 'networkidle' });
	await openSection(page, 'Familia');
	await expect(member(page, 5).getByLabel('Nombre')).toHaveValue('Abuela');
	for (let i = 5; i > 1; i--)
		await member(page, i)
			.getByRole('button', { name: /^Quitar/ })
			.click();
	await expect(member(page, 1).getByRole('button', { name: /^Quitar/ })).toBeDisabled();
});

test('quotas that do not add up to the planned meals show the error and save nothing', async ({
	page,
	request
}) => {
	const before = await exported(request);
	await open(page);
	await openSection(page, 'Reparto semanal');
	const reparto = page.getByRole('group', { name: 'Reparto semanal', exact: true });
	await reparto.getByLabel('Legumbre', { exact: true }).fill('2');
	await expect(reparto.getByText('El reparto debe sumar 8 comidas (ahora 7)')).toBeVisible();
	await save(page);
	await expect(page.getByRole('alert')).toContainText('El reparto debe sumar 8 comidas (ahora 7)');
	await expect(page.getByRole('status')).toHaveText('');
	expect(await exported(request)).toBe(before);
	await reparto.getByLabel('Legumbre', { exact: true }).fill('3');
	await expect(reparto.getByText('El reparto debe sumar 8 comidas')).toHaveCount(0);
});

test('unticked meals leave the total and zero quotas are dropped', async ({ page, request }) => {
	await open(page);
	await openSection(page, 'Reparto semanal');
	const reparto = page.getByRole('group', { name: 'Reparto semanal', exact: true });
	await reparto.getByLabel('Huevo', { exact: true }).fill('0');
	await reparto.getByLabel('Cena del lunes').uncheck();
	await reparto.getByLabel('Cena del martes').uncheck();
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	const config = JSON.parse(await exported(request));
	expect(config.quotas.map((q: { tag: string }) => q.tag)).not.toContain('eggs');
	expect(config.plannedMeals).toHaveLength(6);
});

test('an invalid field shows an inline error linked to the input', async ({ page }) => {
	await open(page);
	await openSection(page, 'Variedad');
	await page.getByLabel('Preferir favoritas').fill('0');
	await save(page);
	const input = page.getByLabel('Preferir favoritas');
	await expect(input).toHaveAttribute('aria-invalid', 'true');
	const error = page.locator('p.error', { hasText: 'Indica un número mayor que 0' });
	await expect(input).toHaveAttribute(
		'aria-describedby',
		new RegExp(`\\b${(await error.getAttribute('id'))!}\\b`)
	);
});

test('an invalid requirement is linked from the error summary to the Recetas card', async ({
	page
}) => {
	await open(page);
	await openSection(page, 'Recetas');
	const baby = page.getByRole('checkbox', { name: 'Aptas para bebé' });
	await baby.evaluate((el: HTMLInputElement) => (el.value = 'sin-gluten'));
	await save(page);
	const link = page.getByRole('link', { name: 'Requisito no válido' });
	const card = page.getByRole('group', { name: 'Recetas' });
	await expect(card).toHaveAttribute('id', (await link.getAttribute('href'))!.slice(1));
	const error = card.locator('p.error', { hasText: 'Requisito no válido' });
	await expect(card).toHaveAttribute(
		'aria-describedby',
		new RegExp((await error.getAttribute('id'))!)
	);
});

test('a settings form posted without the Recetas card keeps the requirements', async ({
	request
}) => {
	const form = new URLSearchParams({
		'members.0.name': 'Adulto',
		'members.0.factor': '1',
		'quota.legumes': '3',
		'quota.fish': '1',
		'quota.oily-fish': '1',
		'quota.eggs': '2',
		'quota.meat': '0',
		'quota.white-meat': '1',
		varietyWeeks: '3',
		favoriteWeight: '2',
		repeatWeight: '2',
		mainSessionDay: '0',
		secondSessionDay: '3'
	});
	for (const meal of ['0-lunch', '0-dinner', '1-dinner', '2-dinner', '3-dinner', '4-dinner'])
		form.append('plannedMeal', meal);
	for (const meal of ['5-dinner', '6-lunch']) form.append('plannedMeal', meal);
	const res = await request.post('/settings?/save', {
		headers: {
			origin: 'http://localhost:4173',
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: form.toString(),
		maxRedirects: 0
	});
	expect(res.status()).toBe(200);
	const config = JSON.parse(await exported(request));
	expect(config.members).toEqual([{ name: 'Adulto', factor: 1 }]);
	expect(config.requirements).toEqual(['baby-safe']);
});

test('sections start closed and show a summary', async ({ page }) => {
	await open(page);
	await expect(page.locator('details.section[open]')).toHaveCount(0);
	await expect(sectionSummary(page, 'Familia')).toContainText(
		'4 personas · comen 3,1 raciones de adulto'
	);
	await expect(sectionSummary(page, 'Reparto semanal')).toContainText('8 de 8 comidas repartidas');
	await expect(sectionSummary(page, 'Días de cocina')).toContainText(
		'Domingo · segunda el miércoles'
	);
	await expect(sectionSummary(page, 'Recetas')).toContainText('Aptas para bebé');
	await expect(page.getByRole('button', { name: 'Guardar configuración' })).toBeVisible();
});

test('household settings and their save button are set apart from other options', async ({
	page
}) => {
	await open(page);
	const household = page.getByRole('region', { name: 'Configuración de la casa' });
	for (const title of ['Familia', 'Reparto semanal', 'Variedad', 'Recetas'])
		await expect(household.locator('summary .title', { hasText: title })).toHaveCount(1);
	await expect(household.getByRole('button', { name: 'Guardar configuración' })).toBeVisible();
	const others = page.getByRole('region', { name: 'Más opciones' });
	for (const title of ['Mealie', 'Exportar configuración', 'Importar configuración', 'Apariencia'])
		await expect(others.locator('summary .title', { hasText: title })).toHaveCount(1);
	await expect(household.locator('summary .title', { hasText: 'Apariencia' })).toHaveCount(0);
});

test('the variety summary names all three options and follows edits', async ({ page }) => {
	await open(page);
	const summary = sectionSummary(page, 'Variedad');
	await expect(summary).toContainText(
		'No repetir en 3 semanas · favoritas ×2 · repetir en la semana ×2'
	);
	await openSection(page, 'Variedad');
	await page.getByLabel('Repetir en la semana').fill('1.5');
	await expect(summary).toContainText('repetir en la semana ×1,5');
});

test('an error opens its section and the summary link focuses the field', async ({ page }) => {
	await open(page);
	await openSection(page, 'Variedad');
	await page.getByLabel('Preferir favoritas').fill('0');
	await sectionSummary(page, 'Variedad').click();
	await save(page);
	await expect(
		page.locator('details.section', { has: sectionSummary(page, 'Variedad') })
	).toHaveAttribute('open', '');
	await page.getByRole('link', { name: 'Indica un número mayor que 0' }).click();
	await expect(page.getByLabel('Preferir favoritas')).toBeFocused();
});

test('an error link reopens a section closed after saving and focuses the field', async ({
	page
}) => {
	await open(page);
	await openSection(page, 'Variedad');
	await page.getByLabel('Preferir favoritas').fill('0');
	await save(page);
	await sectionSummary(page, 'Variedad').click();
	await expect(page.getByLabel('Preferir favoritas')).toBeHidden();
	await page.getByRole('link', { name: 'Indica un número mayor que 0' }).click();
	await expect(page.getByLabel('Preferir favoritas')).toBeFocused();
});

test("a person error link focuses that person's field", async ({ page }) => {
	await open(page);
	await openSection(page, 'Familia');
	await member(page, 1).getByLabel('Nombre').fill('');
	await save(page);
	await page.getByRole('link', { name: 'Indica el nombre' }).click();
	await expect(member(page, 1).getByLabel('Nombre')).toBeFocused();
});

test('stepper buttons keep a visible focus ring', async ({ page }) => {
	await open(page);
	await openSection(page, 'Reparto semanal');
	const stepper = page.locator('.stepper').first();
	expect(await stepper.evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
});

test('steppers change the quota and the progress', async ({ page }) => {
	await open(page);
	await openSection(page, 'Reparto semanal');
	await page.getByRole('button', { name: 'Quitar una comida de Legumbre' }).click();
	await expect(page.getByRole('spinbutton', { name: 'Legumbre', exact: true })).toHaveValue('2');
	await expect(page.getByRole('progressbar', { name: 'Comidas repartidas' })).toHaveAttribute(
		'value',
		'7'
	);
	await page.getByRole('button', { name: 'Añadir una comida de Legumbre' }).click();
	await expect(page.getByRole('spinbutton', { name: 'Legumbre', exact: true })).toHaveValue('3');
});

test('the planned meals grid has 14 meals and drives the total', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await open(page);
	await openSection(page, 'Reparto semanal');
	const grid = page.getByRole('group', { name: 'Comidas que se planifican' });
	await expect(grid.getByRole('checkbox')).toHaveCount(14);
	await expect(grid.getByRole('checkbox', { name: 'Cena del sábado' })).not.toBeChecked();
	await expect(grid.getByRole('checkbox', { name: 'Comida del domingo' })).toBeChecked();
	await expect(page.getByText('No se planifica')).toHaveCount(0);
	await expect(page.getByText('Cuántas comidas de cada tipo. Debe sumar 8.')).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
	await grid.getByRole('checkbox', { name: 'Comida del lunes' }).check();
	await expect(sectionSummary(page, 'Reparto semanal')).toContainText('8 de 9 comidas repartidas');
	await expect(page.getByText('Cuántas comidas de cada tipo. Debe sumar 9.')).toBeVisible();
});

test('unticking every meal asks for one, described on the grid', async ({ page }) => {
	await open(page);
	await openSection(page, 'Reparto semanal');
	const grid = page.getByRole('group', { name: 'Comidas que se planifican' });
	const ticked = grid.getByRole('checkbox', { checked: true });
	while ((await ticked.count()) > 0) await ticked.first().uncheck();
	await save(page);
	await expect(page.getByRole('alert')).toContainText('Marca al menos una comida');
	await expect(grid).toHaveAccessibleDescription(/Marca al menos una comida/);
	await expect(page.getByRole('progressbar', { name: 'Comidas repartidas' })).not.toHaveAttribute(
		'max',
		'0'
	);
});

test('cooking days can be changed and saved', async ({ page }) => {
	await open(page);
	await openSection(page, 'Días de cocina');
	await expect(page.getByText('La semana del planificador empieza este día.')).toBeVisible();
	await page.getByLabel('Sesión principal').selectOption({ label: 'Sábado' });
	await page.getByLabel('Segunda sesión').selectOption({ label: 'Ninguna' });
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	await open(page);
	await expect(sectionSummary(page, 'Días de cocina')).toContainText('Sábado · sin segunda sesión');
	await openSection(page, 'Reparto semanal');
	const first = page
		.getByRole('group', { name: 'Comidas que se planifican' })
		.locator('thead abbr')
		.first();
	await expect(first).toHaveText('S');
	await expect(first).toHaveAttribute('title', 'Sábado');
});

test('the main day is not offered as the second session', async ({ page }) => {
	await open(page);
	await openSection(page, 'Días de cocina');
	const second = page.getByLabel('Segunda sesión');
	await expect(second.locator('option', { hasText: 'Domingo' })).toHaveCount(0);
	await page.getByLabel('Sesión principal').selectOption({ label: 'Miércoles' });
	await expect(second).toHaveValue('');
	await expect(second.locator('option', { hasText: 'Miércoles' })).toHaveCount(0);
	await expect(second.locator('option', { hasText: 'Domingo' })).toHaveCount(1);
});

test('export then import round-trips identically', async ({ page, request }) => {
	const original = await exported(request);
	expect(JSON.parse(original).plannedMeals).toHaveLength(8);
	const res = await request.get('/settings/export');
	expect(res.headers()['content-type']).toContain('application/json');
	expect(res.headers()['content-disposition']).toBe('attachment; filename="config.json"');
	await open(page);
	await openSection(page, 'Variedad');
	await page.getByLabel('No repetir un plato durante (semanas)').fill('7');
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	expect(await exported(request)).not.toBe(original);
	await openSection(page, 'Importar configuración');
	await page.getByLabel('Archivo de configuración').setInputFiles({
		name: 'config.json',
		mimeType: 'application/json',
		buffer: Buffer.from(original)
	});
	await page.getByRole('button', { name: 'Importar' }).click();
	await expect(page.getByRole('status')).toHaveText('Configuración importada');
	await expect(page.getByLabel('No repetir un plato durante (semanas)')).toHaveValue('3');
	expect(await exported(request)).toBe(original);
});

test('"Aptas para bebé" is checked by default and the choice persists', async ({
	page,
	request
}) => {
	await open(page);
	await openSection(page, 'Recetas');
	const baby = page.getByRole('checkbox', { name: 'Aptas para bebé' });
	const salt = page.getByRole('checkbox', { name: 'Bajas en sal' });
	await expect(baby).toBeChecked();
	await expect(salt).not.toBeChecked();
	await salt.check();
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	await open(page);
	await openSection(page, 'Recetas');
	await expect(baby).toBeChecked();
	await expect(salt).toBeChecked();
	expect(JSON.parse(await exported(request)).requirements).toEqual(['baby-safe', 'low-salt']);
});

test('importing invalid JSON shows an error', async ({ page, request }) => {
	const before = await exported(request);
	await open(page);
	await openSection(page, 'Importar configuración');
	await page.getByLabel('Archivo de configuración').setInputFiles({
		name: 'config.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{no es json')
	});
	await page.getByRole('button', { name: 'Importar' }).click();
	await expect(page.getByRole('alert')).toContainText('Archivo de configuración no válido');
	expect(await exported(request)).toBe(before);
});

test('shows the Mealie status and never the token', async ({ page, request }) => {
	await open(page);
	await expect(page.locator('summary', { hasText: 'Conectado (grupo casa)' })).toBeVisible();
	expect(await page.content()).not.toContain('test-token');
	await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
	await open(page);
	await expect(page.getByRole('alert')).toContainText('No se puede conectar con Mealie');
	expect(await page.content()).not.toContain('test-token');
});

test.describe('Mealie tags', () => {
	const PESCADO_BLANCO = 'c3f1a2b4-5d6e-4f70-8a91-b2c3d4e5f602';
	const section = (page: Page) => page.locator('#mealie-tags');
	const types = (page: Page) => page.getByRole('group', { name: 'Tipos del reparto' });
	const tagsSummary = (page: Page) => sectionSummary(page, 'Etiquetas de Mealie');
	const selectedText = (select: ReturnType<Page['getByLabel']>) =>
		select.evaluate((s: HTMLSelectElement) => s.selectedOptions[0]?.textContent?.trim());

	test('every concept is preselected by name', async ({ page }) => {
		await open(page);
		await expect(tagsSummary(page)).toContainText('9 de 9 asignadas');
		await openSection(page, 'Etiquetas de Mealie');
		await expect(section(page).getByRole('combobox')).toHaveCount(9);
		expect(await selectedText(page.getByLabel('Plato principal (categoría)'))).toBe(
			'Plato principal'
		);
		expect(await selectedText(types(page).getByLabel('Pescado azul'))).toBe('Pescado azul');
		const requirements = page.getByRole('group', { name: 'Requisitos', exact: true });
		expect(await selectedText(requirements.getByLabel('Bajas en sal'))).toBe('Bajo en sal');
	});

	test('/settings#mealie-tags opens the section', async ({ page }) => {
		await page.goto('/settings#mealie-tags', { waitUntil: 'networkidle' });
		await expect(page.getByLabel('Plato principal (categoría)')).toBeVisible();
	});

	test('another tag for a concept is saved by id', async ({ page, request }) => {
		await open(page);
		await openSection(page, 'Etiquetas de Mealie');
		await types(page).getByLabel('Pescado', { exact: true }).selectOption({
			label: 'Pescado blanco'
		});
		await save(page);
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
		await expect(tagsSummary(page)).toContainText('9 de 9 asignadas');
		expect(JSON.parse(await exported(request)).mealie.tags.fish).toBe(PESCADO_BLANCO);
		await page.reload({ waitUntil: 'networkidle' });
		await openSection(page, 'Etiquetas de Mealie');
		await expect(types(page).getByLabel('Pescado', { exact: true })).toHaveValue(PESCADO_BLANCO);
	});

	test('the same tag for two concepts is an error and saves nothing', async ({ page, request }) => {
		const before = await exported(request);
		await open(page);
		await openSection(page, 'Etiquetas de Mealie');
		await types(page).getByLabel('Pescado azul').selectOption({ label: 'Pescado' });
		await save(page);
		const message = 'Etiqueta repetida: ya se usa para «Pescado»';
		const field = types(page).getByLabel('Pescado azul');
		await expect(field).toHaveAttribute('aria-invalid', 'true');
		const error = section(page).locator('p.error', { hasText: message });
		await expect(field).toHaveAttribute(
			'aria-describedby',
			new RegExp(`\\b${(await error.getAttribute('id'))!}\\b`)
		);
		await expect(types(page).getByLabel('Pescado', { exact: true })).not.toHaveAttribute(
			'aria-invalid',
			'true'
		);
		await tagsSummary(page).click();
		await page.getByRole('alert').getByRole('link', { name: message }).click();
		await expect(field).toBeFocused();
		expect(await exported(request)).toBe(before);
	});

	test('a tag missing in Mealie shows as not chosen', async ({ page, request }) => {
		await request.post(`${MOCK}/__hide`, { data: { slugs: ['huevo'] } });
		await open(page);
		await expect(tagsSummary(page)).toContainText('8 de 9 asignadas');
		await openSection(page, 'Etiquetas de Mealie');
		const eggs = types(page).getByLabel('Huevo');
		await expect(eggs).toHaveValue('');
		expect(await selectedText(eggs)).toBe('— Sin elegir —');
	});

	test('without Mealie the stored tags are kept on save', async ({ page, request }) => {
		const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
		storeConfig(db, {
			...SPANISH,
			mealie: { ...SPANISH.mealie, tags: { ...SPANISH.mealie.tags, fish: PESCADO_BLANCO } }
		});
		db.close();
		const before = JSON.parse(await exported(request)).mealie;
		await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
		await open(page);
		await openSection(page, 'Etiquetas de Mealie');
		await expect(
			page.getByText('No se pueden leer las etiquetas de Mealie ahora; se conservan las elegidas.')
		).toBeVisible();
		await expect(section(page).getByRole('combobox')).toHaveCount(0);
		await save(page);
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
		const after = JSON.parse(await exported(request)).mealie;
		expect(after).toEqual(before);
		expect(after.tags.fish).toBe(PESCADO_BLANCO);
	});

	test('a settings form posted without the section keeps the stored tags', async ({ request }) => {
		const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
		storeConfig(db, {
			...SPANISH,
			mealie: { ...SPANISH.mealie, tags: { ...SPANISH.mealie.tags, fish: PESCADO_BLANCO } }
		});
		db.close();
		const form = new URLSearchParams({
			'members.0.name': 'Adulto',
			'members.0.factor': '1',
			'quota.legumes': '8',
			'quota.fish': '0',
			'quota.oily-fish': '0',
			'quota.eggs': '0',
			'quota.meat': '0',
			'quota.white-meat': '0',
			varietyWeeks: '3',
			favoriteWeight: '2',
			repeatWeight: '2',
			mainSessionDay: '0',
			secondSessionDay: ''
		});
		for (const meal of ['0-lunch', '0-dinner', '1-dinner', '2-dinner', '3-dinner', '4-dinner'])
			form.append('plannedMeal', meal);
		for (const meal of ['5-dinner', '6-lunch']) form.append('plannedMeal', meal);
		const res = await request.post('/settings?/save', {
			headers: {
				origin: 'http://localhost:4173',
				'content-type': 'application/x-www-form-urlencoded'
			},
			data: form.toString(),
			maxRedirects: 0
		});
		expect(res.status()).toBe(200);
		const config = JSON.parse(await exported(request));
		expect(config.members).toEqual([{ name: 'Adulto', factor: 1 }]);
		expect(config.mealie.tags.fish).toBe(PESCADO_BLANCO);
	});

	test('has no axe violations with the section open', async ({ page }) => {
		await open(page);
		await openSection(page, 'Etiquetas de Mealie');
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('a tag can be chosen and saved', async ({ page, request }) => {
			await page.goto('/settings');
			await openSection(page, 'Etiquetas de Mealie');
			await types(page).getByLabel('Pescado', { exact: true }).selectOption({
				label: 'Pescado blanco'
			});
			await save(page);
			await expect(page.getByRole('status')).toHaveText('Configuración guardada');
			expect(JSON.parse(await exported(request)).mealie.tags.fish).toBe(PESCADO_BLANCO);
		});
	});
});

test('has no axe violations with every section open, light and dark', async ({ page }) => {
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await open(page);
		for (const title of [
			'Familia',
			'Reparto semanal',
			'Variedad',
			'Recetas',
			'Importar configuración',
			'Apariencia'
		])
			await openSection(page, title);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	}
});

test('has no axe violations with errors shown', async ({ page }) => {
	await open(page);
	await openSection(page, 'Reparto semanal');
	await page.getByRole('spinbutton', { name: 'Legumbre', exact: true }).fill('2');
	await save(page);
	await expect(page.getByRole('alert')).toBeVisible();
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(results.violations).toEqual([]);
});

test('save and import buttons show a spinner while working', async ({ page, request }) => {
	const original = await exported(request);
	await page.route('**/settings?/*', (r) => setTimeout(() => r.continue(), 800));
	await open(page);
	const saveButton = page.locator('form[action="?/save"]').getByRole('button', { name: /^Guard/ });
	await saveButton.click();
	await expect(saveButton).toBeDisabled();
	await expect(saveButton).toContainText('Guardando…');
	await expect(saveButton.locator('.spinner')).toBeVisible();
	await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	await expect(saveButton).toBeEnabled();
	await openSection(page, 'Importar configuración');
	await page.getByLabel('Archivo de configuración').setInputFiles({
		name: 'config.json',
		mimeType: 'application/json',
		buffer: Buffer.from(original)
	});
	const importButton = page.getByRole('button', { name: /^Import/ });
	await importButton.click();
	await expect(importButton).toBeDisabled();
	await expect(importButton).toContainText('Importando…');
	await expect(importButton.locator('.spinner')).toBeVisible();
	await expect(page.getByRole('status')).toHaveText('Configuración importada');
});

test.describe('theme', () => {
	test.use({ colorScheme: 'light' });
	const html = (page: Page) => page.locator('html');
	const tema = (page: Page) => page.getByRole('group', { name: 'Tema' });

	test('choosing a theme applies it at once and keeps it per device', async ({ page }) => {
		await open(page);
		await openSection(page, 'Apariencia');
		await expect(tema(page).getByLabel('Automático (según el sistema)')).toBeChecked();
		await tema(page).getByLabel('Oscuro').check();
		await expect(html(page)).toHaveAttribute('data-theme', 'dark');
		await expect(page.getByRole('status')).toHaveText('Tema guardado');

		await page.reload({ waitUntil: 'networkidle' });
		await expect(html(page)).toHaveAttribute('data-theme', 'dark');
		await openSection(page, 'Apariencia');
		await expect(tema(page).getByLabel('Oscuro')).toBeChecked();

		await page
			.getByRole('navigation', { name: 'Principal' })
			.getByRole('link', { name: 'Semana' })
			.click();
		await expect(page).toHaveURL(/\/week$/);
		await expect(html(page)).toHaveAttribute('data-theme', 'dark');

		await page.goto('/settings', { waitUntil: 'networkidle' });
		await openSection(page, 'Apariencia');
		await tema(page).getByLabel('Automático (según el sistema)').check();
		await expect(html(page)).not.toHaveAttribute('data-theme');
		await expect(page.getByRole('status')).toHaveText('Tema guardado');
		await page.reload();
		await expect(html(page)).not.toHaveAttribute('data-theme');
	});

	test('changing the theme keeps unsaved household edits', async ({ page }) => {
		await open(page);
		await openSection(page, 'Familia');
		await openSection(page, 'Apariencia');
		await member(page, 2).getByLabel('Ración').fill('1.5');
		await tema(page).getByLabel('Claro').check();
		await expect(page.getByRole('status')).toHaveText('Tema guardado');
		await expect(member(page, 2).getByLabel('Ración')).toHaveValue('1.5');
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('saving settings shows the saved status', async ({ page }) => {
		await page.goto('/settings');
		await page.getByRole('button', { name: 'Guardar configuración' }).click();
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	});

	test('unchecking "Aptas para bebé" saves an empty list', async ({ page, request }) => {
		await page.goto('/settings');
		await openSection(page, 'Recetas');
		await page.getByRole('checkbox', { name: 'Aptas para bebé' }).uncheck();
		await save(page);
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
		await page.goto('/settings');
		await openSection(page, 'Recetas');
		await expect(page.getByRole('checkbox', { name: 'Aptas para bebé' })).not.toBeChecked();
		expect(JSON.parse(await exported(request)).requirements).toEqual([]);
	});

	test('the second session cannot be the main day without JavaScript', async ({ page }) => {
		await page.goto('/settings');
		await openSection(page, 'Días de cocina');
		await page.getByLabel('Sesión principal').selectOption({ label: 'Miércoles' });
		await save(page);
		const link = page.getByRole('alert').getByRole('link', { name: 'Elige otro día o «Ninguna»' });
		await expect(link).toHaveAttribute('href', '#secondSessionDay');
	});

	test('the theme is saved with its button', async ({ page }) => {
		await page.goto('/settings');
		await openSection(page, 'Apariencia');
		await page.getByRole('group', { name: 'Tema' }).getByLabel('Claro').check();
		await page.getByRole('button', { name: 'Guardar tema' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
		await expect(page.getByRole('status')).toHaveText('Tema guardado');
	});
});

test.describe('clearing data', () => {
	const WEEK = '2026-11-15';
	const dataDb = () => new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	const counts = () => {
		const db = dataDb();
		const n = (table: string) =>
			(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
		const result = { weeks: n('weeks'), freezer: n('freezer_items') };
		db.close();
		return result;
	};

	test.beforeEach(() => {
		const db = dataDb();
		db.prepare('DELETE FROM weeks').run();
		db.prepare('DELETE FROM freezer_items').run();
		const plan = {
			weekStart: WEEK,
			slots: [],
			unmet: [],
			meals: [],
			secondSessionDay: null,
			mode: 'batch'
		};
		db.prepare(
			`INSERT INTO weeks (week_start, plan_json, cook_double_json, mealie_json, confirmed_at)
			 VALUES (?, ?, '[]', ?, '2026-11-14T10:00:00Z')`
		).run(
			WEEK,
			JSON.stringify(plan),
			JSON.stringify({ planEntryIds: ['11', '12'], shoppingListIds: ['L1'] })
		);
		db.prepare(
			`INSERT INTO freezer_items (recipe_id, recipe_name, portions, frozen_on, best_before)
			 VALUES ('r', 'Lentejas', 3, '2026-11-01', '2027-02-01')`
		).run();
		db.close();
	});

	const section = (page: Page) =>
		page.locator('details.section').filter({
			has: page.locator('summary .title', { hasText: /^Borrar datos$/ })
		});

	async function preview(page: Page, labels: string[]) {
		await openSection(page, 'Borrar datos');
		for (const label of labels) await section(page).getByLabel(label, { exact: true }).check();
		await section(page).getByRole('button', { name: 'Borrar…' }).click();
	}

	test('each option explains its effect', async ({ page }) => {
		await open(page);
		await openSection(page, 'Borrar datos');
		const s = section(page);
		await expect(s.getByLabel('Semanas', { exact: true })).toHaveAccessibleDescription(
			/Borra todas las semanas, también el historial.*listas de la compra que creó el planner/
		);
		await expect(s.getByLabel('Congelador', { exact: true })).toHaveAccessibleDescription(
			/Vacía el congelador.*ya no descuentan raciones/
		);
		await expect(s.getByLabel('Configuración', { exact: true })).toHaveAccessibleDescription(
			/vuelven a los valores por defecto. Las semanas ya generadas no cambian/
		);
	});

	test('nothing checked asks for an option', async ({ page }) => {
		await open(page);
		await preview(page, []);
		await expect(section(page).getByText('Marca al menos una opción')).toBeVisible();
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toHaveCount(0);
	});

	test('confirming deletes the weeks, their Mealie entries and the freezer', async ({
		page,
		request
	}) => {
		await open(page);
		await preview(page, ['Semanas', 'Congelador']);
		const heading = page.getByRole('heading', { name: '¿Borrar estos datos?' });
		await expect(heading).toBeFocused();
		await expect(section(page).getByRole('listitem')).toHaveText([
			'1 semana, confirmada en Mealie',
			'1 plato del congelador'
		]);
		await expect(section(page).getByText('No se puede deshacer.')).toBeVisible();
		await expect(section(page).getByRole('link', { name: /Exportar/ })).toHaveCount(0);
		expect(counts()).toEqual({ weeks: 1, freezer: 1 });

		await section(page).getByRole('button', { name: 'Sí, borrar' }).click();
		await expect(page.locator('p.status[role="status"]')).toHaveText(
			'Datos borrados: semanas y congelador.'
		);
		await expect(section(page).getByText('Datos borrados: semanas y congelador.')).toBeFocused();
		expect(counts()).toEqual({ weeks: 0, freezer: 0 });
		const calls = (await (await request.get(`${MOCK}/__calls`)).json()) as {
			method: string;
			path: string;
		}[];
		expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual([
			'/api/households/mealplans/11',
			'/api/households/mealplans/12',
			'/api/households/shopping/lists/L1'
		]);
	});

	test('checking the settings offers to export them first', async ({ page }) => {
		await open(page);
		await preview(page, ['Configuración']);
		await expect(section(page).getByRole('listitem')).toHaveText(['La configuración']);
		await expect(
			section(page).getByRole('link', { name: 'Exportar la configuración antes' })
		).toHaveAttribute('href', '/settings/export');
	});

	test('cancel deletes nothing', async ({ page }) => {
		await open(page);
		await preview(page, ['Semanas', 'Congelador', 'Configuración']);
		await section(page).getByRole('link', { name: 'Cancelar' }).click();
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toHaveCount(0);
		expect(counts()).toEqual({ weeks: 1, freezer: 1 });
	});

	test('cancel goes back to the open section', async ({ page }) => {
		await open(page);
		await preview(page, ['Semanas']);
		await section(page).getByRole('link', { name: 'Cancelar' }).click();
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toHaveCount(0);
		await expect(section(page)).toHaveAttribute('open', '');
		await expect(section(page).locator('summary')).toBeFocused();
	});

	test('checking what to clear keeps unsaved household changes', async ({ page }) => {
		await open(page);
		await openSection(page, 'Familia');
		await member(page, 1).getByLabel('Nombre').fill('Sin guardar');
		await preview(page, ['Semanas']);
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toBeFocused();
		await expect(member(page, 1).getByLabel('Nombre')).toHaveValue('Sin guardar');
	});

	test('a Mealie failure deletes nothing', async ({ page, request }) => {
		await open(page);
		await preview(page, ['Semanas', 'Congelador']);
		await request.post(`${MOCK}/__mode`, { data: { mode: 'unauthorized' } });
		await section(page).getByRole('button', { name: 'Sí, borrar' }).click();
		await expect(
			section(page).getByText(
				'No se pudo borrar en Mealie. No se ha borrado nada; inténtalo de nuevo.'
			)
		).toBeVisible();
		expect(counts()).toEqual({ weeks: 1, freezer: 1 });
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toBeFocused();
	});

	test('the options and the confirmation have no axe violations', async ({ page }) => {
		await open(page);
		await openSection(page, 'Borrar datos');
		const axe = () =>
			new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
		expect((await axe()).violations).toEqual([]);
		await preview(page, ['Semanas']);
		await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toBeVisible();
		expect((await axe()).violations).toEqual([]);
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('the confirmation flow works', async ({ page }) => {
			await page.goto('/settings');
			const s = section(page);
			await s.locator('summary').click();
			await s.getByLabel('Semanas', { exact: true }).check();
			await s.getByRole('button', { name: 'Borrar…' }).click();
			await expect(page.getByRole('heading', { name: '¿Borrar estos datos?' })).toBeVisible();
			await section(page).getByRole('button', { name: 'Sí, borrar' }).click();
			await expect(section(page).getByText('Datos borrados: semanas.')).toBeVisible();
			expect(counts()).toEqual({ weeks: 0, freezer: 1 });
		});
	});
});

test('the page language follows the household language', async ({ page }) => {
	await open(page);
	await expect(page.locator('html')).toHaveAttribute('lang', 'es');
	const db = new DatabaseSync(join(process.env.PLANNER_E2E_DATA_DIR!, 'planner.db'));
	storeConfig(db, { ...SPANISH, language: 'en' });
	try {
		await open(page);
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(page.getByRole('link', { name: 'Skip to content' })).toHaveCount(1);
	} finally {
		storeConfig(db);
		db.close();
	}
});

test.describe('toast', () => {
	test.use({ viewport: { width: 390, height: 844 } });
	const toast = (page: Page) => page.locator('[data-toast]');

	test('saving shows the outcome as a toast in view that hides after its time', async ({
		page
	}) => {
		await page.clock.install();
		await open(page);
		await save(page);
		await expect(toast(page)).toHaveText('Configuración guardada');
		await expect(toast(page)).toBeInViewport();
		await page.clock.runFor(6500);
		await expect(toast(page)).toHaveCount(0);
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
	});

	test('the toast waits while the pointer is over it', async ({ page }) => {
		await page.clock.install();
		await open(page);
		await save(page);
		await toast(page).hover();
		await page.clock.runFor(10000);
		await expect(toast(page)).toBeVisible();
		await page.mouse.move(0, 0);
		await page.clock.runFor(6500);
		await expect(toast(page)).toHaveCount(0);
	});

	test('✕ dismisses the toast and saving again shows it again', async ({ page }) => {
		await open(page);
		await save(page);
		await page.getByRole('button', { name: 'Cerrar aviso' }).click();
		await expect(toast(page)).toHaveCount(0);
		await expect(page.locator('#main')).toBeFocused();
		await expect(page.getByRole('status')).toHaveText('Configuración guardada');
		await save(page);
		await expect(toast(page)).toHaveText('Configuración guardada');
	});

	test('Escape dismisses the toast, and its ✕ comes before the page content', async ({ page }) => {
		await open(page);
		await save(page);
		const dismiss = page.getByRole('button', { name: 'Cerrar aviso' });
		expect(
			await dismiss.evaluate(
				(el) =>
					!!(
						el.compareDocumentPosition(document.getElementById('main')!) &
						Node.DOCUMENT_POSITION_FOLLOWING
					)
			)
		).toBe(true);
		await page.keyboard.press('Escape');
		await expect(toast(page)).toHaveCount(0);
	});

	test('the toast passes axe in light and dark mode', async ({ page }) => {
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await open(page);
			await save(page);
			await expect(toast(page)).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(results.violations, colorScheme).toEqual([]);
		}
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('the toast shows after saving, without the dismiss button', async ({ page }) => {
			// Wide enough for no bottom nav: the scroll padding is the toast's alone.
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto('/settings');
			await save(page);
			await expect(toast(page)).toHaveText('Configuración guardada');
			await expect(page.getByRole('button', { name: 'Cerrar aviso' })).toHaveCount(0);
			expect(
				await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom)
			).not.toBe('0px');
		});
	});
});
