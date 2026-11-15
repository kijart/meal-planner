<script lang="ts">
	import { enhance } from '$app/forms';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import FreezerRow from '#lib/ui/FreezerRow.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const addForm = $derived(form && 'action' in form && form.action === 'add' ? form : null);
	const addErrors = $derived(addForm?.errors ?? {});
	const rowForm = $derived(form && 'action' in form && form.action === 'portions' ? form : null);
	const generalError = $derived(
		!data.mealieError && form && 'error' in form ? (form.error as string) : null
	);

	const adding = createPending();
</script>

<svelte:head>
	<title>Congelador · Meal Planner</title>
</svelte:head>

<h1>Congelador</h1>

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if generalError}
	<ErrorBanner message={generalError} />
{/if}

<section class="card" aria-labelledby="add-heading">
	<h2 id="add-heading">Añadir al congelador</h2>
	<form method="POST" action="?/add" use:enhance={adding.submit} novalidate>
		<div class="field">
			{#if data.recipes}
				<label for="dish">Plato</label>
				<select
					id="dish"
					name="recipeId"
					aria-invalid={addErrors.dish ? 'true' : undefined}
					aria-describedby={addErrors.dish ? 'dish-error' : undefined}
				>
					<option value="">Elige un plato</option>
					{#each data.recipes as r (r.id)}
						<option value={r.id} selected={addForm?.values.recipeId === r.id}>{r.name}</option>
					{/each}
				</select>
			{:else}
				<label for="dish">Plato</label>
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
			<label for="add-portions">Raciones</label>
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
			<label for="frozen-on">Congelado el (opcional)</label>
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
			><BusyLabel busy={adding.active} idle="Añadir" working="Añadiendo…" /></button
		>
	</form>
</section>

<h2 class="inventory">Inventario</h2>
{#if data.items.length === 0}
	<p>El congelador está vacío</p>
{:else}
	<div class="scroll">
		<table>
			<caption>Platos en el congelador, ordenados por fecha de consumo</caption>
			<thead>
				<tr>
					<th scope="col">Plato</th>
					<th scope="col">Raciones</th>
					<th scope="col">Congelado</th>
					<th scope="col">Consumir antes de</th>
					<th scope="col">Reservado para</th>
					<th scope="col">Acciones</th>
				</tr>
			</thead>
			<tbody>
				{#each data.items as item (item.id)}
					{@const mine = rowForm?.id === item.id ? rowForm : null}
					<FreezerRow {item} today={data.today} error={mine?.errors.portions} raw={mine?.raw} />
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	section {
		margin-bottom: var(--space);
	}
	.inventory {
		margin-top: calc(var(--space) * 1.5);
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
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	caption {
		text-align: left;
		padding-bottom: 0.5rem;
		color: var(--muted);
	}
	th {
		padding: 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
	}

	@media (max-width: 47.99rem) {
		.scroll {
			overflow-x: visible;
		}
		table,
		caption,
		tbody,
		th {
			display: block;
		}
		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
