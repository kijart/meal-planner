<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import { ALL_SLOTS } from '#lib/core/types.ts';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import SlotCard from '#lib/ui/SlotCard.svelte';
	import WeekNav from '#lib/ui/WeekNav.svelte';
	import { unmetMessage, weekHeading } from '#lib/ui/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Every action carries the week shown, so it never acts on another week.
	const action = (name: string) => `?/${name}&semana=${data.weekStart}`;

	// Every slot of the week, ordered by day with lunch before dinner; an unfilled one has no plan.
	const days = $derived.by(() => {
		const planned = data.plan?.slots ?? [];
		const dayList = [...new Set(ALL_SLOTS.map((s) => s.day))];
		return dayList.map((day) => ({
			day,
			slots: ALL_SLOTS.filter((s) => s.day === day).map((slot) => ({
				slot,
				planned: planned.find((p) => p.slot.day === slot.day && p.slot.meal === slot.meal)
			}))
		}));
	});

	const statusText = $derived(
		form?.confirmed
			? 'Semana guardada en Mealie'
			: form?.noAlternative
				? 'No hay otra receta que encaje para este hueco.'
				: ''
	);

	// Generating swaps the page content; move focus to the heading so it isn't lost.
	let heading: HTMLHeadingElement | undefined = $state();
	const generateSubmit: SubmitFunction = () => {
		return async ({ result, update }) => {
			await update();
			if (result.type === 'success') heading?.focus();
		};
	};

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

<h1 tabindex="-1" bind:this={heading}>{weekHeading(data.weekStart)}</h1>
<WeekNav path="/semana" weekStart={data.weekStart} />

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}
{#each data.plan?.unmet ?? [] as u (u.tag)}
	<ErrorBanner message={unmetMessage(u)} />
{/each}

<p class="status" role="status">{statusText}</p>

{#if data.plan}
	<p>{data.confirmed ? 'Semana confirmada en Mealie.' : 'Borrador sin confirmar.'}</p>
	<div class="actions">
		<form method="POST" action={action('generate')} use:enhance={generateSubmit}>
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
				{#each slots as { slot, planned } (slotKey(slot))}
					<li>
						<SlotCard
							{slot}
							{planned}
							recipe={planned?.kind === 'recipe' ? data.recipesById[planned.recipeId] : undefined}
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
	<form method="POST" action={action('generate')} use:enhance={generateSubmit}>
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
