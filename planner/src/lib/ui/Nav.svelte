<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon, { type IconName } from '#lib/ui/Icon.svelte';
	import { i18n } from '#lib/i18n/context.ts';

	const t = i18n();

	const all: {
		href: '/week' | '/sessions' | '/freezer' | '/settings';
		label: 'week' | 'sessions' | 'freezer' | 'settings';
		icon: IconName;
	}[] = [
		{ href: '/week', label: 'week', icon: 'week' },
		{ href: '/sessions', label: 'sessions', icon: 'sessions' },
		{ href: '/freezer', label: 'freezer', icon: 'freezer' },
		{ href: '/settings', label: 'settings', icon: 'settings' }
	];
	// Sesiones and Congelador belong to batch cooking.
	const links = $derived(
		all.filter(
			({ label }) => (label !== 'sessions' && label !== 'freezer') || page.data.nav?.[label]
		)
	);

	const current = (href: string) => (page.url.pathname === href ? 'page' : undefined);
</script>

<nav aria-label={t.m.nav.label}>
	<ul>
		{#each links as { href, label, icon } (href)}
			<li>
				<a href={resolve(href)} aria-current={current(href)}>
					<Icon name={icon} size={20} />
					<span>{t.m.nav[label]}</span>
				</a>
			</li>
		{/each}
	</ul>
	<a class="icon-button help" href={resolve('/help')} aria-current={current('/help')}>
		<Icon name="help" />
		<span class="visually-hidden">{t.m.nav.help}</span>
	</a>
</nav>

<style>
	nav {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-inline-end: var(--space);
	}

	ul {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li a {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.75rem;
		padding: 0 0.875rem;
		border-radius: var(--radius);
		color: var(--text);
		text-decoration: none;
	}

	li a[aria-current='page'] {
		background: var(--accent);
		color: var(--accent-text);
		font-weight: 700;
	}

	.help[aria-current='page'] {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-text);
	}

	@media (max-width: 47.99rem) {
		ul {
			position: fixed;
			inset: auto 0 0;
			z-index: 10;
			justify-content: space-around;
			gap: 0;
			padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom));
			background: var(--surface);
			border-top: 1px solid var(--border);
		}

		li {
			flex: 1;
		}

		li a {
			flex-direction: column;
			justify-content: center;
			gap: 0.125rem;
			min-height: 3.5rem;
			padding: 0.25rem;
			font-size: 0.75rem;
			text-align: center;
		}
	}
</style>
