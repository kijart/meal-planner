<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon, { type IconName } from '#lib/ui/Icon.svelte';

	const links: {
		href: '/week' | '/sessions' | '/freezer' | '/settings';
		label: string;
		icon: IconName;
	}[] = [
		{ href: '/week', label: 'Semana', icon: 'week' },
		{ href: '/sessions', label: 'Sesiones', icon: 'sessions' },
		{ href: '/freezer', label: 'Congelador', icon: 'freezer' },
		{ href: '/settings', label: 'Ajustes', icon: 'settings' }
	];

	const current = (href: string) => (page.url.pathname === href ? 'page' : undefined);
</script>

<nav aria-label="Principal">
	<ul>
		{#each links as { href, label, icon } (href)}
			<li>
				<a href={resolve(href)} aria-current={current(href)}>
					<Icon name={icon} size={20} />
					<span>{label}</span>
				</a>
			</li>
		{/each}
	</ul>
	<a class="icon-button help" href={resolve('/help')} aria-current={current('/help')}>
		<Icon name="help" />
		<span class="visually-hidden">Ayuda</span>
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
