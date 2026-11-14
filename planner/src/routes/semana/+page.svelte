<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import SlotCard from '#lib/ui/SlotCard.svelte';
	import WeekNav from '#lib/ui/WeekNav.svelte';
	import { unmetMessage, weekHeading } from '#lib/ui/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Every action carries the week shown, so it never acts on another week.
	const action = (name: string) => `?/${name}&semana=${data.weekStart}`;

	// Slots come ordered by day, so each day's group keeps lunch before dinner.
	const days = $derived.by(() => {
		const slots = data.plan?.slots ?? [];
		const dayList = [...new Set(slots.map((s) => s.slot.day))];
		return dayList.map((day) => ({ day, slots: slots.filter((s) => s.slot.day === day) }));
	});

	let confirming = $state(false);
	const confirmSubmit: SubmitFunction = ({ cancel }) => {
		if (confirming) return cancel();
		confirming = true;
		return async ({ update }) => {
			try {
				await update();
			} finally {
				confirming = false;
			}
		};
	};
</script>

<svelte:head>
	<title>Semana</title>
</svelte:head>

<h1>{weekHeading(data.weekStart)}</h1>
<WeekNav path="/semana" weekStart={data.weekStart} />

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}
{#each data.plan?.unmet ?? [] as u (u.tag)}
	<ErrorBanner message={unmetMessage(u)} />
{/each}

<p class="status" role="status">{form?.confirmed ? 'Semana guardada en Mealie' : ''}</p>

{#if data.plan}
	<p>{data.confirmed ? 'Semana confirmada en Mealie.' : 'Borrador sin confirmar.'}</p>
	<div class="actions">
		<form method="POST" action={action('generate')} use:enhance>
			<button>Generar de nuevo</button>
		</form>
		<form method="POST" action={action('confirm')} use:enhance={confirmSubmit}>
			<button class="primary" disabled={confirming}>Confirmar semana</button>
		</form>
	</div>

	{#each days as { day, slots } (day)}
		<section aria-labelledby="day-{day}">
			<h2 id="day-{day}">{dayName(day)}</h2>
			<ul>
				{#each slots as planned (slotKey(planned.slot))}
					<li>
						<SlotCard
							{planned}
							recipe={planned.kind === 'recipe' ? data.recipesById[planned.recipeId] : undefined}
							recipeBaseUrl={data.recipeBaseUrl}
							weekStart={data.weekStart}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
{:else}
	<p>{data.noWeek}</p>
	<form method="POST" action={action('generate')} use:enhance>
		<button class="primary">Generar semana</button>
	</form>
{/if}

{#if data.issues.length > 0}
	<details>
		<summary>Recetas incompletas ({data.issues.length})</summary>
		<ul>
			{#each data.issues as issue (issue.slug)}
				<li>{issue.name}: {issue.problems.join(', ')}</li>
			{/each}
		</ul>
	</details>
{/if}

<style>
	.status:empty {
		margin: 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: var(--space);
	}

	section ul {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 40rem) {
		section ul {
			grid-template-columns: repeat(2, 1fr);
		}
	}

	h2 {
		margin: 1.5rem 0 0.5rem;
		font-size: 1.25rem;
	}

	details {
		margin-top: 2rem;
	}

	summary {
		min-height: 1.5rem;
		cursor: pointer;
	}
</style>
