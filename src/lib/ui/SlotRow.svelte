<script lang="ts">
	import { enhance } from '$app/forms';
	import { slotKey } from '#lib/core/slot-key.ts';
	import type { PlannedSlot, Slot } from '#lib/core/types.ts';
	import Icon from './Icon.svelte';
	import { i18n } from '#lib/i18n/context.ts';
	import type { SlotActions } from './slot-actions.svelte.ts';

	interface Props {
		slot: Slot;
		planned: PlannedSlot | undefined; // undefined: generation could not fill the slot
		recipe: { name: string } | undefined;
		actions: SlotActions;
		weekStart: string;
		locked: boolean;
		noAlternative?: boolean;
		readonly?: boolean;
		onOpen?: (key: string) => void;
	}
	let {
		slot,
		planned,
		recipe,
		actions,
		weekStart,
		locked,
		noAlternative = false,
		readonly = false,
		onOpen
	}: Props = $props();
	const t = i18n();

	const key = $derived(slotKey(slot));
	const meal = $derived(t.l.meals[slot.meal]);
	// Extra screen-reader context so the repeated swap/pin buttons are distinguishable.
	const where = $derived(t.l.slotWhere(weekStart, slot));
	const swapping = $derived(actions.swapping);
	const pinning = $derived(actions.pinning);
</script>

<article class="slot" data-slot={key} aria-labelledby="slot-{key}">
	<h3 id="slot-{key}">{meal}</h3>
	<div class="body">
		{#if !planned}
			<p class="name">{t.m.slot.noDish}</p>
			<p class="visually-hidden">{t.m.slot.noRecipe(where)}</p>
		{:else}
			{#if swapping.active}
				<div class="skeleton" aria-hidden="true"></div>
			{:else if recipe && onOpen}
				<button type="button" class="name" onclick={() => onOpen(key)}>{recipe.name}</button>
			{:else}
				<p class="name">{recipe?.name ?? t.m.slot.recipeUnavailable}</p>
			{/if}
			<p class="chips">
				<span class="chip">{t.l.tags[planned.quotaTag]}</span>
				{#if planned.freezerItemId !== null}
					<span class="chip">{t.m.slot.fromFreezer}</span>
				{/if}
			</p>
			{#if noAlternative}
				<p class="no-alternative">{t.m.slot.noAlternative}</p>
			{/if}
		{/if}
	</div>
	{#if planned && !readonly}
		<div class="actions">
			<form method="POST" action="?/swap&week={weekStart}" use:enhance={actions.swap}>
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
					<span class="visually-hidden">{t.m.slot.swap} {where}</span>
				</button>
			</form>
			<form method="POST" action="?/pin&week={weekStart}" use:enhance={actions.pin}>
				<input type="hidden" name="slot" value={key} />
				<button
					class="icon-button"
					aria-pressed={planned.pinned}
					disabled={locked || pinning.active}
					aria-busy={pinning.active ? 'true' : undefined}
				>
					{#if pinning.active}
						<span class="spinner" aria-hidden="true"></span>
					{:else}
						<Icon name="pin" size={20} />
					{/if}
					<span class="visually-hidden">
						{planned.pinned ? t.m.slot.pinned : t.m.slot.pin}
						{where}
					</span>
				</button>
			</form>
		</div>
	{/if}
</article>

<style>
	.no-alternative {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.875rem;
	}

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
