<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		id,
		title,
		summary,
		open = $bindable(false),
		children
	}: {
		id?: string;
		title: string;
		summary: string;
		open?: boolean;
		children: Snippet;
	} = $props();
</script>

<details {id} class="card section" bind:open>
	<summary>
		<span class="title">{title}</span>
		<span class="sum">{summary}</span>
	</summary>
	<div class="body">
		{@render children()}
	</div>
</details>

<style>
	.section {
		margin-bottom: 0.75rem;
		padding: 0;
	}

	summary {
		display: grid;
		grid-template-columns: 1fr auto;
		grid-template-areas: 'title chevron' 'sum chevron';
		align-items: center;
		gap: 0.125rem 0.75rem;
		min-height: 3.5rem;
		padding: 0.75rem var(--space);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary::after {
		content: '';
		grid-area: chevron;
		width: 0.5rem;
		height: 0.5rem;
		border-right: 2px solid var(--muted);
		border-bottom: 2px solid var(--muted);
		transform: rotate(45deg);
	}

	.section[open] summary::after {
		transform: rotate(-135deg);
	}

	.title {
		grid-area: title;
		font-size: 1.0625rem;
		font-weight: 650;
	}

	.sum {
		grid-area: sum;
		color: var(--muted);
		font-size: 0.875rem;
	}

	.body {
		padding: 0 var(--space) var(--space);
	}
</style>
