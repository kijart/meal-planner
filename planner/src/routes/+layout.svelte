<script lang="ts">
	import '../app.css';
	import Nav from '#lib/ui/Nav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<a class="skip-link" href="#main">Saltar al contenido</a>
<header>
	<Nav />
</header>
<main id="main" tabindex="-1">
	{@render children()}
</main>
