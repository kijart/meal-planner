<script lang="ts">
	import HelpEn from '#lib/help/HelpEn.svelte';
	import HelpEs from '#lib/help/HelpEs.svelte';
	import { i18n } from '#lib/i18n/context.ts';

	const t = i18n();
</script>

<svelte:head>
	<title>{t.m.app.title(t.m.nav.help)}</title>
</svelte:head>

<div class="help">
	{#if t.language === 'en'}
		<HelpEn />
	{:else}
		<HelpEs />
	{/if}
</div>

<style>
	.help :global(details) {
		margin-block: 0.75rem;
	}

	.help :global(summary) {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: 2.75rem;
		font-size: 1.0625rem;
		font-weight: 650;
		cursor: pointer;
		list-style: none;
	}

	.help :global(summary::-webkit-details-marker) {
		display: none;
	}

	.help :global(summary::after) {
		content: '';
		flex: none;
		width: 0.5rem;
		height: 0.5rem;
		margin: 0 0.25rem 0 auto;
		border-right: 2px solid var(--muted);
		border-bottom: 2px solid var(--muted);
		transform: rotate(45deg);
	}

	.help :global(details[open] summary::after) {
		transform: rotate(-135deg);
	}

	.help :global(summary svg) {
		flex: none;
		color: var(--accent);
	}

	.help :global(li + li) {
		margin-top: 0.5rem;
	}
</style>
