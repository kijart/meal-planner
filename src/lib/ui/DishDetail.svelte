<script lang="ts">
	import { enhance } from '$app/forms';
	import { slotDate, weekdayOf } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import type { Day, PlannedSlot, Slot } from '#lib/core/types.ts';
	import Icon from './Icon.svelte';
	import { i18n } from '#lib/i18n/context.ts';
	import type { SlotActions } from './slot-actions.svelte.ts';

	interface Props {
		slot: Slot;
		planned: Extract<PlannedSlot, { kind: 'recipe' }>;
		recipe: {
			name: string;
			slug: string;
			fridgeDays: number | null;
			freezable: boolean | null;
			toddlerNotes: string | null;
			imageUrl: string | null;
		};
		cooking: { cookDay: Day | null; fromFreezer: boolean; thawOn: string | null } | undefined;
		recipeBaseUrl: string | null;
		weekStart: string;
		locked: boolean;
		readonly?: boolean;
		actions: SlotActions;
		onClose: () => void;
		/** `aside` when it takes the summary's place in the side column. */
		as?: 'aside' | 'section';
		headingEl?: HTMLHeadingElement;
	}
	let {
		slot,
		planned,
		recipe,
		cooking,
		recipeBaseUrl,
		weekStart,
		locked,
		readonly = false,
		actions,
		onClose,
		as = 'section',
		headingEl = $bindable()
	}: Props = $props();
	const t = i18n();

	const key = $derived(slotKey(slot));
	const where = $derived(t.l.slotWhere(weekStart, slot));
	const swapping = $derived(actions.swapping.active);
	const pinning = $derived(actions.pinning.active);
	const context = $derived(
		[
			`${t.l.dayName(weekdayOf(slotDate(weekStart, slot)))} ${Number(slotDate(weekStart, slot).slice(-2))}`,
			t.l.meals[slot.meal],
			t.l.tags[planned.quotaTag]
		].join(' · ')
	);
	const href = $derived(
		recipeBaseUrl ? `${recipeBaseUrl}${encodeURIComponent(recipe.slug)}` : null
	);
</script>

<!-- The sheet's dialog carries the label; only the side panel labels itself. -->
<svelte:element
	this={as}
	class="detail"
	aria-labelledby={as === 'aside' ? `dish-${key}` : undefined}
>
	<button type="button" class="icon-button close" onclick={onClose}>
		<Icon name="close" size={20} />
		<span class="visually-hidden">{t.m.common.close}</span>
	</button>
	{#if recipe.imageUrl}
		{#if swapping}
			<div class="skeleton photo" aria-hidden="true"></div>
		{:else}
			<img class="photo" src={recipe.imageUrl} alt="" loading="lazy" />
		{/if}
	{/if}
	<p class="context">{context}</p>
	<h2 id="dish-{key}" tabindex="-1" bind:this={headingEl}>
		{#if swapping}
			<span class="visually-hidden">{recipe.name}</span>
			<span class="skeleton title" aria-hidden="true"></span>
		{:else}
			{recipe.name}
		{/if}
	</h2>
	<ul class="facts">
		{#if cooking?.fromFreezer}
			<li>{t.m.slot.outOfFreezer}</li>
			{#if cooking.thawOn}
				<li>{t.l.thawText(cooking.thawOn)}</li>
			{/if}
		{:else if cooking?.cookDay != null}
			<li>{t.l.cookingText(weekStart, cooking.cookDay)}</li>
		{/if}
		{#if recipe.freezable !== null && recipe.fridgeDays !== null}
			<li>{t.l.keepingText(recipe.freezable, recipe.fridgeDays)}</li>
		{/if}
		{#if recipe.toddlerNotes}
			<li>{t.m.slot.forBaby}: {recipe.toddlerNotes}</li>
		{/if}
	</ul>
	{#if !readonly}
		<div class="actions">
			<form method="POST" action="?/swap&week={weekStart}" use:enhance={actions.swap}>
				<input type="hidden" name="slot" value={key} />
				<button disabled={planned.pinned || locked} aria-busy={swapping ? 'true' : undefined}>
					{#if swapping}
						<span class="spinner" aria-hidden="true"></span>
					{:else}
						<Icon name="swap" size={20} />
					{/if}
					{t.m.slot.swap}<span class="visually-hidden"> {where}</span>
				</button>
			</form>
			<form method="POST" action="?/pin&week={weekStart}" use:enhance={actions.pin}>
				<input type="hidden" name="slot" value={key} />
				<button
					aria-pressed={planned.pinned}
					disabled={locked || pinning}
					aria-busy={pinning ? 'true' : undefined}
				>
					{#if pinning}
						<span class="spinner" aria-hidden="true"></span>
					{:else}
						<Icon name="pin" size={20} />
					{/if}
					{planned.pinned ? t.m.slot.pinned : t.m.slot.pin}<span class="visually-hidden">
						{where}
					</span>
				</button>
			</form>
		</div>
	{/if}
	{#if href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external Mealie link -->
		<a class="mealie" {href} target="_blank" rel="external noopener noreferrer">
			{t.m.slot.openInMealie}
			<Icon name="external" size={18} /><span class="visually-hidden"> {t.m.common.newTab}</span>
		</a>
	{/if}
</svelte:element>

<style>
	.detail {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.close {
		position: absolute;
		top: 0;
		right: 0;
		z-index: 1;
		/* Stays visible over any photo, light or dark. */
		border-color: var(--text);
	}

	.photo {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--radius);
		background: var(--skeleton);
	}

	.context {
		margin: 0;
		padding-right: 3rem;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.photo + .context {
		padding-right: 0;
	}

	h2 {
		margin: 0;
		font-size: 1.25rem;
		line-height: 1.3;
	}

	h2:focus {
		outline: none;
	}

	h2:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}

	.title {
		display: block;
		height: 1.5rem;
		width: 80%;
	}

	.facts {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--muted);
	}

	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}

	.actions button,
	.mealie {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		width: 100%;
	}

	.mealie {
		min-height: 2.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--text);
		text-decoration: none;
	}
</style>
