<script lang="ts">
	let { busy, idle, working }: { busy: boolean; idle: string; working: string } = $props();
</script>

{#if busy}
	<span class="spinner" aria-hidden="true"></span> {working}
{:else}
	{idle}
{/if}
