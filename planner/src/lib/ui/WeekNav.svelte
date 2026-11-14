<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/core/dates.ts';

	interface Props {
		path: '/semana' | '/sesiones';
		weekStart: string;
	}
	let { path, weekStart }: Props = $props();

	const href = (week: string) => `${resolve(path)}?semana=${week}`;
</script>

<nav aria-label="Cambiar de semana">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved path plus a query string -->
	<a href={href(addDays(weekStart, -7))}>Semana anterior</a>
	<a href={href(addDays(weekStart, 7))}>Semana siguiente</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</nav>

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.5rem;
		margin: 0 0 var(--space);
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		color: var(--text);
	}
</style>
