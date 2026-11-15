<script lang="ts">
	import { enhance } from '$app/forms';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { dateText, expiresSoon, portionsText, reservedText } from '#lib/ui/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const addForm = $derived(form && 'action' in form && form.action === 'add' ? form : null);
	const addErrors = $derived(addForm?.errors ?? {});
	const rowForm = $derived(form && 'action' in form && form.action === 'portions' ? form : null);
	const generalError = $derived(
		!data.mealieError && form && 'error' in form ? (form.error as string) : null
	);

	const adding = createPending();

	let confirmingId = $state<number | null>(null);
	const confirmButtons: Record<number, HTMLButtonElement | undefined> = {};
	const removeButtons: Record<number, HTMLButtonElement | undefined> = {};

	function ask(id: number) {
		confirmingId = id;
		// Wait for the swap to render, then move focus to the new button.
		queueMicrotask(() => requestAnimationFrame(() => confirmButtons[id]?.focus()));
	}
	function cancel(id: number) {
		confirmingId = null;
		queueMicrotask(() => requestAnimationFrame(() => removeButtons[id]?.focus()));
	}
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
					{@const err = rowForm?.id === item.id ? rowForm.errors.portions : undefined}
					<tr class="card" data-item={item.id}>
						<th scope="row">{item.recipeName}</th>
						<td class="portions">
							<form method="POST" action="?/portions" use:enhance novalidate class="inline">
								<input type="hidden" name="id" value={item.id} />
								<label class="visually-hidden" for="portions-{item.id}"
									>Raciones de {item.recipeName}</label
								>
								<input
									id="portions-{item.id}"
									name="portions"
									type="number"
									step="0.1"
									min="0"
									inputmode="decimal"
									value={err !== undefined && rowForm ? rowForm.raw : item.portions}
									aria-invalid={err ? 'true' : undefined}
									aria-describedby={err ? `portions-error-${item.id}` : `portions-hint-${item.id}`}
								/>
								<button type="submit"
									>Guardar<span class="visually-hidden">
										raciones de {item.recipeName}</span
									></button
								>
							</form>
							<p class="hint" id="portions-hint-{item.id}">{portionsText(item.portions)}</p>
							{#if err}<p class="error" id="portions-error-{item.id}">{err}</p>{/if}
						</td>
						<td data-label="Congelado">{dateText(item.frozenOn)}</td>
						<td data-label="Consumir antes de">
							{dateText(item.bestBefore)}
							{#if expiresSoon(item.bestBefore, data.today)}
								<strong class="soon">Caduca pronto</strong>
							{/if}
						</td>
						<td data-label="Reservado para">{reservedText(item.reservedFor)}</td>
						<td class="actions">
							{#if confirmingId === item.id}
								<form
									method="POST"
									action="?/remove"
									use:enhance={() =>
										async ({ update }) => {
											confirmingId = null;
											await update();
										}}
									class="inline"
								>
									<input type="hidden" name="id" value={item.id} />
									<button type="submit" class="danger" bind:this={confirmButtons[item.id]}
										>Confirmar<span class="visually-hidden"> quitar {item.recipeName}</span></button
									>
									<button type="button" onclick={() => cancel(item.id)}
										>Cancelar<span class="visually-hidden"> quitar {item.recipeName}</span></button
									>
								</form>
							{:else}
								<button
									type="button"
									onclick={() => ask(item.id)}
									bind:this={removeButtons[item.id]}
									>Quitar<span class="visually-hidden"> {item.recipeName}</span></button
								>
							{/if}
						</td>
					</tr>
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
		border: 1px solid var(--border);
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
	.hint {
		margin: 0.25rem 0 0;
		color: var(--muted);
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
	th,
	td {
		padding: 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}
	.inline {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.soon {
		display: block;
		color: var(--danger);
	}
	tr.card {
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
	}

	@media (max-width: 47.99rem) {
		.scroll {
			overflow-x: visible;
		}
		table,
		caption,
		tbody,
		tr,
		th,
		td {
			display: block;
		}
		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		tr.card {
			margin-bottom: var(--space);
			padding: var(--space);
			border: 1px solid var(--border);
			border-radius: var(--radius-card);
			background: var(--surface);
		}
		th,
		td {
			padding: 0.25rem 0;
			border: 0;
		}
		th[scope='row'] {
			font-size: 1.125rem;
			overflow-wrap: anywhere;
		}
		td[data-label]::before {
			content: attr(data-label) ': ';
			font-weight: 600;
		}
		td.actions {
			padding-top: 0.5rem;
		}
	}
</style>
