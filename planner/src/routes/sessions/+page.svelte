<script lang="ts">
	import { dayName } from '#lib/core/dates.ts';
	import type { Forecast } from '#lib/core/forecast.ts';
	import type { Session } from '#lib/core/sessions.ts';
	import { resolve } from '$app/paths';
	import CookDoubleToggle from '#lib/ui/CookDoubleToggle.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import WeekHeader from '#lib/ui/WeekHeader.svelte';
	import { forecastLineText, portionsText, sessionHeading, weekHeading } from '#lib/ui/labels.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const weekHref = $derived(`${resolve('/week')}?week=${data.weekStart}`);

	const blocks = $derived.by(() => {
		const list: { key: string; session: Session; forecast: Forecast }[] = [];
		if (data.sessions && data.forecasts) {
			list.push({ key: 'sunday', session: data.sessions.sunday, forecast: data.forecasts.sunday });
			if (data.sessions.midweek && data.forecasts.midweek) {
				list.push({
					key: 'midweek',
					session: data.sessions.midweek,
					forecast: data.forecasts.midweek
				});
			}
		}
		return list;
	});

	const freezeText = (slots: { day: number }[]) =>
		'Congelar: ' +
		slots.map((s) => dayName(s.day as Parameters<typeof dayName>[0]).toLowerCase()).join(', ');
</script>

<svelte:head>
	<title>Sesiones de cocina · Meal Planner</title>
</svelte:head>

<WeekHeader path="/sessions" weekStart={data.weekStart} heading="Sesiones de cocina" />
<p class="week">{weekHeading(data.weekStart)}</p>

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}

{#if data.hasWeek && !data.confirmed}
	<p class="notice">
		Borrador sin confirmar: confirma la semana en
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved path plus a query string -->
		<a href={weekHref}>Semana</a>
	</p>
{/if}

{#if !data.hasWeek}
	<p>{data.noWeek}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved path plus a query string -->
	<p><a href={weekHref}>Ir a Semana</a></p>
{/if}

<div class="sessions">
	{#each blocks as { key, session, forecast } (key)}
		<section class="card" aria-labelledby="session-{key}">
			<h2 id="session-{key}">{sessionHeading(data.weekStart, session.day)}</h2>

			<h3>Qué cocinar</h3>
			<ul class="dishes">
				{#each session.items as item (item.recipeId)}
					{@const recipe = data.recipesById[item.recipeId]}
					{@const doubled = data.cookDouble.includes(item.recipeId)}
					<li data-recipe={item.recipeId}>
						<p class="name">{recipe?.name ?? 'Receta no disponible'}</p>
						<p class="portions">{portionsText(item.portions)}</p>
						{#if item.freezeSlots.length > 0}
							<p>{freezeText(item.freezeSlots)}</p>
						{/if}
						{#if recipe?.toddlerNotes}
							<p>Para el bebé: {recipe.toddlerNotes}</p>
						{/if}
						{#if recipe?.freezable}
							<CookDoubleToggle
								action="?/cookDouble&week={data.weekStart}"
								recipeId={item.recipeId}
								recipeName={recipe.name}
								{doubled}
							/>
						{/if}
					</li>
				{/each}
			</ul>

			{#if session.baseRecipeIds.length > 0}
				<h3>Bases</h3>
				<ul>
					{#each session.baseRecipeIds as id (id)}
						<li>{data.recipesById[id]?.name ?? 'Receta no disponible'}</li>
					{/each}
				</ul>
			{/if}

			<fieldset>
				<legend>Ingredientes</legend>
				<ul class="checklist">
					{#each forecast.lines as line, i (i)}
						<li>
							<label for="chk-{key}-{i}">
								<input type="checkbox" id="chk-{key}-{i}" />
								{forecastLineText(line)}
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>

			{#if forecast.unparsed.length > 0}
				<h3>Revisar a mano</h3>
				<ul>
					{#each forecast.unparsed as u, i (i)}
						<li>{u.text} ({u.recipeName})</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</div>

<style>
	.week {
		font-weight: 600;
	}

	.notice {
		margin: 0 0 var(--space);
		padding: 0.5rem var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}

	.sessions {
		display: grid;
		gap: var(--space);
		align-items: start;
		margin-top: var(--space);
	}

	@media (min-width: 64rem) {
		.sessions {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
	}

	h3 {
		margin: 1rem 0 0.25rem;
		font-size: 0.8125rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--muted);
	}

	ul {
		margin: 0;
		padding-left: 1.25rem;
	}

	.dishes,
	.checklist {
		padding: 0;
		list-style: none;
	}

	.dishes li {
		margin-bottom: 0.75rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--border);
	}

	.dishes li:last-child {
		margin-bottom: 0;
		padding-bottom: 0;
		border-bottom: 0;
	}

	p {
		margin: 0 0 0.25rem;
	}

	.name {
		font-weight: 600;
	}

	fieldset {
		margin: 1rem 0 0;
		padding: 0.5rem var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
	}
</style>
