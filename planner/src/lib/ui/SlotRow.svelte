<script lang="ts">
	import { enhance } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import type { PlannedSlot, Slot } from '#lib/core/types.ts';
	import { announce } from './live-status.svelte.ts';
	import Icon from './Icon.svelte';
	import { MEAL_LABELS, TAG_LABELS } from './labels';
	import { createPending } from './pending.svelte.ts';

	interface Props {
		slot: Slot;
		planned: PlannedSlot | undefined; // undefined: generation could not fill the slot
		recipe: { name: string; slug: string } | undefined;
		recipeBaseUrl?: string | null;
		weekStart: string;
		locked: boolean;
		onOpen?: (key: string) => void;
	}
	let { slot, planned, recipe, recipeBaseUrl = null, weekStart, locked, onOpen }: Props = $props();

	const key = $derived(slotKey(slot));
	const meal = $derived(MEAL_LABELS[slot.meal]);
	// Extra screen-reader context so the repeated "Cambiar"/"Fijar" buttons are distinguishable.
	const where = $derived(`${meal.toLowerCase()} del ${dayName(slot.day).toLowerCase()}`);
	const href = $derived(
		recipe && recipeBaseUrl ? `${recipeBaseUrl}${encodeURIComponent(recipe.slug)}` : null
	);

	const swapping = createPending();
	const pinning = createPending();
</script>

<article class="slot" data-slot={key} aria-labelledby="slot-{key}">
	<h3 id="slot-{key}">{meal}</h3>
	<div class="body">
		{#if !planned}
			<p class="name">Sin plato</p>
			<p class="visually-hidden">No hay receta para la {where}</p>
		{:else if planned.kind === 'free'}
			<p class="name">Libre</p>
		{:else}
			{#if swapping.active}
				<div class="skeleton" aria-hidden="true"></div>
			{:else if recipe && onOpen}
				<button type="button" class="name" onclick={() => onOpen(key)}>{recipe.name}</button>
			{:else}
				<p class="name">{recipe?.name ?? 'Receta no disponible'}</p>
			{/if}
			<p class="chips">
				<span class="chip">{TAG_LABELS[planned.quotaTag]}</span>
				{#if planned.freezerItemId !== null}
					<span class="chip">Del congelador</span>
				{/if}
			</p>
		{/if}
	</div>
	{#if planned?.kind === 'recipe'}
		<div class="actions">
			{#if href}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external Mealie link -->
				<a class="icon-button" {href} rel="external" aria-label="Abrir {recipe?.name} en Mealie">
					<Icon name="external" size={20} />
				</a>
			{/if}
			<form
				method="POST"
				action="?/swap&week={weekStart}"
				use:enhance={(input) => {
					const done = swapping.submit(input);
					if (done) announce(`Cambiando ${where}…`);
					return done;
				}}
			>
				<input type="hidden" name="slot" value={key} />
				<button
					class="icon-button"
					disabled={planned.pinned || locked}
					aria-busy={swapping.active ? 'true' : undefined}
				>
					{#if swapping.active}
						<span class="spinner" aria-hidden="true"></span>
					{:else}
						<Icon name="swap" size={20} />
					{/if}
					<span class="visually-hidden">Cambiar {where}</span>
				</button>
			</form>
			<form method="POST" action="?/pin&week={weekStart}" use:enhance={pinning.submit}>
				<input type="hidden" name="slot" value={key} />
				<button class="icon-button" aria-pressed={planned.pinned} disabled={locked}>
					<Icon name="pin" size={20} />
					<span class="visually-hidden">{planned.pinned ? 'Fijado' : 'Fijar'} {where}</span>
				</button>
			</form>
		</div>
	{/if}
</article>

<style>
	.slot {
		display: grid;
		grid-template-columns: 4rem 1fr auto;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0;
		border-top: 1px solid var(--border);
	}

	h3 {
		margin: 0;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
	}

	.body {
		min-width: 0;
	}

	.name {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		min-height: 0;
		font: inherit;
		font-weight: 600;
		text-align: start;
	}

	button.name {
		min-height: 2.75rem;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.skeleton {
		height: 1.25rem;
		width: 85%;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0.125rem 0 0;
	}

	.chip {
		padding: 0 0.5rem;
		border-radius: 999px;
		background: var(--skeleton);
		font-size: 0.75rem;
	}

	.actions {
		display: flex;
		gap: 0.25rem;
	}

	.icon-button[aria-pressed='true'] {
		border-color: var(--accent);
	}

	.icon-button:disabled {
		opacity: 0.5;
	}
</style>
