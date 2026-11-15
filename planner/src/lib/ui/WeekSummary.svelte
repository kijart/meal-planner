<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import type { Day, ProteinTag } from '#lib/core/types.ts';
	import BusyLabel from './BusyLabel.svelte';
	import { TAG_LABELS } from './labels';

	interface Action {
		action: string;
		submit: SubmitFunction;
		active: boolean;
		disabled?: boolean;
	}
	interface Props {
		confirmed: boolean;
		quotaSummary: { tag: ProteinTag; planned: number; target: number }[];
		sessionCounts: {
			sunday: number;
			midweek: { day: Day; count: number } | null;
			fromFreezer: number;
		} | null;
		generate: Action;
		confirm: Action;
		/** Shown in place of the summary panel (wide screens only). */
		detail?: Snippet;
	}
	let { confirmed, quotaSummary, sessionCounts, generate, confirm, detail }: Props = $props();

	const platos = (n: number) => `${n} ${n === 1 ? 'plato' : 'platos'}`;
</script>

<div class="summary">
	<p class="pill-row">
		<span class="pill" class:draft={!confirmed} class:ok={confirmed}
			>{confirmed ? 'Confirmada' : 'Borrador'}</span
		>
	</p>
	{#if detail}
		<div class="card panel">{@render detail()}</div>
	{:else}
		<aside class="card panel" aria-label="Resumen de la semana">
			<h2>Reparto de la semana</h2>
			<ul>
				{#each quotaSummary as q (q.tag)}
					<li class:short={q.planned < q.target}>
						<span>{TAG_LABELS[q.tag]}</span>
						<span>{q.planned} / {q.target}</span>
					</li>
				{/each}
			</ul>
			{#if sessionCounts}
				<h2>Sesiones</h2>
				<ul>
					<li><span>Domingo</span><span>{platos(sessionCounts.sunday)}</span></li>
					{#if sessionCounts.midweek}
						<li>
							<span>{dayName(sessionCounts.midweek.day)}</span>
							<span>{platos(sessionCounts.midweek.count)}</span>
						</li>
					{/if}
					{#if sessionCounts.fromFreezer > 0}
						<li><span>Del congelador</span><span>{sessionCounts.fromFreezer}</span></li>
					{/if}
				</ul>
			{/if}
		</aside>
	{/if}
	<div class="actions">
		<form class="generate" method="POST" action={generate.action} use:enhance={generate.submit}>
			<button disabled={generate.active || generate.disabled}>
				<BusyLabel busy={generate.active} idle="Generar de nuevo" working="Generando…" />
			</button>
		</form>
		<form class="confirm" method="POST" action={confirm.action} use:enhance={confirm.submit}>
			<button class="primary" disabled={confirm.active || confirm.disabled}>
				<BusyLabel busy={confirm.active} idle="Confirmar semana" working="Confirmando…" />
			</button>
		</form>
	</div>
</div>

<style>
	.summary,
	.actions {
		display: contents;
	}

	.pill-row {
		order: -1;
		margin: 0;
	}

	.panel {
		display: none;
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: 1rem;
	}

	h2:not(:first-child) {
		margin-top: var(--space);
	}

	ul {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
	}

	li.short {
		color: var(--danger);
		font-weight: 600;
	}

	.generate {
		order: 2;
	}

	.confirm {
		order: 3;
		position: sticky;
		bottom: calc(var(--nav-height) + env(safe-area-inset-bottom));
		padding: 0.5rem 0;
		background: var(--bg);
	}

	button {
		width: 100%;
	}

	@media (min-width: 48rem) {
		.confirm {
			bottom: 0;
		}
	}

	@media (min-width: 64rem) {
		.summary {
			display: flex;
			flex-direction: column;
			gap: var(--space);
			position: sticky;
			top: var(--space);
			grid-column: 2;
			grid-row: 1;
			align-self: start;
		}

		.pill-row {
			order: 0;
		}

		.panel {
			display: block;
		}

		.actions {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
		}

		.confirm {
			position: static;
			padding: 0;
			background: none;
		}
	}
</style>
