<script lang="ts">
	import { onMount } from 'svelte';
	import type { DishIngredients } from '#lib/core/forecast.ts';
	import type { Session } from '#lib/core/sessions.ts';
	import { resolve } from '$app/paths';
	import CookDoubleToggle from '#lib/ui/CookDoubleToggle.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import WeekHeader from '#lib/ui/WeekHeader.svelte';
	import { i18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = i18n();

	const weekHref = $derived(`${resolve('/week')}?week=${data.weekStart}`);

	const blocks = $derived.by(() => {
		const list: { key: string; session: Session; dishes: DishIngredients[] }[] = [];
		if (data.sessions && data.dishes) {
			list.push({ key: 'main', session: data.sessions.main, dishes: data.dishes.main });
			if (data.sessions.second && data.dishes.second) {
				list.push({ key: 'second', session: data.sessions.second, dishes: data.dishes.second });
			}
		}
		return list;
	});

	const lineCount = (dishes: DishIngredients[]) =>
		dishes.reduce((n, d) => n + d.lines.length + d.unparsed.length, 0);

	// The counter needs JavaScript; without it the boxes still tick.
	let mounted = $state(false);
	onMount(() => (mounted = true));
	let ticked: Record<string, number> = $state({});
	// Another week renders fresh, unticked boxes.
	$effect(() => {
		void data.weekStart;
		ticked = {};
	});
	const countTicked = (key: string, panel: EventTarget | null) => {
		if (panel instanceof HTMLElement)
			ticked[key] = panel.querySelectorAll('input[type=checkbox]:checked').length;
	};
</script>

<svelte:head>
	<title>{t.m.app.title(t.m.sessions.title)}</title>
</svelte:head>

<WeekHeader
	path="/sessions"
	prevWeek={data.prevWeek}
	nextWeek={data.nextWeek}
	heading={t.m.sessions.title}
/>
{#if data.history}
	<p class="history">{t.l.historyText(data.weekStart)}</p>
{/if}
<p class="week">{t.l.weekHeading(data.weekStart)}</p>

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}

{#if data.daily}
	<p class="notice">
		{t.m.sessions.dailyWeek}
		<a href={resolve('/settings')}>{t.m.nav.settings}</a>
	</p>
{:else if data.hasWeek && !data.confirmed}
	<p class="notice">
		{t.m.sessions.draftNotice}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved path plus a query string -->
		<a href={weekHref}>{t.m.nav.week}</a>
	</p>
{/if}

{#if !data.hasWeek}
	<p>{data.noWeek}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved path plus a query string -->
	<p><a href={weekHref}>{t.m.sessions.goToWeek}</a></p>
{/if}

<div class="sessions">
	{#each blocks as { key, session, dishes } (`${data.weekStart}-${key}`)}
		<section class="card session" aria-labelledby="session-{key}">
			<div class="head">
				<h2 id="session-{key}">{t.l.sessionHeading(data.weekStart, session.day)}</h2>

				<fieldset class="tabs">
					<legend class="visually-hidden">{t.m.sessions.show}</legend>
					<label
						><input type="radio" name="view-{key}" value="cook" checked />{t.m.sessions
							.whatToCook}</label
					>
					<label
						><input type="radio" name="view-{key}" value="ingredients" />{t.m.sessions
							.ingredients}</label
					>
				</fieldset>
			</div>

			<div class="panels">
				<div class="cook">
					<h3 class="panel-title">{t.m.sessions.whatToCook}</h3>
					<ul class="dishes">
						{#each session.items as item (item.recipeId)}
							{@const recipe = data.recipesById[item.recipeId]}
							{@const doubled = data.cookDouble.includes(item.recipeId)}
							<li data-recipe={item.recipeId}>
								<p class="name">{recipe?.name ?? t.m.slot.recipeUnavailable}</p>
								<ul class="chips">
									<li class="chip portions">{t.l.portionsText(item.portions)}</li>
									{#if item.eatSlots.length > 0}
										<li class="chip">{t.l.eatDaysText(data.weekStart, item.eatSlots)}</li>
									{/if}
									{#each t.l.freezeChips(data.weekStart, item.freezeSlots) as chip (chip)}
										<li class="chip info">{chip}</li>
									{/each}
									{#if item.mayNotKeep}
										<li class="chip danger">{t.l.mayNotKeepText(data.weekStart, item.eatSlots)}</li>
									{/if}
								</ul>
								{#if recipe?.toddlerNotes}
									<p class="baby">
										<span aria-hidden="true">👶</span>
										<span class="visually-hidden">{t.m.slot.forBaby}:</span>
										{recipe.toddlerNotes}
									</p>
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
						<h3>{t.m.sessions.bases}</h3>
						<ul>
							{#each session.baseRecipeIds as id (id)}
								<li>{data.recipesById[id]?.name ?? t.m.slot.recipeUnavailable}</li>
							{/each}
						</ul>
					{/if}
				</div>

				<div class="ingredients" onchange={(e) => countTicked(key, e.currentTarget)}>
					<h3 class="panel-title">{t.m.sessions.ingredients}</h3>
					{#if mounted}
						<p class="count" aria-live="polite">
							{t.m.sessions.ticked(ticked[key] ?? 0, lineCount(dishes))}
						</p>
					{/if}
					{#each dishes as dish (dish.recipeId)}
						<div class="dish">
							<h4>{dish.recipeName}</h4>
							<ul class="checklist">
								{#each dish.lines as line, i (i)}
									<li>
										<label>
											<input type="checkbox" />
											{t.l.ingredientText(line)}
										</label>
									</li>
								{/each}
								{#each dish.unparsed as text, i (`u${i}`)}
									<li>
										<label>
											<input type="checkbox" />
											{text}
										</label>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
			</div>
		</section>
	{/each}
</div>

<style>
	.history {
		margin: 0 0 0.75rem;
	}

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
		margin-top: var(--space);
	}

	.head {
		position: sticky;
		top: 0;
		z-index: 1;
		margin: calc(var(--space) * -1) calc(var(--space) * -1) 0;
		padding: var(--space) var(--space) 0;
		border-radius: var(--radius-card) var(--radius-card) 0 0;
		background: var(--surface);
	}

	/* Keyboard focus must not land behind the sticky heading. */
	.panels :global(:is(input, button)) {
		scroll-margin-top: 8rem;
	}

	h2 {
		margin: 0 0 0.75rem;
		font-size: 1.25rem;
	}

	h3 {
		margin: 1rem 0 0.25rem;
		font-size: 0.8125rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--muted);
	}

	h4 {
		margin: 0.75rem 0 0;
		font-size: 1rem;
	}

	.panel-title {
		margin-top: 0;
	}

	ul {
		margin: 0;
		padding-left: 1.25rem;
	}

	p {
		margin: 0 0 0.25rem;
	}

	.tabs {
		display: flex;
		margin: 0 0 var(--space);
		padding: 0.1875rem;
		border: 0;
		border-radius: var(--radius);
		background: var(--skeleton);
	}

	.tabs label {
		flex: 1;
		border-bottom: 3px solid transparent;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 2.75rem;
		border-radius: calc(var(--radius) - 0.125rem);
		font-weight: 600;
		cursor: pointer;
	}

	.tabs input {
		position: absolute;
		opacity: 0;
	}

	.tabs label:has(:checked) {
		border-bottom-color: var(--accent);
		background: var(--surface);
		color: var(--accent);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.15);
	}

	.tabs label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.session:has([value='cook']:checked) .ingredients,
	.session:has([value='ingredients']:checked) .cook {
		display: none;
	}

	.panel-title {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (min-width: 64rem) {
		.tabs {
			display: none;
		}

		.head {
			padding-bottom: 0.25rem;
			border-bottom: 1px solid var(--border);
			margin-bottom: 0.75rem;
		}

		.panels :global(:is(input, button)) {
			scroll-margin-top: 4rem;
		}

		.panels {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: calc(var(--space) * 2);
			align-items: start;
		}

		.session:has([value='cook']:checked) .ingredients,
		.session:has([value='ingredients']:checked) .cook {
			display: block;
		}

		.panel-title {
			position: static;
			width: auto;
			height: auto;
			overflow: visible;
			clip-path: none;
			white-space: normal;
		}
	}

	.dishes,
	.checklist,
	.chips {
		padding: 0;
		list-style: none;
	}

	.dishes > li {
		margin-bottom: 0.75rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--border);
	}

	.dishes > li:last-child {
		margin-bottom: 0;
		padding-bottom: 0;
		border-bottom: 0;
	}

	.name {
		font-weight: 600;
	}

	.baby {
		margin: 0.5rem 0 0;
		padding: 0.375rem 0.625rem;
		border-left: 3px solid var(--draft-text);
		border-radius: var(--radius);
		background: var(--draft-bg);
		color: var(--draft-text);
	}

	.count {
		color: var(--muted);
		font-weight: 600;
	}

	.checklist label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
	}
</style>
