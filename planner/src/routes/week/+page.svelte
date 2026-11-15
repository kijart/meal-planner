<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { dayName } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import { ALL_SLOTS } from '#lib/core/types.ts';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { useLiveStatus } from '#lib/ui/live-status.svelte.ts';
	import SlotCard from '#lib/ui/SlotCard.svelte';
	import WeekNav from '#lib/ui/WeekNav.svelte';
	import { unmetMessage, weekHeading } from '#lib/ui/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Every action carries the week shown, so it never acts on another week.
	const action = (name: string) => `?/${name}&week=${data.weekStart}`;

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

	// A pending/done message is only valid for the `form` it was announced with.
	let announced = $state<{ text: string; form: typeof form }>({ text: '', form: null });
	const statusText = $derived(
		announced.text && announced.form === form
			? announced.text
			: form?.confirmed
				? 'Semana guardada en Mealie'
				: form?.noAlternative
					? 'No hay otra receta que encaje para este hueco.'
					: ''
	);
	useLiveStatus(() => statusText);
	const announce = (text: string) => {
		announced = { text, form };
	};

	// Generating swaps the page content; move focus to the heading so it isn't lost.
	let heading: HTMLHeadingElement | undefined = $state();
	const generating = createPending({
		blockPage: true,
		after(result) {
			if (result.type === 'success') {
				heading?.focus();
				announce('Semana generada');
			} else announce('');
		}
	});
	const confirming = createPending({ after: () => announce('') });
	const withStatus =
		(pending: ReturnType<typeof createPending>, text: string): SubmitFunction =>
		(input) => {
			const done = pending.submit(input);
			if (done) announce(text);
			return done;
		};
	const generateSubmit = withStatus(generating, 'Generando semana…');
	const confirmSubmit = withStatus(confirming, 'Confirmando semana…');
</script>

<svelte:head>
	<title>Semana · Meal Planner</title>
</svelte:head>

<h1 tabindex="-1" bind:this={heading}>{weekHeading(data.weekStart)}</h1>
<WeekNav path="/week" weekStart={data.weekStart} />

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}
{#each data.plan?.unmet ?? [] as u (u.tag)}
	<ErrorBanner message={unmetMessage(u)} />
{/each}

{#if data.plan}
	<p>{data.confirmed ? 'Semana confirmada en Mealie.' : 'Borrador sin confirmar.'}</p>
	<div class="actions">
		<form method="POST" action={action('generate')} use:enhance={generateSubmit}>
			<button disabled={generating.active}>
				<BusyLabel busy={generating.active} idle="Generar de nuevo" working="Generando…" />
			</button>
		</form>
		<form method="POST" action={action('confirm')} use:enhance={confirmSubmit}>
			<button class="primary" disabled={confirming.active}>
				<BusyLabel busy={confirming.active} idle="Confirmar semana" working="Confirmando…" />
			</button>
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
		<button class="primary" disabled={generating.active}>
			<BusyLabel busy={generating.active} idle="Generar semana" working="Generando…" />
		</button>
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
