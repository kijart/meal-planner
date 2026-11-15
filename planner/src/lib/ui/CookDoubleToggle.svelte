<script lang="ts">
	import { enhance } from '$app/forms';
	import BusyLabel from './BusyLabel.svelte';
	import { createPending } from './pending.svelte.ts';

	let {
		action,
		recipeId,
		recipeName,
		doubled
	}: { action: string; recipeId: string; recipeName: string; doubled: boolean } = $props();

	const pending = createPending();
</script>

<form method="POST" {action} use:enhance={pending.submit}>
	<input type="hidden" name="recipeId" value={recipeId} />
	<button aria-pressed={doubled} disabled={pending.active}
		><BusyLabel
			busy={pending.active}
			idle={doubled ? 'Se cocinará doble' : 'Cocinar doble para congelar'}
			working="Guardando…"
		/><span class="visually-hidden">: {recipeName}</span></button
	>
</form>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
	}

	button[aria-pressed='true'] {
		background: var(--ok-bg);
		color: var(--ok-text);
	}
</style>
