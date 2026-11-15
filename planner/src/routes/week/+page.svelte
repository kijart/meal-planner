<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { dayName, slotDate } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import { ALL_SLOTS, type Day } from '#lib/core/types.ts';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { announce, liveStatus } from '#lib/ui/live-status.svelte.ts';
	import SlotRow from '#lib/ui/SlotRow.svelte';
	import WeekHeader from '#lib/ui/WeekHeader.svelte';
	import WeekSummary from '#lib/ui/WeekSummary.svelte';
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

	$effect(() => () => {
		liveStatus.text = '';
	});

	// Keeps focused rows clear of the sticky confirm bar (WCAG 2.4.11).
	$effect(() => {
		if (!data.plan) return;
		document.documentElement.classList.add('sticky-confirm');
		return () => document.documentElement.classList.remove('sticky-confirm');
	});

	const dayLabel = (day: Day) =>
		`${dayName(day)} ${Number(slotDate(data.weekStart, { day, meal: 'lunch' }).slice(-2))}`;

	// Generating swaps the page content; move focus to the heading so it isn't lost.
	let heading: HTMLHeadingElement | undefined = $state();
	const generating = createPending({
		blockPage: true,
		after(result) {
			if (result.type !== 'success') return;
			heading?.focus();
			announce('Semana generada');
		}
	});
	const confirming = createPending();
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

<WeekHeader
	path="/week"
	weekStart={data.weekStart}
	heading={weekHeading(data.weekStart)}
	bind:headingEl={heading}
/>

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}
{#each data.plan?.unmet ?? [] as u (u.tag)}
	<ErrorBanner message={unmetMessage(u)} />
{/each}

{#if data.plan}
	<div class="layout">
		<WeekSummary
			confirmed={data.confirmed}
			quotaSummary={data.quotaSummary ?? []}
			sessionCounts={data.sessionCounts}
			generate={{
				action: action('generate'),
				submit: generateSubmit,
				active: generating.active,
				disabled: confirming.active
			}}
			confirm={{ action: action('confirm'), submit: confirmSubmit, active: confirming.active }}
		/>
		<div class="days">
			{#each days as { day, slots } (day)}
				<section class="card" aria-labelledby="day-{day}">
					<h2 id="day-{day}">{dayLabel(day)}</h2>
					<ul>
						{#each slots as { slot, planned } (slotKey(slot))}
							<li>
								<SlotRow
									{slot}
									{planned}
									recipe={planned?.kind === 'recipe'
										? data.recipesById[planned.recipeId]
										: undefined}
									recipeBaseUrl={data.recipeBaseUrl}
									weekStart={data.weekStart}
									locked={confirming.active}
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	</div>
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
	.layout {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.days {
		display: grid;
		gap: 0.75rem;
		align-content: start;
	}

	section {
		padding-block: 0.75rem 0.25rem;
	}

	h2 {
		margin: 0 0 0.25rem;
		color: var(--muted);
		font-size: 0.8125rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 64rem) {
		.layout {
			display: grid;
			grid-template-columns: 1fr 18rem;
			align-items: start;
			gap: var(--space);
		}

		.days {
			grid-column: 1;
			grid-row: 1;
			grid-template-columns: repeat(2, 1fr);
		}
	}

	details {
		margin-top: 2rem;
	}

	summary {
		min-height: 1.5rem;
		cursor: pointer;
	}
</style>
