<script lang="ts">
	import '../app.css';
	import { asset, resolve } from '$app/paths';
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import Nav from '#lib/ui/Nav.svelte';
	import { liveStatus } from '#lib/ui/live-status.svelte.ts';
	import { pageBusy } from '#lib/ui/page-busy.svelte.ts';
	import ProgressBar from '#lib/ui/ProgressBar.svelte';
	import Toast from '#lib/ui/Toast.svelte';
	import { clientToast, type ToastMessage } from '#lib/ui/toast.svelte.ts';
	import { i18n, setI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	setI18n(() => data.language);
	// The server sets <html lang>; a save that switches the language must update it in place.
	$effect(() => {
		document.documentElement.lang = data.language;
	});
	const t = i18n();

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
	const statusText = $derived(liveStatus.text || t.l.formStatusText(page.form));
	const busy = $derived(pageBusy.active || slowNavigation);

	// A form result shows until dismissed; each submit brings a new `page.form` object.
	let dismissedForm: unknown = $state.raw(null);
	const formToast = $derived.by((): ToastMessage | null => {
		const text = page.form === dismissedForm ? '' : t.l.formStatusText(page.form);
		if (!text) return null;
		return { text, kind: (page.form as { noAlternative?: unknown }).noAlternative ? 'info' : 'ok' };
	});
	$effect(() => {
		void page.form;
		clientToast.current = null;
	});
	afterNavigate(() => (clientToast.current = null));
	const toast = $derived(clientToast.current ?? formToast);
	function dismissToast() {
		if (clientToast.current) clientToast.current = null;
		else dismissedForm = page.form;
	}
</script>

<a class="skip-link" href="#main">{t.m.app.skipLink}</a>
<header>
	<a class="brand" href={resolve('/week')}>
		<img src={asset('logo.svg')} alt="" width="32" height="32" />
		<span>{t.m.app.name}</span>
	</a>
	{#if page.url.pathname !== '/login'}
		<Nav />
	{/if}
</header>
<p class="status visually-hidden" role="status">{statusText}</p>
{#if busy}
	<ProgressBar />
{/if}
<main id="main" tabindex="-1" inert={busy} aria-busy={busy ? 'true' : undefined}>
	{@render children()}
</main>
{#if toast}
	{#key toast}
		<Toast {toast} ondismiss={dismissToast} />
	{/key}
{/if}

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
