<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { REQUIREMENT_TAGS } from '#lib/core/types.ts';
	import type { HouseholdConfig, ProteinTag, RequirementTag, Weekday } from '#lib/core/types.ts';
	import { dayName } from '#lib/core/dates.ts';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import SettingsSection from '#lib/ui/SettingsSection.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import {
		MEAL_LABELS,
		REQUIREMENT_LABELS,
		TAG_LABELS,
		clearLines,
		clearedText,
		cookingDaysSummary,
		familySummary,
		portionsText,
		requirementsSummary,
		varietySummary
	} from '#lib/ui/labels.ts';
	import { THEMES, type Theme } from '#lib/ui/theme.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const TAGS = Object.keys(TAG_LABELS) as ProteinTag[];
	const mealKey = (m: { weekday: number; meal: string }) => `${m.weekday}-${m.meal}`;
	const parse = (raw: string) => {
		const t = raw.trim().replace(',', '.');
		return t === '' ? NaN : Number(t);
	};

	interface Initial {
		members: { name: string; factor: string }[];
		quotas: Record<string, string>;
		plannedMeals: string[];
		mainSessionDay: string;
		secondSessionDay: string;
		varietyWeeks: string;
		favoriteWeight: string;
		repeatWeight: string;
		requirements: string[];
	}
	function fromConfig(c: HouseholdConfig): Initial {
		return {
			members: c.members.map((m) => ({ name: m.name, factor: String(m.factor) })),
			quotas: Object.fromEntries(
				TAGS.map((t) => [t, String(c.quotas.find((q) => q.tag === t)?.count ?? 0)])
			),
			plannedMeals: c.plannedMeals.map(mealKey),
			mainSessionDay: String(c.mainSessionDay),
			secondSessionDay: c.secondSessionDay === null ? '' : String(c.secondSessionDay),
			varietyWeeks: String(c.varietyWeeks),
			favoriteWeight: String(c.favoriteWeight),
			repeatWeight: String(c.repeatWeight),
			requirements: [...c.requirements]
		};
	}

	const saveForm = $derived(form && 'action' in form && form.action === 'save' ? form : null);
	const importForm = $derived(form && 'action' in form && form.action === 'import' ? form : null);
	const clearForm = $derived(
		form && 'action' in form && (form.action === 'clearPreview' || form.action === 'clear')
			? form
			: null
	);
	const clearSummaryShown = $derived(
		clearForm && 'summary' in clearForm ? (clearForm.summary ?? null) : null
	);
	const clearError = $derived(clearForm && 'clearError' in clearForm ? clearForm.clearError : null);
	const cleared = $derived(
		clearForm && 'cleared' in clearForm ? (clearForm.cleared ?? null) : null
	);
	// A failed confirmation keeps the panel: the same targets can be tried again.
	const clearTargets: string[] = $derived(
		clearForm && 'targets' in clearForm ? (clearForm.targets ?? []) : []
	);
	const CLEAR_OPTIONS = [
		{
			value: 'weeks',
			label: 'Semanas',
			hint: 'Borra todas las semanas, también el historial: pueden volver a salir platos recientes. En Mealie se borran el menú, los avisos de descongelar y las listas de la compra que creó el planner.'
		},
		{
			value: 'freezer',
			label: 'Congelador',
			hint: 'Vacía el congelador. Las semanas guardadas siguen mostrando esos platos, pero ya no descuentan raciones.'
		},
		{
			value: 'config',
			label: 'Configuración',
			hint: 'Familia, reparto, días de cocina, variedad y recetas vuelven a los valores por defecto. Las semanas ya generadas no cambian.'
		}
	];
	const showConfirm = $derived(clearTargets.length > 0 && !cleared);
	let confirmHeading: HTMLHeadingElement | undefined = $state();
	const previewing = createPending({ after: () => confirmHeading?.focus() });
	let clearDone: HTMLParagraphElement | undefined = $state();
	// The confirmation panel goes away: focus the outcome, or the panel again after a failure.
	const clearing = createPending({
		blockPage: true,
		status: 'Borrando…',
		after: (result) => (result.type === 'success' ? clearDone : confirmHeading)?.focus()
	});
	const errors: Record<string, string> = $derived(
		(saveForm && 'errors' in saveForm ? saveForm.errors : undefined) ?? {}
	);

	// Form state lives on the client so the totals update live; a failed save refills what was typed.
	const initial: Initial = untrack(
		() => (saveForm && 'values' in saveForm && saveForm.values) || fromConfig(data.config)
	);
	let nextKey = 0;
	let members = $state(initial.members.map((m) => ({ ...m, key: nextKey++ })));
	let quotas = $state(initial.quotas);
	let plannedMeals = $state(initial.plannedMeals);
	let mainSessionDay = $state(initial.mainSessionDay);
	let secondSessionDay = $state(initial.secondSessionDay);
	let varietyWeeks = $state(initial.varietyWeeks);
	let favoriteWeight = $state(initial.favoriteWeight);
	let repeatWeight = $state(initial.repeatWeight);
	let requirements = $state(initial.requirements);

	// After an import the server data changes: show the imported config.
	let seen = untrack(() => data.config);
	$effect(() => {
		if (data.config === seen) return;
		seen = data.config;
		const c = fromConfig(data.config);
		members = c.members.map((m) => ({ ...m, key: nextKey++ }));
		quotas = c.quotas;
		plannedMeals = c.plannedMeals;
		mainSessionDay = c.mainSessionDay;
		secondSessionDay = c.secondSessionDay;
		varietyWeeks = c.varietyWeeks;
		favoriteWeight = c.favoriteWeight;
		repeatWeight = c.repeatWeight;
		requirements = c.requirements;
	});

	const memberTotal = $derived(
		members.reduce((sum, m) => sum + (Number.isFinite(parse(m.factor)) ? parse(m.factor) : 0), 0)
	);
	const quotaTotal = $derived(
		TAGS.reduce((sum, t) => sum + (Number.isFinite(parse(quotas[t])) ? parse(quotas[t]) : 0), 0)
	);
	const mealCount = $derived(plannedMeals.length);
	const totalError = $derived(
		quotaTotal === mealCount
			? null
			: `El reparto debe sumar ${mealCount} comidas (ahora ${quotaTotal})`
	);

	const idOf = (key: string) => `f-${key.replaceAll('.', '-')}`;
	const errId = (key: string) => `${idOf(key)}-error`;
	const describedBy = (key: string, extra?: string | null) =>
		[errors[key] ? errId(key) : null, extra].filter(Boolean).join(' ') || undefined;
	const invalid = (key: string) => (errors[key] ? 'true' : undefined);
	const VARIETY_KEYS = ['varietyWeeks', 'favoriteWeight', 'repeatWeight'];
	const COOKING_KEYS = ['mainSessionDay', 'secondSessionDay'];
	// Following a same-page link scrolls but does not move focus to a field.
	function focusTarget(event: MouseEvent) {
		const id = (event.currentTarget as HTMLAnchorElement).hash.slice(1);
		const target = document.getElementById(id);
		// Only Chromium opens a closed section when following a link into it.
		const section = target?.closest('details');
		if (section) section.open = true;
		target?.focus();
	}
	function anchorOf(key: string): string {
		if (key === 'total') return 'reparto';
		if (key === 'plannedMeals') return 'planned-meals';
		if (key === 'members') return 'familia';
		if (VARIETY_KEYS.includes(key) || COOKING_KEYS.includes(key)) return key;
		const person = /^members\.(\d+)\.(name|factor)$/.exec(key);
		if (person) return `member-${members[Number(person[1])]?.key}-${person[2]}`;
		return idOf(key);
	}
	const summary = $derived(
		Object.entries(errors).map(([key, message]) => ({
			message,
			href: `#${anchorOf(key)}`
		}))
	);

	const saving = createPending();
	const importing = createPending();
	// Keep what the user typed after a save: only the import should refresh the fields.
	const saveSubmit: SubmitFunction = async (input) => {
		const done = await saving.submit(input);
		return done && ((opts) => done({ ...opts, update: () => opts.update({ reset: false }) }));
	};

	const THEME_LABELS: Record<Theme, string> = {
		system: 'Automático (según el sistema)',
		light: 'Claro',
		dark: 'Oscuro'
	};
	let theme = $state(untrack(() => data.theme));
	let submittedTheme: Theme | null = null;
	let themeForm: HTMLFormElement | undefined;
	// A change made while a save is running is sent once that save ends.
	const themeSaving = createPending({
		after: () => {
			if (theme !== submittedTheme) themeForm?.requestSubmit();
		}
	});
	// The theme belongs to this device: saving it must neither reload the household fields nor reset the choice.
	const themeSubmit: SubmitFunction = async (input) => {
		const done = await themeSaving.submit(input);
		if (done) submittedTheme = input.formData.get('theme') as Theme;
		return (
			done &&
			((opts) =>
				done({ ...opts, update: () => opts.update({ invalidateAll: false, reset: false }) }))
		);
	};
	function applyTheme() {
		const root = document.documentElement;
		if (theme === 'system') delete root.dataset.theme;
		else root.dataset.theme = theme;
		themeForm?.requestSubmit();
	}

	type Section = 'familia' | 'reparto' | 'cocina' | 'variedad' | 'recetas';
	function sectionOf(key: string): Section | null {
		if (key.startsWith('members')) return 'familia';
		if (key.startsWith('quota') || key === 'total' || key === 'plannedMeals') return 'reparto';
		if (COOKING_KEYS.includes(key)) return 'cocina';
		if (VARIETY_KEYS.includes(key)) return 'variedad';
		return key === 'requirements' ? 'recetas' : null;
	}
	const withErrors = (keys: string[]) => {
		const open: Partial<Record<Section, boolean>> = {};
		for (const key of keys) {
			const section = sectionOf(key);
			if (section) open[section] = true;
		}
		return open;
	};
	let opened: Record<Section, boolean> = $state({
		familia: false,
		reparto: false,
		cocina: false,
		variedad: false,
		recetas: false,
		...untrack(() => withErrors(Object.keys(errors)))
	});
	$effect(() => {
		for (const section of Object.keys(withErrors(Object.keys(errors))) as Section[])
			opened[section] = true;
	});

	// The − / ＋ quota buttons need JavaScript; without it the numbers are typed.
	let scripted = $state(false);
	onMount(() => (scripted = true));
	function stepQuota(tag: ProteinTag, delta: 1 | -1) {
		const current = parse(quotas[tag]);
		quotas[tag] = String(Math.max(0, (Number.isFinite(current) ? current : 0) + delta));
	}

	const dayLetters: Record<number, string> = {
		0: 'D',
		1: 'L',
		2: 'M',
		3: 'X',
		4: 'J',
		5: 'V',
		6: 'S'
	};
	const MONDAY_FIRST: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
	const mainDay = $derived((Number(mainSessionDay) || 0) as Weekday);
	// The grid follows the week as the planner shows it: from the main session day on.
	const weekColumns = $derived(Array.from({ length: 7 }, (_, i) => ((mainDay + i) % 7) as Weekday));
	const secondOptions = $derived(MONDAY_FIRST.filter((d) => d !== mainDay));
	function changeMainDay() {
		if (secondSessionDay === mainSessionDay) secondSessionDay = '';
	}
	const SHORT_THEME: Record<Theme, string> = {
		system: 'Automático',
		light: 'Claro',
		dark: 'Oscuro'
	};

	let addButton: HTMLButtonElement | undefined;
	function addMember() {
		const key = nextKey++;
		members.push({ name: '', factor: '1', key });
		queueMicrotask(() =>
			requestAnimationFrame(() => document.getElementById(`member-${key}-name`)?.focus())
		);
	}
	function removeMember(key: number) {
		members = members.filter((m) => m.key !== key);
		queueMicrotask(() => requestAnimationFrame(() => addButton?.focus()));
	}
