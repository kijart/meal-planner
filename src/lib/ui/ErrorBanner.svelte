<script lang="ts">
	let { message }: { message: string } = $props();
</script>

<p class="banner" role="alert">{message}</p>

<style>
	.banner {
		margin: 0 0 var(--space);
		padding: 0.75rem var(--space);
		border: 1px solid var(--danger);
		border-left-width: 0.375rem;
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
</style>
