<script lang="ts">
	import '../app.css';
	import { asset, resolve } from '$app/paths';
	import Nav from '#lib/ui/Nav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<a class="skip-link" href="#main">Saltar al contenido</a>
<header>
	<a class="brand" href={resolve('/week')}>
		<img src={asset('logo.svg')} alt="" width="32" height="32" />
		<span>Meal Planner</span>
	</a>
	<Nav />
</header>
<main id="main" tabindex="-1">
	{@render children()}
</main>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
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
</style>
