<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/core/dates.ts';
	import Icon from './Icon.svelte';

	interface Props {
		path: '/week' | '/sessions';
		weekStart: string;
		heading: string;
		headingEl?: HTMLHeadingElement;
	}
	let { path, weekStart, heading, headingEl = $bindable() }: Props = $props();

	const href = (week: string) => `${resolve(path)}?week=${week}`;
</script>

<div class="week-header">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved path plus a query string -->
	<a class="icon-button" href={href(addDays(weekStart, -7))} aria-label="Semana anterior">
		<Icon name="prev" />
	</a>
	<h1 tabindex="-1" bind:this={headingEl}>{heading}</h1>
	<a class="icon-button" href={href(addDays(weekStart, 7))} aria-label="Semana siguiente">
		<Icon name="next" />
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>

<style>
	.week-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: var(--space);
	}

	h1 {
		margin: 0;
		font-size: 1.25rem;
		text-align: center;
	}
</style>
