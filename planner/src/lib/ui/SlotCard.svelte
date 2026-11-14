<script lang="ts">
	import { enhance } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import type { PlannedSlot, Slot } from '#lib/core/types.ts';
	import { MEAL_LABELS, TAG_LABELS } from './labels';

	interface Props {
		slot: Slot;
		planned: PlannedSlot | undefined; // undefined: generation could not fill the slot
		recipe: { name: string; slug: string } | undefined;
		recipeBaseUrl: string | null;
		weekStart: string;
	}
	let { slot, planned, recipe, recipeBaseUrl, weekStart }: Props = $props();

	const key = $derived(slotKey(slot));
	const meal = $derived(MEAL_LABELS[slot.meal]);
	// Extra screen-reader context so the repeated "Cambiar"/"Fijar" buttons are distinguishable.
	const where = $derived(`${meal.toLowerCase()} del ${dayName(slot.day).toLowerCase()}`);
	const href = $derived(
		recipe && recipeBaseUrl ? `${recipeBaseUrl}${encodeURIComponent(recipe.slug)}` : null
	);
</script>

<article class="slot" data-slot={key} aria-labelledby="slot-{key}">
	<h3 id="slot-{key}">{meal}</h3>
	{#if !planned}
		<p class="name">Sin plato</p>
		<p class="visually-hidden">No hay receta para la {where}</p>
	{:else if planned.kind === 'free'}
		<p class="name">Libre</p>
	{:else}
		<p class="name">
			{#if href}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external Mealie link -->
				<a {href} rel="external">{recipe?.name}</a>
			{:else}
				{recipe?.name ?? 'Receta no disponible'}
			{/if}
		</p>
		<p class="badges">
			<span class="badge">{TAG_LABELS[planned.quotaTag]}</span>
			{#if planned.freezerItemId !== null}
				<span class="badge">Del congelador</span>
			{/if}
		</p>
		<div class="buttons">
			<form method="POST" action="?/swap&semana={weekStart}" use:enhance>
				<input type="hidden" name="slot" value={key} />
				<button disabled={planned.pinned}
					>Cambiar<span class="visually-hidden"> {where}</span></button
				>
			</form>
			<form method="POST" action="?/pin&semana={weekStart}" use:enhance>
				<input type="hidden" name="slot" value={key} />
				<button aria-pressed={planned.pinned}
					>{planned.pinned ? 'Fijado' : 'Fijar'}<span class="visually-hidden">
						{where}</span
					></button
				>
			</form>
		</div>
	{/if}
</article>

<style>
	.slot {
		padding: 0.75rem var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}

	h3 {
		margin: 0;
		color: var(--muted);
		font-size: 0.875rem;
		font-weight: 600;
		text-transform: uppercase;
	}

	.name {
		margin: 0.25rem 0;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0 0 0.5rem;
	}

	.badge {
		padding: 0 0.5rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		font-size: 0.875rem;
	}

	.buttons {
		display: flex;
		gap: 0.5rem;
	}
</style>
