<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import type { FreezerItem } from '#lib/core/types.ts';
	import BusyLabel from './BusyLabel.svelte';
	import { dateText, expiresSoon, portionsText, reservedText } from './labels.ts';
	import { createPending } from './pending.svelte.ts';

	let {
		item,
		today,
		error,
		raw
	}: { item: FreezerItem; today: string; error?: string; raw?: string } = $props();

	let confirming = $state(false);
	let confirmButton = $state<HTMLButtonElement>();
	let removeButton = $state<HTMLButtonElement>();

	const saving = createPending();
	const removing = createPending({
		after: async (result) => {
			confirming = false;
			if (result.type === 'success') return;
			await tick();
			removeButton?.focus();
		}
	});

	function ask() {
		confirming = true;
		// Wait for the swap to render, then move focus to the new button.
		queueMicrotask(() => requestAnimationFrame(() => confirmButton?.focus()));
	}
	function cancel() {
		confirming = false;
		queueMicrotask(() => requestAnimationFrame(() => removeButton?.focus()));
	}
</script>

<tr class="card" data-item={item.id}>
	<th scope="row">{item.recipeName}</th>
	<td class="portions">
		<form method="POST" action="?/portions" use:enhance={saving.submit} novalidate class="inline">
			<input type="hidden" name="id" value={item.id} />
			<label class="visually-hidden" for="portions-{item.id}">Raciones de {item.recipeName}</label>
			<input
				id="portions-{item.id}"
				name="portions"
				type="number"
				step="0.1"
				min="0"
				inputmode="decimal"
				value={error !== undefined && raw !== undefined ? raw : item.portions}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? `portions-error-${item.id}` : `portions-hint-${item.id}`}
			/>
			<button type="submit" disabled={saving.active}
				><BusyLabel busy={saving.active} idle="Guardar" working="Guardando…" /><span
					class="visually-hidden"
				>
					raciones de {item.recipeName}</span
				></button
			>
		</form>
		<p class="hint" id="portions-hint-{item.id}">{portionsText(item.portions)}</p>
		{#if error}<p class="error" id="portions-error-{item.id}">{error}</p>{/if}
	</td>
	<td data-label="Congelado">{dateText(item.frozenOn)}</td>
	<td data-label="Consumir antes de">
		{dateText(item.bestBefore)}
		{#if expiresSoon(item.bestBefore, today)}
			<strong class="soon">Caduca pronto</strong>
		{/if}
	</td>
	<td data-label="Reservado para">{reservedText(item.reservedFor)}</td>
	<td class="actions">
		{#if confirming}
			<form method="POST" action="?/remove" use:enhance={removing.submit} class="inline">
				<input type="hidden" name="id" value={item.id} />
				<button type="submit" class="danger" disabled={removing.active} bind:this={confirmButton}
					><BusyLabel busy={removing.active} idle="Confirmar" working="Quitando…" /><span
						class="visually-hidden"
					>
						quitar {item.recipeName}</span
					></button
				>
				<button type="button" disabled={removing.active} onclick={cancel}
					>Cancelar<span class="visually-hidden"> quitar {item.recipeName}</span></button
				>
			</form>
		{:else}
			<button type="button" onclick={ask} bind:this={removeButton}
				>Quitar<span class="visually-hidden"> {item.recipeName}</span></button
			>
		{/if}
	</td>
</tr>

<style>
	input {
		min-height: 2.75rem;
		padding: 0 0.5rem;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	input[aria-invalid='true'] {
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
		tr,
		th,
		td {
			display: block;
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