</script>

<svelte:head>
	<title>Ajustes · Meal Planner</title>
</svelte:head>

<h1>Ajustes</h1>

<section class="household" aria-labelledby="household-heading">
	<h2 id="household-heading">Configuración de la casa</h2>
	<p class="household-hint">
		Vale para toda la casa. Los cambios se guardan con el botón del final.
	</p>
	<form method="POST" action="?/save" use:enhance={saveSubmit} novalidate>
		{#if summary.length > 0}
			<div class="summary" role="alert">
				<p><strong>Revisa los campos con errores:</strong></p>
				<ul>
					{#each summary as item (item.href)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- same-page anchor -->
						<li><a href={item.href} onclick={focusTarget}>{item.message}</a></li>
					{/each}
				</ul>
			</div>
		{/if}

		<SettingsSection
			title="Familia"
			summary={familySummary(members.map((m) => ({ factor: parse(m.factor) })))}
			bind:open={opened.familia}
		>
			<fieldset
				id="familia"
				tabindex="-1"
				aria-describedby={describedBy('members', 'members-hint')}
			>
				<legend class="visually-hidden">Familia</legend>
				<p class="hint" id="members-hint">Cuánto come cada uno: 1 = un adulto, 0,5 = la mitad.</p>
				{#if errors.members}<p class="error" id={errId('members')}>{errors.members}</p>{/if}
				<div class="member-head" aria-hidden="true"><span>Nombre</span><span>Ración</span></div>
				{#each members as m, i (m.key)}
					<fieldset class="member">
						<legend class="visually-hidden">Persona {i + 1}</legend>
						<div class="member-row">
							<label class="visually-hidden" for="member-{m.key}-name"
								>Nombre de la persona {i + 1}</label
							>
							<input
								id="member-{m.key}-name"
								name="members.{i}.name"
								type="text"
								autocomplete="off"
								value={m.name}
								oninput={(e) => (m.name = e.currentTarget.value)}
								aria-invalid={invalid(`members.${i}.name`)}
								aria-describedby={describedBy(`members.${i}.name`)}
							/>
							<label class="visually-hidden" for="member-{m.key}-factor"
								>Ración de la persona {i + 1}</label
							>
							<input
								id="member-{m.key}-factor"
								class="factor"
								name="members.{i}.factor"
								type="number"
								step="0.1"
								min="0.1"
								inputmode="decimal"
								value={m.factor}
								oninput={(e) => (m.factor = e.currentTarget.value)}
								aria-invalid={invalid(`members.${i}.factor`)}
								aria-describedby={describedBy(`members.${i}.factor`)}
							/>
							<button
								type="button"
								class="remove"
								disabled={members.length === 1}
								onclick={() => removeMember(m.key)}
								aria-label="Quitar a {m.name || `la persona ${i + 1}`}">✕</button
							>
						</div>
						{#if errors[`members.${i}.name`]}
							<p class="error" id={errId(`members.${i}.name`)}>{errors[`members.${i}.name`]}</p>
						{/if}
						{#if errors[`members.${i}.factor`]}
							<p class="error" id={errId(`members.${i}.factor`)}>{errors[`members.${i}.factor`]}</p>
						{/if}
					</fieldset>
				{/each}
				<button type="button" class="add" bind:this={addButton} onclick={addMember}
					><span aria-hidden="true">＋ </span>Añadir persona</button
				>
				<p class="total" id="members-total">Total: {portionsText(memberTotal)}</p>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title="Reparto semanal"
			summary={`${quotaTotal} de ${mealCount} comidas repartidas`}
			bind:open={opened.reparto}
		>
			<fieldset
				id="reparto"
				tabindex="-1"
				aria-describedby={[totalError ? 'quota-error' : null, 'quota-hint']
					.filter(Boolean)
					.join(' ')}
			>
				<legend class="visually-hidden">Reparto semanal</legend>
				<p class="hint" id="quota-hint">Cuántas comidas de cada tipo. Debe sumar {mealCount}.</p>
				<div class="quotas">
					{#each TAGS as tag (tag)}
						<div class="quota">
							<label for={idOf(`quota.${tag}`)}>{TAG_LABELS[tag]}</label>
							<div class="stepper">
								{#if scripted}
									<button
										type="button"
										aria-label="Quitar una comida de {TAG_LABELS[tag]}"
										onclick={() => stepQuota(tag, -1)}>−</button
									>
								{/if}
								<input
									id={idOf(`quota.${tag}`)}
									name="quota.{tag}"
									type="number"
									step="1"
									min="0"
									inputmode="numeric"
									value={quotas[tag]}
									oninput={(e) => (quotas[tag] = e.currentTarget.value)}
									aria-invalid={invalid(`quota.${tag}`)}
									aria-describedby={describedBy(`quota.${tag}`, totalError ? 'quota-error' : null)}
								/>
								{#if scripted}
									<button
										type="button"
										aria-label="Añadir una comida de {TAG_LABELS[tag]}"
										onclick={() => stepQuota(tag, 1)}>＋</button
									>
								{/if}
							</div>
							{#if errors[`quota.${tag}`]}
								<p class="error" id={errId(`quota.${tag}`)}>{errors[`quota.${tag}`]}</p>
							{/if}
						</div>
					{/each}
				</div>
				<fieldset
					id="planned-meals"
					tabindex="-1"
					aria-describedby={errors.plannedMeals ? errId('plannedMeals') : undefined}
				>
					<legend>Comidas que se planifican</legend>
					{#if errors.plannedMeals}
						<p class="error" id={errId('plannedMeals')}>{errors.plannedMeals}</p>
					{/if}
					<table class="slots">
						<thead>
							<tr>
								<td></td>
								{#each weekColumns as day (day)}
									<th scope="col"><abbr title={dayName(day)}>{dayLetters[day]}</abbr></th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each ['lunch', 'dinner'] as const as meal (meal)}
								<tr>
									<th scope="row">{MEAL_LABELS[meal]}</th>
									{#each weekColumns as day (day)}
										<td>
											<input
												type="checkbox"
												name="plannedMeal"
												value={mealKey({ weekday: day, meal })}
												bind:group={plannedMeals}
												aria-label="{MEAL_LABELS[meal]} del {dayName(day).toLowerCase()}"
											/>
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</fieldset>
				<div class="progress">
					<progress
						max={Math.max(mealCount, 1)}
						value={Math.min(quotaTotal, mealCount)}
						aria-label="Comidas repartidas"
					></progress>
					<p class="total">{quotaTotal} de {mealCount} comidas</p>
				</div>
				<div aria-live="polite">
					{#if totalError}<p class="error" id="quota-error">{totalError}</p>{/if}
				</div>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title="Días de cocina"
			summary={cookingDaysSummary(
				mainDay,
				secondSessionDay === '' ? null : (Number(secondSessionDay) as Weekday)
			)}
			bind:open={opened.cocina}
		>
			<fieldset>
				<legend class="visually-hidden">Días de cocina</legend>
				<div class="field">
					<label for="mainSessionDay">Sesión principal</label>
					<p class="hint" id="mainSessionDay-hint">La semana del planificador empieza este día.</p>
					<select
						id="mainSessionDay"
						name="mainSessionDay"
						bind:value={mainSessionDay}
						onchange={changeMainDay}
						aria-invalid={invalid('mainSessionDay')}
						aria-describedby={describedBy('mainSessionDay', 'mainSessionDay-hint')}
					>
						{#each MONDAY_FIRST as d (d)}
							<option value={String(d)}>{dayName(d)}</option>
						{/each}
					</select>
					{#if errors.mainSessionDay}
						<p class="error" id={errId('mainSessionDay')}>{errors.mainSessionDay}</p>
					{/if}
				</div>
				<div class="field">
					<label for="secondSessionDay">Segunda sesión</label>
					<select
						id="secondSessionDay"
						name="secondSessionDay"
						bind:value={secondSessionDay}
						aria-invalid={invalid('secondSessionDay')}
						aria-describedby={describedBy('secondSessionDay')}
					>
						<option value="">Ninguna</option>
						{#each secondOptions as d (d)}
							<option value={String(d)}>{dayName(d)}</option>
						{/each}
					</select>
					{#if errors.secondSessionDay}
						<p class="error" id={errId('secondSessionDay')}>{errors.secondSessionDay}</p>
					{/if}
				</div>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title="Variedad"
			summary={varietySummary(
				parse(String(varietyWeeks)) || 0,
				parse(String(favoriteWeight)),
				parse(String(repeatWeight))
			)}
			bind:open={opened.variedad}
		>
			<fieldset>
				<legend class="visually-hidden">Variedad</legend>
				<div class="field">
					<label for="varietyWeeks">No repetir un plato durante (semanas)</label>
					<input
						id="varietyWeeks"
						name="varietyWeeks"
						type="number"
						step="1"
						min="0"
						inputmode="numeric"
						bind:value={varietyWeeks}
						aria-invalid={invalid('varietyWeeks')}
						aria-describedby={describedBy('varietyWeeks')}
					/>
					{#if errors.varietyWeeks}<p class="error" id={errId('varietyWeeks')}>
							{errors.varietyWeeks}
						</p>{/if}
				</div>
				<div class="field">
					<label for="favoriteWeight">Preferir favoritas</label>
					<p class="hint" id="favoriteWeight-hint">
						Las que marca cualquiera de la casa en Mealie. 2 = el doble de probable que otro plato.
					</p>
					<input
						id="favoriteWeight"
						name="favoriteWeight"
						type="number"
						step="0.1"
						min="0.1"
						inputmode="decimal"
						bind:value={favoriteWeight}
						aria-invalid={invalid('favoriteWeight')}
						aria-describedby={describedBy('favoriteWeight', 'favoriteWeight-hint')}
					/>
					{#if errors.favoriteWeight}<p class="error" id={errId('favoriteWeight')}>
							{errors.favoriteWeight}
						</p>{/if}
				</div>
				<div class="field">
					<label for="repeatWeight">Repetir en la semana</label>
					<p class="hint" id="repeatWeight-hint">
						2 = el doble de probable cocinar un plato para dos días.
					</p>
					<input
						id="repeatWeight"
						name="repeatWeight"
						type="number"
						step="0.1"
						min="0.1"
						inputmode="decimal"
						bind:value={repeatWeight}
						aria-invalid={invalid('repeatWeight')}
						aria-describedby={describedBy('repeatWeight', 'repeatWeight-hint')}
					/>
					{#if errors.repeatWeight}<p class="error" id={errId('repeatWeight')}>
							{errors.repeatWeight}
						</p>{/if}
				</div>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title="Recetas"
			summary={requirementsSummary(requirements as RequirementTag[])}
			bind:open={opened.recetas}
		>
			<fieldset
				id={idOf('requirements')}
				tabindex="-1"
				aria-describedby={describedBy('requirements', 'requirements-hint')}
			>
				<legend class="visually-hidden">Recetas</legend>
				<input type="hidden" name="requirementsShown" value="1" />
				<p class="hint" id="requirements-hint">Solo recetas que sean:</p>
				{#if errors.requirements}<p class="error" id={errId('requirements')}>
						{errors.requirements}
					</p>{/if}
				{#each REQUIREMENT_TAGS as tag (tag)}
					<label class="check">
						<input type="checkbox" name="requirement" value={tag} bind:group={requirements} />
						{REQUIREMENT_LABELS[tag]}
					</label>
				{/each}
			</fieldset>
		</SettingsSection>

		<button type="submit" class="primary save" disabled={saving.active}
			><BusyLabel busy={saving.active} idle="Guardar configuración" working="Guardando…" /></button
		>
	</form>
</section>

<section class="others" aria-labelledby="others-heading">
	<h2 id="others-heading">Más opciones</h2>
	<SettingsSection
		title="Mealie"
		summary={data.mealie.ok ? `Conectado (grupo ${data.mealie.groupSlug})` : 'Sin conexión'}
		open={!data.mealie.ok}
	>
		{#if data.mealie.ok}
			<p>El planificador lee las recetas de Mealie y guarda allí la semana y la compra.</p>
		{:else if data.mealieError}
			<ErrorBanner message={data.mealieError} />
		{/if}
	</SettingsSection>
	<SettingsSection title="Exportar configuración" summary="Familia, reparto, variedad y recetas">
		<p><a href={resolve('/settings/export')} download="config.json">Descargar config.json</a></p>
	</SettingsSection>

	<SettingsSection
		title="Importar configuración"
		summary="Desde un config.json"
		open={Boolean(importForm && 'formError' in importForm && importForm.formError)}
	>
		{#if importForm && 'formError' in importForm && importForm.formError}
			<ErrorBanner message={importForm.formError} />
		{/if}
		<form
			method="POST"
			action="?/import"
			enctype="multipart/form-data"
			use:enhance={importing.submit}
		>
			<div class="field">
				<label for="import-file">Archivo de configuración</label>
				<input id="import-file" name="file" type="file" accept="application/json,.json" />
			</div>
			<button type="submit" disabled={importing.active}
				><BusyLabel busy={importing.active} idle="Importar" working="Importando…" /></button
			>
		</form>
	</SettingsSection>

	<SettingsSection title="Apariencia" summary={SHORT_THEME[theme]}>
		<form method="POST" action="?/theme" use:enhance={themeSubmit} bind:this={themeForm}>
			<fieldset>
				<legend>Tema</legend>
				{#each THEMES as value (value)}
					<label class="check">
						<input type="radio" name="theme" {value} bind:group={theme} onchange={applyTheme} />
						{THEME_LABELS[value]}
					</label>
				{/each}
			</fieldset>
			<button type="submit" disabled={themeSaving.active}
				><BusyLabel busy={themeSaving.active} idle="Guardar tema" working="Guardando…" /></button
			>
		</form>
	</SettingsSection>

	<SettingsSection
		title="Borrar datos"
		summary="Semanas, congelador o configuración"
		open={Boolean(clearForm)}
	>
		{#if cleared}
			<p class="done" tabindex="-1" bind:this={clearDone}>{clearedText(cleared)}</p>
		{/if}
		{#if clearError}
			<ErrorBanner message={clearError} />
		{/if}
		{#if showConfirm}
			<div class="confirm">
				<h3 id="clear-heading" tabindex="-1" bind:this={confirmHeading}>¿Borrar estos datos?</h3>
				{#if clearSummaryShown}
					<ul>
						{#each clearLines(clearSummaryShown) as line (line)}
							<li>{line}</li>
						{/each}
					</ul>
				{/if}
				<p><strong>No se puede deshacer.</strong></p>
				{#if clearTargets.includes('config')}
					<p>
						<a href={resolve('/settings/export')} download="config.json"
							>Exportar la configuración antes</a
						>
					</p>
				{/if}
				<form method="POST" action="?/clear" use:enhance={clearing.submit} class="actions">
					{#each clearTargets as target (target)}
						<input type="hidden" name="target" value={target} />
					{/each}
					<button type="submit" class="danger" disabled={clearing.active}
						><BusyLabel busy={clearing.active} idle="Sí, borrar" working="Borrando…" /></button
					>
					<a href={resolve('/settings')}>Cancelar</a>
				</form>
			</div>
		{:else}
			<form method="POST" action="?/clearPreview" use:enhance={previewing.submit}>
				<fieldset>
					<legend>Qué borrar</legend>
					{#each CLEAR_OPTIONS as option (option.value)}
						<div class="field">
							<label class="check">
								<input
									type="checkbox"
									name="target"
									value={option.value}
									aria-describedby="clear-{option.value}-hint"
								/>
								{option.label}
							</label>
							<p class="hint" id="clear-{option.value}-hint">{option.hint}</p>
						</div>
					{/each}
				</fieldset>
				<button type="submit" disabled={previewing.active}>Borrar…</button>
			</form>
		{/if}
	</SettingsSection>

	{#if data.passwordProtected}
		<SettingsSection title="Sesión" summary="Cerrar sesión en este dispositivo">
			<form method="POST" action="/login?/logout">
				<button type="submit">Cerrar sesión</button>
			</form>
		</SettingsSection>
	{/if}
</section>

<style>
	.field {
		margin-bottom: var(--space);
	}
	label {
		display: block;
		font-weight: 600;
	}
	label.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		font-weight: 400;
	}
	input[type='checkbox'] {
		width: 1.5rem;
		height: 1.5rem;
	}
	input:not([type='checkbox']):not([type='file']),
	select {
		min-height: 2.75rem;
		padding: 0 0.5rem;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	input[aria-invalid='true'],
	select[aria-invalid='true'] {
		border-color: var(--danger);
		border-width: 2px;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: 700;
	}
	.confirm h3 {
		margin: 0 0 0.5rem;
		font-size: 1.125rem;
	}
	.confirm ul {
		margin: 0 0 0.75rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space);
	}
	button.danger {
		border-color: var(--danger);
		background: var(--danger-bg);
		color: var(--danger-text);
		font-weight: 600;
	}
	.done {
		font-weight: 600;
	}
	.hint {
		margin: 0 0 0.5rem;
		color: var(--muted);
		font-size: 0.875rem;
	}
	.member-head,
	.member-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 5rem 2.75rem;
		gap: 0.5rem;
		align-items: center;
	}
	.member-head {
		color: var(--muted);
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.member {
		margin-top: 0.5rem;
	}
	.member-row input {
		width: 100%;
	}
	.remove {
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0;
		font-weight: 700;
	}
	.add {
		margin-top: 0.75rem;
	}
	.quotas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.75rem var(--space);
		margin-bottom: var(--space);
	}
	.stepper {
		display: flex;
		width: fit-content;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
	}
	.stepper > :first-child {
		border-radius: var(--radius) 0 0 var(--radius);
	}
	.stepper > :last-child {
		border-radius: 0 var(--radius) var(--radius) 0;
	}
	.stepper button {
		min-width: 2.75rem;
		min-height: 2.75rem;
		border: 0;
		background: var(--skeleton);
		color: var(--text);
		font-size: 1.125rem;
		font-weight: 700;
	}
	.stepper input:not([type='checkbox']) {
		width: 3.5rem;
		border: 0;
		border-radius: 0;
		text-align: center;
	}
	.slots {
		width: 100%;
		max-width: 26rem;
		table-layout: fixed;
		border-collapse: collapse;
		margin-top: 0.5rem;
	}
	.slots th[scope='row'],
	.slots thead td {
		width: 4.25rem;
	}
	.slots th,
	.slots td {
		padding: 0.125rem;
		text-align: center;
	}
	.slots th[scope='row'] {
		padding-right: 0.5rem;
		text-align: left;
		font-weight: 600;
	}
	.slots abbr {
		text-decoration: none;
		color: var(--muted);
		font-weight: 600;
	}
	.slots input {
		display: block;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0.625rem auto;
	}
	.progress {
		margin-top: var(--space);
	}
	progress {
		width: 100%;
		height: 0.5rem;
		accent-color: var(--accent);
	}
	.save {
		width: 100%;
		margin-top: 0.25rem;
	}
	.household {
		margin-bottom: calc(var(--space) * 2);
		padding: var(--space);
		border: 1px solid var(--border);
		border-top: 4px solid var(--accent);
		border-radius: var(--radius-card);
		background: var(--ok-bg);
	}
	.household h2,
	.others h2 {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}
	.household-hint {
		margin: 0 0 var(--space);
		color: var(--ok-text);
	}
	.others h2 {
		margin-bottom: 0.75rem;
	}
	.error {
		margin: 0.25rem 0 0;
		color: var(--danger);
		font-weight: 600;
	}
	.total {
		margin: 0.5rem 0 0;
		font-weight: 600;
	}
	.summary {
		margin-bottom: var(--space);
		padding: 0.75rem var(--space);
		border: 1px solid var(--danger);
		border-left-width: 0.375rem;
		border-radius: var(--radius);
		background: var(--surface);
	}
	.summary ul {
		margin: 0;
	}
</style>
