<script lang="ts">
	import { onMount } from 'svelte';
	import { i18n } from '#lib/i18n/context.ts';
	import Icon from './Icon.svelte';
	import type { ToastMessage } from './toast.svelte.ts';

	let { toast, ondismiss }: { toast: ToastMessage; ondismiss: () => void } = $props();
	const t = i18n();

	// Without JavaScript the toast stays until the next page: no timer, no dismiss button.
	let scripted = $state(false);
	onMount(() => (scripted = true));

	let hovered = $state(false);
	let focused = $state(false);
	$effect(() => {
		if (hovered || focused) return;
		const timer = setTimeout(ondismiss, 6000);
		return () => clearTimeout(timer);
	});

	let node = $state<HTMLDivElement>();
	function dismiss() {
		const hadFocus = node?.contains(document.activeElement);
		ondismiss();
		// Focus inside goes with the toast: keep it in the page, not lost on <body>.
		if (hadFocus) document.getElementById('main')?.focus();
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && dismiss()} />

<!-- The layout's status line announces the text: this is the visual copy, not a live region. -->
<div
	bind:this={node}
	class="toast {toast.kind}"
	data-toast
	role="presentation"
	onpointerenter={() => (hovered = true)}
	onpointerleave={() => (hovered = false)}
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
>
	<Icon name={toast.kind === 'ok' ? 'check' : 'info'} size={20} />
	<p>{toast.text}</p>
	{#if scripted}
		<button type="button" class="dismiss" aria-label={t.m.common.dismiss} onclick={dismiss}>
			<Icon name="close" size={20} />
		</button>
	{/if}
</div>

<style>
	.toast {
		position: fixed;
		z-index: 20;
		inset-inline: var(--space);
		bottom: calc(
			var(--nav-height) + env(safe-area-inset-bottom) + var(--sticky-extra, 0rem) + 0.75rem
		);
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: fit-content;
		max-width: calc(100% - 2 * var(--space));
		margin-inline: auto;
		padding: 0.25rem 0.25rem 0.25rem 1rem;
		min-height: 3rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.18);
		animation: rise 0.2s ease-out;
	}

	.toast.ok > :global(svg) {
		color: var(--ok-text);
	}

	.toast.info > :global(svg) {
		color: var(--info-text);
	}

	p {
		margin: 0;
		padding-block: 0.5rem;
		font-weight: 600;
	}

	.toast:not(:has(.dismiss)) {
		padding-inline-end: 1rem;
	}

	.dismiss {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: none;
		border-radius: 999px;
		background: transparent;
		color: var(--muted);
	}

	.dismiss:hover {
		background: var(--bg);
		color: var(--text);
	}

	@media (min-width: 48rem) {
		.toast {
			inset-inline: auto var(--space);
			bottom: calc(env(safe-area-inset-bottom) + var(--sticky-extra, 0rem) + var(--space));
		}
	}

	@keyframes rise {
		from {
			transform: translateY(1rem);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.toast {
			animation: none;
		}
	}
</style>
