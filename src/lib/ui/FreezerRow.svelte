<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { FreezerItem } from '#lib/core/types.ts';
	import BusyLabel from './BusyLabel.svelte';
	import { expiresSoon } from '#lib/ui/labels.ts';
	import { i18n } from '#lib/i18n/context.ts';
	import { notify } from './live-status.svelte.ts';
	import { showToast } from './toast.svelte.ts';
	import { createPending } from './pending.svelte.ts';

	const t = i18n();

	let {
		item,
		today,
		error,
		raw
	}: { item: FreezerItem; today: string; error?: string; raw?: string } = $props();

	let confirming = $state(false);
	let confirmButton = $state<HTMLButtonElement>();
	let removeButton = $state<HTMLButtonElement>();
	let portionsForm = $state<HTMLFormElement>();
	// Without JavaScript the typed portions need a visible save button; with it they save on change.
	let scripted = $state(false);
	onMount(() => (scripted = true));

	const saving = createPending();
	let row = $state<HTMLLIElement>();
	// Where focus goes if this row disappears: the same button on a neighbour, else the add form.
	let fallbackFocus: HTMLElement | null = null;
	const stepping = createPending({
		after: (result) => {
			if (result.type !== 'success') return;
			if (row?.isConnected) {
				notify(`${item.recipeName}: ${t.l.portionsText(item.portions)}`);
				return;
			}
			notify(t.m.freezer.gone(item.recipeName));
			showToast(t.m.freezer.gone(item.recipeName));
			fallbackFocus?.focus();
		}
	});
	// SvelteKit moves focus to the page start after a successful action; keep it on −/＋ instead.
	const stepSubmit: SubmitFunction = async (input) => {
		const neighbour = row?.nextElementSibling ?? row?.previousElementSibling;
		fallbackFocus =
			neighbour?.querySelector<HTMLElement>('.step') ??
			document.querySelector<HTMLElement>('.add summary');
		const done = await stepping.submit(input);
		return (
			done &&
			((opts) =>
				done({
					...opts,
					update: () => (opts.result.type === 'success' ? invalidateAll() : opts.update())
				}))
		);
	};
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

<li class="card" data-item={item.id} bind:this={row}>
	<div class="top">
		<h3 class="dish-name">{item.recipeName}</h3>
		<div class="stepper">
			<form method="POST" action="?/step" use:enhance={stepSubmit}>
				<input type="hidden" name="id" value={item.id} />
				<input type="hidden" name="delta" value="-1" />
				<button
					type="submit"
					class="step"
					aria-disabled={stepping.active}
					aria-label={t.m.freezer.removePortion(item.recipeName)}
				>
					−
				</button>
			</form>
			<form
				method="POST"
				action="?/portions"
				use:enhance={saving.submit}
				novalidate
				bind:this={portionsForm}
			>
				<input type="hidden" name="id" value={item.id} />
				<input
					name="portions"
					type="number"
					step="0.1"
					min="0"
					inputmode="decimal"
					aria-label={t.m.freezer.portionsOf(item.recipeName)}
					value={error !== undefined && raw !== undefined ? raw : item.portions}
					aria-invalid={error ? 'true' : undefined}
					aria-describedby={error ? `portions-error-${item.id}` : undefined}
					onchange={() => portionsForm?.requestSubmit()}
				/>
				{#if !scripted}
					<button type="submit">
						{t.m.common.save}<span class="visually-hidden">
							{t.m.freezer.savePortionsOf(item.recipeName)}
						</span>
					</button>
				{/if}
			</form>
			<form method="POST" action="?/step" use:enhance={stepSubmit}>
				<input type="hidden" name="id" value={item.id} />
				<input type="hidden" name="delta" value="1" />
				<button
					type="submit"
					class="step"
					aria-disabled={stepping.active}
					aria-label={t.m.freezer.addPortion(item.recipeName)}
				>
					＋
				</button>
			</form>
		</div>
	</div>
	{#if error}<p class="error" id="portions-error-{item.id}">{error}</p>{/if}

	<ul class="chips">
		<li class="chip">{t.m.freezer.frozen(t.l.shortDateText(item.frozenOn, today))}</li>
		{#if expiresSoon(item.bestBefore, today)}
			<li class="chip danger">
				{t.m.freezer.expiresSoon(t.l.shortDateText(item.bestBefore, today))}
			</li>
		{:else}
			<li class="chip">{t.m.freezer.bestBefore(t.l.shortDateText(item.bestBefore, today))}</li>
		{/if}
		{#if item.reservedFor}
			<li class="chip info">{t.m.freezer.reserved(t.l.reservedText(item.reservedFor))}</li>
		{/if}
	</ul>

	<div class="actions">
		{#if confirming}
			<form method="POST" action="?/remove" use:enhance={removing.submit} class="inline">
				<input type="hidden" name="id" value={item.id} />
				<button type="submit" class="danger" disabled={removing.active} bind:this={confirmButton}>
					<BusyLabel
						busy={removing.active}
						idle={t.m.common.confirm}
						working={t.m.freezer.removing}
					/><span class="visually-hidden"> {t.m.freezer.removeWhat(item.recipeName)}</span>
				</button>
				<button type="button" disabled={removing.active} onclick={cancel}>
					{t.m.common.cancel}<span class="visually-hidden">
						{t.m.freezer.removeWhat(item.recipeName)}
					</span>
				</button>
			</form>
		{:else}
			<button type="button" class="link" onclick={ask} bind:this={removeButton}>
				{t.m.freezer.remove}<span class="visually-hidden"> {item.recipeName}</span>
			</button>
		{/if}
	</div>
</li>

<style>
	.card {
		margin: 0;
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.dish-name {
		margin: 0;
		font-size: 1.0625rem;
		overflow-wrap: anywhere;
	}

	.stepper {
		display: flex;
		flex: none;
		align-items: stretch;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
	}

	.stepper > :first-child .step {
		border-radius: var(--radius) 0 0 var(--radius);
	}

	.stepper > :last-child .step {
		border-radius: 0 var(--radius) var(--radius) 0;
	}

	.stepper form {
		display: flex;
	}

	.step {
		min-width: 2.75rem;
		min-height: 2.75rem;
		border: 0;
		background: var(--skeleton);
		color: var(--text);
		font-size: 1.25rem;
		font-weight: 700;
	}

	.stepper input {
		width: 3.75rem;
		min-height: 2.75rem;
		border: 0;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		text-align: center;
	}

	.stepper input[aria-invalid='true'] {
		outline: 2px solid var(--danger);
		outline-offset: -2px;
	}

	.error {
		margin: 0.25rem 0 0;
		color: var(--danger);
		font-weight: 600;
	}

	.chips {
		margin-top: 0.5rem;
	}

	.actions {
		margin-top: 0.5rem;
	}

	.inline {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.link {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
	}
</style>
