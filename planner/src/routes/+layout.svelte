<script lang="ts">
	import '../app.css';
	import { asset, resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import Nav from '#lib/ui/Nav.svelte';
	import { pageBusy } from '#lib/ui/page-busy.svelte.ts';
	import ProgressBar from '#lib/ui/ProgressBar.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Fast navigations stay quiet: only show progress once one has dragged on.
	let slowNavigation = $state(false);
	$effect(() => {
		if (!navigating.to) return;
		const timer = setTimeout(() => (slowNavigation = true), 150);
		return () => {
			clearTimeout(timer);
			slowNavigation = false;
		};
	});
	const busy = $derived(pageBusy.active || slowNavigation);
</script>

<a class="skip-link" href="#main">Saltar al contenido</a>
<header>
	<a class="brand" href={resolve('/week')}>
		<img src={asset('logo.svg')} alt="" width="32" height="32" />
		<span>Meal Planner</span>
	</a>
	<Nav />
</header>
{#if busy}
	<ProgressBar />
{/if}
<main id="main" tabindex="-1" inert={busy} aria-busy={busy ? 'true' : undefined}>
	{@render children()}
</main>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.5rem;
		padding-block: 0.25rem;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		margin-inline-start: var(--space);
		color: var(--accent);
		font-weight: 700;
		font-size: 1.125rem;
		text-decoration: none;
	}

	@media (max-width: 47.99rem) {
		main {
			padding-bottom: calc(var(--nav-height) + env(safe-area-inset-bottom) + var(--space));
		}
	}
</style>
