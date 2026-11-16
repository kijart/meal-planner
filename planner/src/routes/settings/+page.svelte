<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { ALL_SLOTS, REQUIREMENT_TAGS } from '#lib/core/types.ts';
	import type { HouseholdConfig, ProteinTag } from '#lib/core/types.ts';
	import { dayName } from '#lib/core/dates.ts';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { MEAL_LABELS, REQUIREMENT_LABELS, TAG_LABELS, portionsText } from '#lib/ui/labels.ts';
	import { THEMES, type Theme } from '#lib/ui/theme.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const TAGS = Object.keys(TAG_LABELS) as ProteinTag[];
	const TOTAL_SLOTS = ALL_SLOTS.length;
	const slotKey = (s: { day: number; meal: string }) => `${s.day}-${s.meal}`;
	const parse = (raw: string) => {
		const t = raw.trim().replace(',', '.');
		return t === '' ? NaN : Number(t);
	};

	interface Initial {
		members: { name: string; factor: string }[];
		quotas: Record<string, string>;
		freeSlots: string[];
		varietyWeeks: string;
		favoriteWeight: string;
		repeatWeight: string;
		midweekSessionDay: string;
		requirements: string[];
	}
	function fromConfig(c: HouseholdConfig): Initial {
		return {
			members: c.members.map((m) => ({ name: m.name, factor: String(m.factor) })),
			quotas: Object.fromEntries(
				TAGS.map((t) => [t, String(c.quotas.find((q) => q.tag === t)?.count ?? 0)])
			),
			freeSlots: c.freeSlots.map(slotKey),
			varietyWeeks: String(c.varietyWeeks),
			favoriteWeight: String(c.favoriteWeight),
			repeatWeight: String(c.repeatWeight),
			midweekSessionDay: String(c.midweekSessionDay),
			requirements: [...c.requirements]
		};
	}

	const saveForm = $derived(form && 'action' in form && form.action === 'save' ? form : null);
	const importForm = $derived(form && 'action' in form && form.action === 'import' ? form : null);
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
	let freeSlots = $state(initial.freeSlots);
	let varietyWeeks = $state(initial.varietyWeeks);
	let favoriteWeight = $state(initial.favoriteWeight);
	let repeatWeight = $state(initial.repeatWeight);
	let midweekSessionDay = $state(initial.midweekSessionDay);
	let requirements = $state(initial.requirements);

	// After an import the server data changes: show the imported config.
	let seen = untrack(() => data.config);
	$effect(() => {
		if (data.config === seen) return;
		seen = data.config;
		const c = fromConfig(data.config);
		members = c.members.map((m) => ({ ...m, key: nextKey++ }));
		quotas = c.quotas;
		freeSlots = c.freeSlots;
		varietyWeeks = c.varietyWeeks;
		favoriteWeight = c.favoriteWeight;
		repeatWeight = c.repeatWeight;
		midweekSessionDay = c.midweekSessionDay;
		requirements = c.requirements;
	});

	const memberTotal = $derived(
		members.reduce((sum, m) => sum + (Number.isFinite(parse(m.factor)) ? parse(m.factor) : 0), 0)
	);
	const quotaTotal = $derived(
		TAGS.reduce((sum, t) => sum + (Number.isFinite(parse(quotas[t])) ? parse(quotas[t]) : 0), 0) +
			freeSlots.length
	);
	const totalError = $derived(
		quotaTotal === TOTAL_SLOTS
			? null
			: `El reparto debe sumar ${TOTAL_SLOTS} comidas (ahora ${quotaTotal})`
	);

	const idOf = (key: string) => `f-${key.replaceAll('.', '-')}`;
	const errId = (key: string) => `${idOf(key)}-error`;
	const describedBy = (key: string, extra?: string | null) =>
		[errors[key] ? errId(key) : null, extra].filter(Boolean).join(' ') || undefined;
	const invalid = (key: string) => (errors[key] ? 'true' : undefined);
	const summary = $derived(
		Object.entries(errors).map(([key, message]) => ({
			message,
			href: `#${key === 'total' ? 'reparto' : key === 'freeSlots' ? 'free-slots' : key === 'members' ? 'familia' : idOf(key)}`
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

<section class="card" aria-labelledby="mealie-heading">
	<h2 id="mealie-heading">Mealie</h2>
	{#if data.mealie.ok}
		<p>Conectado (grupo {data.mealie.groupSlug})</p>
	{:else if data.mealieError}
		<ErrorBanner message={data.mealieError} />
	{/if}
</section>

<form method="POST" action="?/save" use:enhance={saveSubmit} novalidate>
	{#if summary.length > 0}
		<div class="summary" role="alert">
			<p><strong>Revisa los campos con errores:</strong></p>
			<ul>
				{#each summary as item (item.href)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- same-page anchor -->
					<li><a href={item.href}>{item.message}</a></li>
				{/each}
			</ul>
		</div>
	{/if}

	<fieldset
		class="card"
		id="familia"
		tabindex="-1"
		aria-describedby={describedBy('members', 'members-total')}
	>
		<legend>Familia</legend>
		{#if errors.members}<p class="error" id={errId('members')}>{errors.members}</p>{/if}
		{#each members as m, i (m.key)}
			<fieldset class="member">
				<legend>Miembro {i + 1}</legend>
				<div class="field">
					<label for="member-{m.key}-name">Nombre</label>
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
					{#if errors[`members.${i}.name`]}
						<p class="error" id={errId(`members.${i}.name`)}>{errors[`members.${i}.name`]}</p>
					{/if}
				</div>
				<div class="field">
					<label for="member-{m.key}-factor">Factor de ración</label>
					<input
						id="member-{m.key}-factor"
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
					{#if errors[`members.${i}.factor`]}
						<p class="error" id={errId(`members.${i}.factor`)}>{errors[`members.${i}.factor`]}</p>
					{/if}
				</div>
				<button type="button" disabled={members.length === 1} onclick={() => removeMember(m.key)}
					>Quitar<span class="visually-hidden"> miembro {i + 1}</span></button
				>
			</fieldset>
		{/each}
		<button type="button" bind:this={addButton} onclick={addMember}>Añadir miembro</button>
		<p class="total" id="members-total">Total: {portionsText(memberTotal)}</p>
	</fieldset>

	<fieldset
		class="card"
		id="reparto"
		tabindex="-1"
		aria-describedby={totalError ? 'quota-error' : undefined}
	>
		<legend>Reparto semanal</legend>
		<div class="grid">
			{#each TAGS as tag (tag)}
				<div class="field">
					<label for={idOf(`quota.${tag}`)}>{TAG_LABELS[tag]}</label>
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
					{#if errors[`quota.${tag}`]}
						<p class="error" id={errId(`quota.${tag}`)}>{errors[`quota.${tag}`]}</p>
					{/if}
				</div>
			{/each}
		</div>
		<fieldset id="free-slots" tabindex="-1">
			<legend>Huecos libres</legend>
			{#if errors.freeSlots}<p class="error">{errors.freeSlots}</p>{/if}
			<div class="grid">
				{#each ALL_SLOTS as slot (slotKey(slot))}
					<label class="check">
						<input type="checkbox" name="freeSlot" value={slotKey(slot)} bind:group={freeSlots} />
						{MEAL_LABELS[slot.meal]} del {dayName(slot.day).toLowerCase()}
					</label>
				{/each}
			</div>
		</fieldset>
		<p class="total">Comidas repartidas: {quotaTotal} de {TOTAL_SLOTS}</p>
		<div aria-live="polite">
			{#if totalError}<p class="error" id="quota-error">{totalError}</p>{/if}
		</div>
	</fieldset>

	<fieldset class="card">
		<legend>Variedad</legend>
		<div class="grid">
			<div class="field">
				<label for="varietyWeeks">Semanas sin repetir</label>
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
				<label for="favoriteWeight">Peso de favoritas</label>
				<input
					id="favoriteWeight"
					name="favoriteWeight"
					type="number"
					step="0.1"
					min="0.1"
					inputmode="decimal"
					bind:value={favoriteWeight}
					aria-invalid={invalid('favoriteWeight')}
					aria-describedby={describedBy('favoriteWeight')}
				/>
				{#if errors.favoriteWeight}<p class="error" id={errId('favoriteWeight')}>
						{errors.favoriteWeight}
					</p>{/if}
			</div>
			<div class="field">
				<label for="repeatWeight">Peso de repeticiones</label>
				<input
					id="repeatWeight"
					name="repeatWeight"
					type="number"
					step="0.1"
					min="0.1"
					inputmode="decimal"
					bind:value={repeatWeight}
					aria-invalid={invalid('repeatWeight')}
					aria-describedby={describedBy('repeatWeight')}
				/>
				{#if errors.repeatWeight}<p class="error" id={errId('repeatWeight')}>
						{errors.repeatWeight}
					</p>{/if}
			</div>
			<div class="field">
				<label for="midweekSessionDay">Día de la sesión entre semana</label>
				<select
					id="midweekSessionDay"
					name="midweekSessionDay"
					bind:value={midweekSessionDay}
					aria-invalid={invalid('midweekSessionDay')}
					aria-describedby={describedBy('midweekSessionDay')}
				>
					{#each [1, 2, 3, 4, 5] as d (d)}
						<option value={String(d)}>{dayName(d as 1)}</option>
					{/each}
				</select>
				{#if errors.midweekSessionDay}
					<p class="error" id={errId('midweekSessionDay')}>{errors.midweekSessionDay}</p>
				{/if}
			</div>
		</div>
	</fieldset>

	<fieldset
		class="card"
		id={idOf('requirements')}
		tabindex="-1"
		aria-describedby={describedBy('requirements', 'requirements-hint')}
	>
		<legend>Recetas</legend>
		<input type="hidden" name="requirementsShown" value="1" />
		<p id="requirements-hint">Solo recetas que sean:</p>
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

	<button type="submit" class="primary" disabled={saving.active}
		><BusyLabel busy={saving.active} idle="Guardar configuración" working="Guardando…" /></button
	>
</form>

<section class="card" aria-labelledby="export-heading">
	<h2 id="export-heading">Exportar configuración</h2>
	<p><a href={resolve('/settings/export')} download="config.json">Descargar config.json</a></p>
</section>

<section class="card" aria-labelledby="import-heading">
	<h2 id="import-heading">Importar configuración</h2>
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
</section>

<section class="card" aria-labelledby="theme-heading">
	<h2 id="theme-heading">Apariencia</h2>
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
</section>

{#if data.passwordProtected}
	<section class="card" aria-labelledby="session-heading">
		<h2 id="session-heading">Sesión</h2>
		<form method="POST" action="/login?/logout">
			<button type="submit">Cerrar sesión</button>
		</form>
	</section>
{/if}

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
	section,
	fieldset.card {
		margin: 0 0 var(--space);
	}
	fieldset {
		min-width: 0;
	}
	fieldset:not(.card) {
		margin: 0 0 var(--space);
		padding: var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	form button.primary {
		margin-bottom: var(--space);
	}
	legend {
		padding: 0 0.25rem;
		font-weight: 700;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
		gap: 0 var(--space);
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
