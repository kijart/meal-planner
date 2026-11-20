<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';
	import { i18n } from '../i18n/context.ts';

	interface Props {
		path: '/week' | '/sessions';
		prevWeek: string;
		nextWeek: string;
		heading: string;
		headingEl?: HTMLHeadingElement;
	}
	let { path, prevWeek, nextWeek, heading, headingEl = $bindable() }: Props = $props();

	const t = i18n();
	const href = (week: string) => `${resolve(path)}?week=${week}`;
</script>

<div class="week-header">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved path plus a query string -->
	<a class="icon-button" href={href(prevWeek)} aria-label={t.m.common.prevWeek}>
		<Icon name="prev" />
	</a>
	<h1 tabindex="-1" bind:this={headingEl}>{heading}</h1>
	<a class="icon-button" href={href(nextWeek)} aria-label={t.m.common.nextWeek}>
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
