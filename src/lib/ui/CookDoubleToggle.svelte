<script lang="ts">
	import { enhance } from '$app/forms';
	import BusyLabel from './BusyLabel.svelte';
	import { createPending } from './pending.svelte.ts';
	import { i18n } from '../i18n/context.ts';

	let {
		action,
		recipeId,
		recipeName,
		doubled
	}: { action: string; recipeId: string; recipeName: string; doubled: boolean } = $props();

	const t = i18n();
	const pending = createPending();
</script>

<form method="POST" {action} use:enhance={pending.submit}>
	<input type="hidden" name="recipeId" value={recipeId} />
	<button role="switch" aria-checked={doubled} disabled={pending.active}>
		<span class="track" aria-hidden="true"></span><BusyLabel
			busy={pending.active}
			idle={t.m.common.cookDouble}
			working={t.m.common.saving}
		/><span class="visually-hidden">: {recipeName}</span>
	</button>
</form>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}

	.track {
		position: relative;
		flex: none;
		width: 2.5rem;
		height: 1.5rem;
		border: 1px solid var(--control-border);
		border-radius: 999px;
		background: var(--surface);
		transition: background 0.15s;
	}

	.track::after {
		content: '';
		position: absolute;
		top: 0.1875rem;
		left: 0.1875rem;
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
		background: var(--muted);
		transition: transform 0.15s;
	}

	button[aria-checked='true'] .track {
		border-color: var(--accent);
		background: var(--accent);
	}

	button[aria-checked='true'] .track::after {
		background: var(--accent-text);
		transform: translateX(1rem);
	}

	@media (prefers-reduced-motion: reduce) {
		.track,
		.track::after {
			transition: none;
		}
	}
</style>
