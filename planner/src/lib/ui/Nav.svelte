<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const links = [
		{ href: '/semana', label: 'Semana' },
		{ href: '/sesiones', label: 'Sesiones' },
		{ href: '/congelador', label: 'Congelador' },
		{ href: '/ajustes', label: 'Ajustes' },
		{ href: '/ayuda', label: 'Ayuda' }
	] as const;
</script>

<nav aria-label="Principal">
	<ul>
		{#each links as { href, label } (href)}
			<li>
				<a href={resolve(href)} aria-current={page.url.pathname === href ? 'page' : undefined}
					>{label}</a
				>
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0;
		padding: 0.5rem var(--space) calc(0.5rem + env(safe-area-inset-bottom));
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 1rem;
		border-radius: var(--radius);
		color: var(--text);
		text-decoration: underline;
	}

	a[aria-current='page'] {
		background: var(--accent);
		color: var(--accent-text);
		font-weight: 700;
		text-decoration: none;
	}
</style>
