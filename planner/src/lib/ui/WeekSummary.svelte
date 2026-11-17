<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { weekdayOfDay } from '#lib/core/week-days.ts';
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
		quotaSummary: { tag: ProteinTag; planned: number; target: number }[];
		sessionCounts: {
			main: number;
			second: { day: Day; count: number } | null;
			fromFreezer: number;
		} | null;
		weekStart: string;
		generate?: Action; // absent: the week can't be generated again
		confirm: Action;
		/** Shown in place of the summary panel (wide screens only). */
		detail?: Snippet;
	}
	let { quotaSummary, sessionCounts, weekStart, generate, confirm, detail }: Props = $props();
	const sessionDay = (day: Day) => dayName(weekdayOfDay(weekStart, day));

	const platos = (n: number) => `${n} ${n === 1 ? 'plato' : 'platos'}`;
</script>

<div class="summary">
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
					<li><span>{sessionDay(0)}</span><span>{platos(sessionCounts.main)}</span></li>
					{#if sessionCounts.second}
						<li>
							<span>{sessionDay(sessionCounts.second.day)}</span>
							<span>{platos(sessionCounts.second.count)}</span>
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
		{#if generate}
			<form class="generate" method="POST" action={generate.action} use:enhance={generate.submit}>
				<button disabled={generate.active || generate.disabled}>
					<BusyLabel busy={generate.active} idle="Generar de nuevo" working="Generando…" />
				</button>
			</form>
		{/if}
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

	.confirm {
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
