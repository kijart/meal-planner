<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import FreezerRow from '#lib/ui/FreezerRow.svelte';
	import { round2 } from '#lib/core/portions.ts';
	import { i18n } from '#lib/i18n/context.ts';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = i18n();

	const addForm = $derived(form && 'action' in form && form.action === 'add' ? form : null);
	const addErrors = $derived(addForm?.errors ?? {});
	const rowForm = $derived(form && 'action' in form && form.action === 'portions' ? form : null);
	const generalError = $derived(
		!data.mealieError && form && 'error' in form ? (form.error as string) : null
	);

	const adding = createPending();
	// Stays as the user left it; a failed add opens it to show the errors.
	let addOpen = $state(untrack(() => addForm !== null));
	$effect(() => {
		if (addForm) addOpen = true;
	});

	const total = $derived(round2(data.items.reduce((sum, i) => sum + i.portions, 0)));
	const totalText = $derived(t.m.freezer.total(data.items.length, t.l.portionsText(total)));
</script>

<svelte:head>
	<title>{t.m.app.title(t.m.freezer.title)}</title>
</svelte:head>

<h1>{t.m.freezer.title}</h1>

{#if !data.nav.freezer}
	<p class="notice">
		{t.m.freezer.dailyNotice}
		<a href={resolve('/settings')}>{t.m.nav.settings}</a>
	</p>
{/if}

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if generalError}
	<ErrorBanner message={generalError} />
{/if}

{#if data.items.length === 0}
	<p>{t.m.freezer.empty}</p>
{:else}
	<p class="summary">{totalText}</p>
{/if}

<details class="card add" bind:open={addOpen}>
	<summary>＋ {t.m.freezer.addTitle}</summary>
	<form method="POST" action="?/add" use:enhance={adding.submit} novalidate>
		<div class="field">
			{#if data.recipes}
				<label for="dish">{t.m.freezer.dish}</label>
				<select
					id="dish"
					name="recipeId"
					aria-invalid={addErrors.dish ? 'true' : undefined}
					aria-describedby={addErrors.dish ? 'dish-error' : undefined}
				>
					<option value="">{t.m.freezer.pickDish}</option>
					{#each data.recipes as r (r.id)}
						<option value={r.id} selected={addForm?.values.recipeId === r.id}>{r.name}</option>
					{/each}
				</select>
			{:else}
				<label for="dish">{t.m.freezer.dish}</label>
				<input
					id="dish"
					name="name"
					type="text"
					autocomplete="off"
					value={addForm?.values.name ?? ''}
					aria-invalid={addErrors.dish ? 'true' : undefined}
					aria-describedby={addErrors.dish ? 'dish-error' : undefined}
				/>
			{/if}
			{#if addErrors.dish}<p class="error" id="dish-error">{addErrors.dish}</p>{/if}
		</div>
		<div class="field">
			<label for="add-portions">{t.m.freezer.portions}</label>
			<input
				id="add-portions"
				name="portions"
				type="number"
				step="0.1"
				min="0"
				inputmode="decimal"
				value={addForm?.values.portions ?? ''}
				aria-invalid={addErrors.portions ? 'true' : undefined}
				aria-describedby={addErrors.portions ? 'add-portions-error' : undefined}
			/>
			{#if addErrors.portions}<p class="error" id="add-portions-error">{addErrors.portions}</p>{/if}
		</div>
		<div class="field">
			<label for="frozen-on">{t.m.freezer.frozenOnOptional}</label>
			<input
				id="frozen-on"
				name="frozenOn"
				type="date"
				value={addForm?.values.frozenOn ?? ''}
				aria-invalid={addErrors.frozenOn ? 'true' : undefined}
				aria-describedby={addErrors.frozenOn ? 'frozen-on-error' : undefined}
			/>
			{#if addErrors.frozenOn}<p class="error" id="frozen-on-error">{addErrors.frozenOn}</p>{/if}
		</div>
		<button type="submit" class="primary" disabled={adding.active}
			><BusyLabel
				busy={adding.active}
				idle={t.m.freezer.add}
				working={t.m.freezer.adding}
			/></button
		>
	</form>
</details>

{#if data.items.length > 0}
	<h2 class="visually-hidden">{t.m.freezer.listHeading}</h2>
	<ul class="items">
		{#each data.items as item (item.id)}
			{@const mine = rowForm?.id === item.id ? rowForm : null}
			<FreezerRow {item} today={data.today} error={mine?.errors.portions} raw={mine?.raw} />
		{/each}
	</ul>
{/if}

<style>
	.notice {
		margin: 0 0 var(--space);
		padding: 0.5rem var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}

	.summary {
		margin: 0 0 var(--space);
		color: var(--muted);
		font-weight: 600;
	}

	.add {
		margin-bottom: var(--space);
	}

	.add summary {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		color: var(--accent);
		font-weight: 600;
		cursor: pointer;
	}

	.add[open] summary {
		margin-bottom: var(--space);
	}

	.items {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 64rem) {
		.items {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.field {
		margin-bottom: var(--space);
	}
	label {
		display: block;
		font-weight: 600;
	}
	input,
	select {
		min-height: 2.75rem;
		padding: 0 0.5rem;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	/* A select is as wide as its longest option; long Mealie names must not widen the page. */
	select {
		width: 100%;
		max-width: 100%;
		text-overflow: ellipsis;
	}
	input[aria-invalid='true'],
	select[aria-invalid='true'] {
		border-color: var(--danger);
		border-width: 2px;
	}
	.error {
		margin: 0.25rem 0 0;
		color: var(--danger);
		font-weight: 600;
	}
</style>
