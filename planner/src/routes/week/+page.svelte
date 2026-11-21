<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import { beforeNavigate, pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { slotDate, weekdayOf } from '#lib/core/dates.ts';
	import { slotKey } from '#lib/core/slot-key.ts';
	import { WEEK_SLOTS, type Day, type ProteinTag, type RequirementTag } from '#lib/core/types.ts';
	import { resolve } from '$app/paths';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import DishDetail from '#lib/ui/DishDetail.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { announce, liveStatus } from '#lib/ui/live-status.svelte.ts';
	import { showToast } from '#lib/ui/toast.svelte.ts';
	import { createSlotActions } from '#lib/ui/slot-actions.svelte.ts';
	import SlotRow from '#lib/ui/SlotRow.svelte';
	import WeekHeader from '#lib/ui/WeekHeader.svelte';
	import WeekSummary from '#lib/ui/WeekSummary.svelte';
	import { i18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = i18n();

	// Every action carries the week shown, so it never acts on another week.
	const action = (name: string) => `?/${name}&week=${data.weekStart}`;

	// Only the meals the week was generated for, grouped by day; days without any are left out.
	const days = $derived.by(() => {
		const planned = data.plan?.slots ?? [];
		const meals = data.plan?.meals ?? [];
		const dayList = [...new Set(meals.map((s) => s.day))];
		return dayList.map((day) => ({
			day,
			slots: meals
				.filter((s) => s.day === day)
				.map((slot) => ({
					slot,
					planned: planned.find((p) => p.slot.day === slot.day && p.slot.meal === slot.meal)
				}))
		}));
	});

	$effect(() => () => {
		liveStatus.text = '';
	});

	beforeNavigate(() => {
		liveStatus.text = '';
	});

	// Keeps focused rows clear of the sticky confirm bar (WCAG 2.4.11).
	$effect(() => {
		if (!data.plan) return;
		document.documentElement.classList.add('sticky-confirm');
		return () => document.documentElement.classList.remove('sticky-confirm');
	});

	const dayLabel = (day: Day) =>
		`${t.l.dayName(weekdayOf(slotDate(data.weekStart, { day, meal: 'lunch' })))} ${Number(slotDate(data.weekStart, { day, meal: 'lunch' }).slice(-2))}`;

	// Generating swaps the page content; move focus to the heading so it isn't lost.
	let heading: HTMLHeadingElement | undefined = $state();
	const generating = createPending({
		blockPage: true,
		status: () => t.m.week.generatingStatus,
		after(result) {
			if (result.type !== 'success') return;
			heading?.focus();
			announce(t.m.week.generated);
			showToast(t.m.week.generated);
		}
	});
	const confirming = createPending({ status: () => t.m.week.confirmingStatus });
	const noAlternativeSlot = $derived(form && 'noAlternative' in form ? form.slot : null);

	const slotActions = new Map(
		WEEK_SLOTS.map((s) => [slotKey(s), createSlotActions(s, () => data.weekStart)])
	);

	// The open detail lives in shallow-routing state, so Back closes it and a reload drops it.
	const wide = new MediaQuery('min-width: 64rem');
	const detail = $derived.by(() => {
		const key = page.state.dish;
		const planned = days.flatMap((d) => d.slots).find((s) => slotKey(s.slot) === key)?.planned;
		if (!key || !planned) return null;
		const recipe = data.recipesById[planned.recipeId];
		if (!recipe) return null;
		return { key, planned, recipe, cooking: data.slotCooking?.[key] };
	});

	function openDetail(key: string) {
		if (page.state.dish) replaceState('', { dish: key });
		else pushState('', { dish: key });
	}

	function closeDetail() {
		if (page.state.dish) history.back();
	}

	let dialog: HTMLDialogElement | undefined = $state();
	let detailHeading: HTMLHeadingElement | undefined = $state();

	$effect(() => {
		if (!dialog) return;
		if (detail && !wide.current) {
			if (!dialog.open) dialog.showModal();
		} else if (dialog.open) dialog.close();
	});

	// Switching presentation re-mounts the detail, which would drop focus to the body.
	let wasWide = wide.current;
	$effect(() => {
		const isWide = wide.current;
		if (isWide === wasWide) return;
		wasWide = isWide;
		if (untrack(() => detail)) tick().then(() => detailHeading?.focus());
	});

	let shownKey: string | undefined;
	$effect(() => {
		const key = detail?.key;
		const previous = shownKey;
		shownKey = key;
		if (key === previous) return;
		tick().then(() => {
			if (key) detailHeading?.focus();
			else document.querySelector<HTMLElement>(`[data-slot="${previous}"] button.name`)?.focus();
		});
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && wide.current && detail) closeDetail();
	}}
/>

{#snippet detailContent(as: 'aside' | 'section')}
	{#if detail}
		<!-- `enhance` keeps the first submit handler, so each slot needs its own instance. -->
		{#key detail.key}
			<DishDetail
				slot={detail.planned.slot}
				planned={detail.planned}
				recipe={detail.recipe}
				cooking={detail.cooking}
				recipeBaseUrl={data.recipeBaseUrl}
				weekStart={data.weekStart}
				locked={confirming.active}
				readonly={data.history}
				actions={slotActions.get(detail.key)!}
				onClose={closeDetail}
				{as}
				bind:headingEl={detailHeading}
			/>
		{/key}
	{/if}
{/snippet}

{#snippet detailPanel()}
	{@render detailContent('aside')}
{/snippet}

<svelte:head>
	<title>{t.m.app.title(t.m.week.title)}</title>
</svelte:head>

<WeekHeader
	path="/week"
	prevWeek={data.prevWeek}
	nextWeek={data.nextWeek}
	heading={t.l.weekHeading(data.weekStart)}
	bind:headingEl={heading}
/>

{#if data.history}
	<p class="history">{t.l.historyText(data.weekStart)}</p>
{/if}
{#if data.plan}
	<p class="pill-row">
		<span class="pill" class:draft={!data.confirmed} class:ok={data.confirmed}
			>{data.confirmed ? t.m.week.confirmed : t.m.week.draft}</span
		>
	</p>
{/if}

{#if data.mealieError}
	<ErrorBanner message={data.mealieError} />
{:else if form?.error}
	<ErrorBanner message={form.error} />
{/if}
{#each data.unresolved as concept (concept)}
	<p class="tag-warning">
		{concept === 'mainCategory'
			? t.m.week.unresolvedCategory
			: t.m.week.unresolvedTag(
					concept in t.l.tags
						? t.l.tags[concept as ProteinTag]
						: t.l.requirements[concept as RequirementTag]
				)}
		<a href="{resolve('/settings')}#mealie-tags">{t.m.week.tagsLink}</a>.
	</p>
{/each}
{#if data.favoritesFailed}
	<p class="tag-warning">{t.m.week.favoritesFailed}</p>
{/if}
<!-- Types without a Mealie tag, or no main dishes at all, are explained above, not as missing recipes. -->
{#each data.unresolved.includes('mainCategory') ? [] : (data.plan?.unmet ?? []).filter((u) => !data.unresolved.includes(u.tag)) as u (u.tag)}
	<ErrorBanner message={t.l.unmetMessage(u)} />
{/each}

{#if data.plan}
	<div class="layout">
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
									recipe={planned ? data.recipesById[planned.recipeId] : undefined}
									actions={slotActions.get(slotKey(slot))!}
									weekStart={data.weekStart}
									locked={confirming.active}
									noAlternative={noAlternativeSlot === slotKey(slot)}
									readonly={data.history}
									onOpen={openDetail}
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
		<WeekSummary
			quotaSummary={data.quotaSummary ?? []}
			sessionCounts={data.sessionCounts}
			weekStart={data.weekStart}
			generate={data.history
				? undefined
				: {
						action: action('generate'),
						submit: generating.submit,
						active: generating.active,
						disabled: confirming.active
					}}
			confirm={{
				action: action('confirm'),
				submit: confirming.submit,
				active: confirming.active,
				disabled: generating.active
			}}
			detail={detail && wide.current ? detailPanel : undefined}
		/>
	</div>
	<dialog
		bind:this={dialog}
		aria-labelledby={detail ? `dish-${detail.key}` : undefined}
		oncancel={(e) => {
			e.preventDefault();
			closeDetail();
		}}
		onclose={() => {
			// Chrome may skip `cancel` on a repeated Esc and close the dialog directly.
			if (!wide.current) closeDetail();
		}}
		onclick={(e) => {
			if (e.target === dialog) closeDetail();
		}}
	>
		{#if detail && !wide.current}
			<div class="sheet">{@render detailContent('section')}</div>
		{/if}
	</dialog>
{:else}
	<p>{data.noWeek}</p>
	<form method="POST" action={action('generate')} use:enhance={generating.submit}>
		<button class="primary" disabled={generating.active}>
			<BusyLabel busy={generating.active} idle={t.m.week.generate} working={t.m.week.generating} />
		</button>
	</form>
{/if}

{#if data.issues.length > 0}
	<details class="card warning">
		<summary>
			<span class="warning-title">⚠ {t.m.week.unusable(data.issues.length)}</span>
			<span class="toggle" aria-hidden="true">
				<span class="when-closed">{t.m.week.showWhich(data.issues.length)}</span>
				<span class="when-open">{t.m.common.hide}</span>
			</span>
		</summary>
		<p>{t.m.week.issuesHint}</p>
		<ul class="issues">
			{#each data.issues as issue (issue.slug)}
				<li>
					<div class="issue-head">
						<span class="issue-name">{issue.name}</span>
						{#if data.recipeBaseUrl}
							<!-- eslint-disable svelte/no-navigation-without-resolve -- external Mealie URL -->
							<a
								href="{data.recipeBaseUrl}{encodeURIComponent(issue.slug)}"
								target="_blank"
								rel="noopener noreferrer"
								>{t.m.week.open}<span class="visually-hidden"> {issue.name}</span>
								{t.m.week.inMealie}
								<Icon name="external" size={16} /><span class="visually-hidden">
									{t.m.common.newTab}</span
								></a
							>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{/if}
					</div>
					<ul class="chips">
						{#each issue.problems as problem (problem)}
							<li class="chip danger">
								<span class="visually-hidden">{t.m.week.missing}: </span>{t.m.recipeProblems[
									problem
								]}
							</li>
						{/each}
					</ul>
				</li>
			{/each}
		</ul>
	</details>
{/if}

<style>
	.tag-warning {
		margin: 0 0 var(--space);
		padding: 0.5rem var(--space);
		border: 1px solid var(--danger);
		border-radius: var(--radius);
		background: var(--danger-bg);
		color: var(--danger-text);
	}

	.layout {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.pill-row,
	.history {
		margin: 0 0 0.75rem;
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

	dialog {
		width: 100%;
		max-width: 40rem;
		max-height: 90dvh;
		margin: auto auto 0;
		padding: 0;
		border: 0;
		border-radius: var(--radius-card) var(--radius-card) 0 0;
		background: var(--surface);
		color: var(--text);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.45);
	}

	.sheet {
		padding: var(--space) var(--space) calc(var(--space) + env(safe-area-inset-bottom));
	}

	.warning {
		margin-top: 2rem;
		border-color: var(--draft-text);
		background: var(--draft-bg);
	}

	.warning summary {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 0.75rem;
		min-height: 2.75rem;
		color: var(--draft-text);
		font-weight: 700;
		cursor: pointer;
		list-style: none;
	}

	.warning summary::-webkit-details-marker {
		display: none;
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.toggle::after {
		content: '';
		width: 0.5rem;
		height: 0.5rem;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: rotate(45deg) translate(-2px, -2px);
	}

	.warning[open] .toggle::after {
		transform: rotate(-135deg) translate(-2px, -2px);
	}

	.warning:not([open]) .when-open,
	.warning[open] .when-closed {
		display: none;
	}

	.warning p {
		margin: 0.25rem 0 0.75rem;
	}

	.issues {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.issue-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.25rem 0.75rem;
	}

	.issue-name {
		font-weight: 600;
	}

	.issue-head a {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 2.75rem;
		font-weight: 600;
	}
</style>
