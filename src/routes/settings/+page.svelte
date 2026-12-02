<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		COOKING_MODES,
		LANGUAGES,
		PROTEIN_TAGS,
		REQUIREMENT_TAGS,
		TAG_CONCEPTS
	} from '#lib/core/types.ts';
	import type {
		HouseholdConfig,
		ProteinTag,
		RequirementTag,
		TagConcept,
		Weekday
	} from '#lib/core/types.ts';
	import type { Organizer, ResolvedTags } from '#lib/core/tag-map.ts';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import SettingsSection from '#lib/ui/SettingsSection.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import { i18n } from '#lib/i18n/context.ts';
	import { THEMES, type Theme } from '#lib/ui/theme.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = i18n();

	const TAGS = Object.keys(t.l.tags) as ProteinTag[];
	const mealKey = (m: { weekday: number; meal: string }) => `${m.weekday}-${m.meal}`;
	const parse = (raw: string) => {
		const t = raw.trim().replace(',', '.');
		return t === '' ? NaN : Number(t);
	};

	interface Initial {
		language: string;
		cookingMode: string;
		members: { name: string; factor: string }[];
		quotas: Record<string, string>;
		plannedMeals: string[];
		mainSessionDay: string;
		secondSessionDay: string;
		varietyWeeks: string;
		favoriteWeight: string;
		repeatWeight: string;
		requirements: string[];
		mealie: { mainCategory: string; tags: Record<TagConcept, string> };
	}
	// The Mealie selects start from what each concept resolves to, so name proposals show as chosen.
	function fromConfig(c: HouseholdConfig, resolved: ResolvedTags | null): Initial {
		const map = resolved ?? c.mealie;
		return {
			language: c.language,
			cookingMode: c.cookingMode,
			members: c.members.map((m) => ({ name: m.name, factor: String(m.factor) })),
			quotas: Object.fromEntries(
				TAGS.map((t) => [t, String(c.quotas.find((q) => q.tag === t)?.count ?? 0)])
			),
			plannedMeals: c.plannedMeals.map(mealKey),
			mainSessionDay: String(c.mainSessionDay),
			secondSessionDay: c.secondSessionDay === null ? '' : String(c.secondSessionDay),
			varietyWeeks: String(c.varietyWeeks),
			favoriteWeight: String(c.favoriteWeight),
			repeatWeight: String(c.repeatWeight),
			requirements: [...c.requirements],
			mealie: {
				mainCategory: map.mainCategory ?? '',
				tags: Object.fromEntries(TAG_CONCEPTS.map((t) => [t, map.tags[t] ?? ''])) as Record<
					TagConcept,
					string
				>
			}
		};
	}

	const saveForm = $derived(form && 'action' in form && form.action === 'save' ? form : null);
	const importForm = $derived(form && 'action' in form && form.action === 'import' ? form : null);
	const clearForm = $derived(
		form && 'action' in form && (form.action === 'clearPreview' || form.action === 'clear')
			? form
			: null
	);
	const clearSummaryShown = $derived(
		clearForm && 'summary' in clearForm ? (clearForm.summary ?? null) : null
	);
	const clearError = $derived(clearForm && 'clearError' in clearForm ? clearForm.clearError : null);
	const cleared = $derived(
		clearForm && 'cleared' in clearForm ? (clearForm.cleared ?? null) : null
	);
	// A failed confirmation keeps the panel: the same targets can be tried again.
	const clearTargets: string[] = $derived(
		clearForm && 'targets' in clearForm ? (clearForm.targets ?? []) : []
	);
	const CLEAR_OPTIONS = ['weeks', 'freezer', 'config'] as const;
	let cancelled = $state(false);
	const showConfirm = $derived(clearTargets.length > 0 && !cleared && !cancelled);
	let confirmHeading: HTMLHeadingElement | undefined = $state();
	const previewing = createPending({ after: () => confirmHeading?.focus() });
	// Checking what would be cleared changes nothing: keep the household fields as typed.
	const previewSubmit: SubmitFunction = async (input) => {
		const done = await previewing.submit(input);
		return (
			done && ((opts) => done({ ...opts, update: () => opts.update({ invalidateAll: false }) }))
		);
	};
	let clearOpen = $state(untrack(() => Boolean(clearForm)));
	$effect(() => {
		if (!clearForm) return;
		clearOpen = true;
		cancelled = false;
	});
	function cancelClear(event: MouseEvent) {
		event.preventDefault();
		cancelled = true;
		document.querySelector<HTMLElement>('#clear-data > summary')?.focus();
	}
	let clearDone: HTMLParagraphElement | undefined = $state();
	// The confirmation panel goes away: focus the outcome, or the panel again after a failure.
	const clearing = createPending({
		blockPage: true,
		status: () => t.m.settings.clearing,
		after: (result) => (result.type === 'success' ? clearDone : confirmHeading)?.focus()
	});
	const errors: Record<string, string> = $derived(
		(saveForm && 'errors' in saveForm ? saveForm.errors : undefined) ?? {}
	);

	// Form state lives on the client so the totals update live; a failed save refills what was typed.
	const initial: Initial = untrack(
		() =>
			(saveForm && 'values' in saveForm && saveForm.values) ||
			fromConfig(data.config, data.resolved)
	);
	let nextKey = 0;
	let language = $state(initial.language);
	let cookingMode = $state(initial.cookingMode);
	const daily = $derived(cookingMode === 'daily');
	let members = $state(initial.members.map((m) => ({ ...m, key: nextKey++ })));
	let quotas = $state(initial.quotas);
	let plannedMeals = $state(initial.plannedMeals);
	let mainSessionDay = $state(initial.mainSessionDay);
	let secondSessionDay = $state(initial.secondSessionDay);
	let varietyWeeks = $state(initial.varietyWeeks);
	let favoriteWeight = $state(initial.favoriteWeight);
	let repeatWeight = $state(initial.repeatWeight);
	let requirements = $state(initial.requirements);
	let mealieMap = $state(initial.mealie);

	// After an import the server data changes: show the imported config.
	let seen = untrack(() => data.config);
	$effect(() => {
		if (data.config === seen) return;
		seen = data.config;
		const c = fromConfig(data.config, data.resolved);
		language = c.language;
		cookingMode = c.cookingMode;
		members = c.members.map((m) => ({ ...m, key: nextKey++ }));
		quotas = c.quotas;
		plannedMeals = c.plannedMeals;
		mainSessionDay = c.mainSessionDay;
		secondSessionDay = c.secondSessionDay;
		varietyWeeks = c.varietyWeeks;
		favoriteWeight = c.favoriteWeight;
		repeatWeight = c.repeatWeight;
		requirements = c.requirements;
		mealieMap = c.mealie;
	});

	const memberTotal = $derived(
		members.reduce((sum, m) => sum + (Number.isFinite(parse(m.factor)) ? parse(m.factor) : 0), 0)
	);
	const quotaTotal = $derived(
		TAGS.reduce((sum, t) => sum + (Number.isFinite(parse(quotas[t])) ? parse(quotas[t]) : 0), 0)
	);
	const mealCount = $derived(plannedMeals.length);
	const mealieChosen = $derived(
		(mealieMap.mainCategory ? 1 : 0) + TAG_CONCEPTS.filter((c) => mealieMap.tags[c]).length
	);
	const byName = (list: Organizer[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
	const mealieCategories = $derived(byName(data.organizers?.categories ?? []));
	const mealieTags = $derived(byName(data.organizers?.tags ?? []));
	const totalError = $derived(
		quotaTotal === mealCount ? null : t.m.errors.total(mealCount, quotaTotal)
	);

	const idOf = (key: string) => `f-${key.replaceAll('.', '-')}`;
	const errId = (key: string) => `${idOf(key)}-error`;
	const describedBy = (key: string, extra?: string | null) =>
		[errors[key] ? errId(key) : null, extra].filter(Boolean).join(' ') || undefined;
	const invalid = (key: string) => (errors[key] ? 'true' : undefined);
	const VARIETY_KEYS = ['varietyWeeks', 'favoriteWeight', 'repeatWeight'];
	const COOKING_KEYS = ['cookingMode', 'mainSessionDay', 'secondSessionDay'];
	// Following a same-page link scrolls but does not move focus to a field.
	function focusTarget(event: MouseEvent) {
		const id = (event.currentTarget as HTMLAnchorElement).hash.slice(1);
		const target = document.getElementById(id);
		// Only Chromium opens a closed section when following a link into it.
		const section = target?.closest('details');
		if (section) section.open = true;
		target?.focus();
	}
	function anchorOf(key: string): string {
		if (key === 'total') return 'quotas';
		if (key === 'plannedMeals') return 'planned-meals';
		if (key === 'members') return 'family';
		if (VARIETY_KEYS.includes(key) || COOKING_KEYS.includes(key)) return key;
		const person = /^members\.(\d+)\.(name|factor)$/.exec(key);
		if (person) return `member-${members[Number(person[1])]?.key}-${person[2]}`;
		return idOf(key);
	}
	const summary = $derived(
		Object.entries(errors).map(([key, message]) => ({
			message,
			href: `#${anchorOf(key)}`
		}))
	);

	const saving = createPending();
	const importing = createPending();
	// Keep what the user typed after a save: only the import should refresh the fields.
	const saveSubmit: SubmitFunction = async (input) => {
		const done = await saving.submit(input);
		return done && ((opts) => done({ ...opts, update: () => opts.update({ reset: false }) }));
	};

	let theme = $state(untrack(() => data.theme));
	let submittedTheme: Theme | null = null;
	let themeForm: HTMLFormElement | undefined;
	// A change made while a save is running is sent once that save ends.
	const themeSaving = createPending({
		after: () => {
			if (theme !== submittedTheme) themeForm?.requestSubmit();
		}
	});
	// The theme belongs to this device: saving it must neither reload the household fields nor reset the choice.
	const themeSubmit: SubmitFunction = async (input) => {
		const done = await themeSaving.submit(input);
		if (done) submittedTheme = input.formData.get('theme') as Theme;
		return (
			done &&
			((opts) =>
				done({ ...opts, update: () => opts.update({ invalidateAll: false, reset: false }) }))
		);
	};
	const signingOut = createPending();
	// Unsaved household changes must survive signing other devices out.
	const signOutSubmit: SubmitFunction = async (input) => {
		const done = await signingOut.submit(input);
		return (
			done && ((opts) => done({ ...opts, update: () => opts.update({ invalidateAll: false }) }))
		);
	};
	function applyTheme() {
		const root = document.documentElement;
		if (theme === 'system') delete root.dataset.theme;
		else root.dataset.theme = theme;
		themeForm?.requestSubmit();
	}

	type Section = 'family' | 'quotas' | 'cooking' | 'variety' | 'recipes' | 'mealieTags';
	function sectionOf(key: string): Section | null {
		if (key.startsWith('members')) return 'family';
		if (key.startsWith('quota') || key === 'total' || key === 'plannedMeals') return 'quotas';
		if (COOKING_KEYS.includes(key)) return 'cooking';
		if (VARIETY_KEYS.includes(key)) return 'variety';
		if (key.startsWith('mealie.')) return 'mealieTags';
		return key === 'requirements' ? 'recipes' : null;
	}
	const withErrors = (keys: string[]) => {
		const open: Partial<Record<Section, boolean>> = {};
		for (const key of keys) {
			const section = sectionOf(key);
			if (section) open[section] = true;
		}
		return open;
	};
	let opened: Record<Section, boolean> = $state({
		family: false,
		quotas: false,
		cooking: false,
		variety: false,
		recipes: false,
		mealieTags: false,
		...untrack(() => withErrors(Object.keys(errors)))
	});
	$effect(() => {
		for (const section of Object.keys(withErrors(Object.keys(errors))) as Section[])
			opened[section] = true;
	});

	// The − / ＋ quota buttons need JavaScript; without it the numbers are typed.
	let scripted = $state(false);
	onMount(() => (scripted = true));

	// Semana links to /settings#mealie-tags: open the section the link points at.
	afterNavigate(async ({ to }) => {
		if (to?.url.hash !== '#mealie-tags') return;
		opened.mealieTags = true;
		await tick();
		document.getElementById('mealie-tags')?.scrollIntoView();
	});
	function stepQuota(tag: ProteinTag, delta: 1 | -1) {
		const current = parse(quotas[tag]);
		quotas[tag] = String(Math.max(0, (Number.isFinite(current) ? current : 0) + delta));
	}

	const MONDAY_FIRST: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
	const mainDay = $derived((Number(mainSessionDay) || 0) as Weekday);
	// The grid follows the week as the planner shows it: from the main session day on.
	const weekColumns = $derived(Array.from({ length: 7 }, (_, i) => ((mainDay + i) % 7) as Weekday));
	// A clash kept from day to day stays selectable, so saving shows its error instead of dropping it.
	const secondOptions = $derived(
		MONDAY_FIRST.filter((d) => d !== mainDay || String(d) === secondSessionDay)
	);
	function changeMainDay() {
		// Day to day keeps the hidden second day as stored.
		if (!daily && secondSessionDay === mainSessionDay) secondSessionDay = '';
	}

	let addButton: HTMLButtonElement | undefined;
	function addMember() {
		const key = nextKey++;
		members.push({ name: '', factor: '1', key });
		queueMicrotask(() =>
			requestAnimationFrame(() => document.getElementById(`member-${key}-name`)?.focus())
		);
	}
	function removeMember(key: number) {
		members = members.filter((m) => m.key !== key);
		queueMicrotask(() => requestAnimationFrame(() => addButton?.focus()));
	}
</script>

{#snippet organizerSelect(
	key: string,
	name: string,
	label: string,
	options: Organizer[],
	value: string,
	set: (value: string) => void
)}
	<div class="field">
		<label for={idOf(key)}>{label}</label>
		<select
			id={idOf(key)}
			{name}
			onchange={(e) => set(e.currentTarget.value)}
			aria-invalid={invalid(key)}
			aria-describedby={describedBy(key)}
		>
			<option value="" selected={value === ''}>{t.m.settings.notChosen}</option>
			{#each options as o (o.id)}
				<option value={o.id} selected={o.id === value}>{o.name}</option>
			{/each}
		</select>
		{#if errors[key]}<p class="error" id={errId(key)}>{errors[key]}</p>{/if}
	</div>
{/snippet}

<svelte:head>
	<title>{t.m.app.title(t.m.settings.title)}</title>
</svelte:head>

<h1>{t.m.settings.title}</h1>

<section class="household" aria-labelledby="household-heading">
	<h2 id="household-heading">{t.m.settings.household}</h2>
	<p class="household-hint">{t.m.settings.householdHint}</p>
	<form method="POST" action="?/save" use:enhance={saveSubmit} novalidate>
		{#if summary.length > 0}
			<div class="summary" role="alert">
				<p><strong>{t.m.settings.errorSummary}</strong></p>
				<ul>
					{#each summary as item (item.href)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- same-page anchor -->
						<li><a href={item.href} onclick={focusTarget}>{item.message}</a></li>
					{/each}
				</ul>
			</div>
		{/if}

		<div class="field">
			<label for="language">{t.m.settings.language}</label>
			<select
				id="language"
				name="language"
				bind:value={language}
				aria-invalid={invalid('language')}
				aria-describedby={describedBy('language')}
			>
				{#each LANGUAGES as value (value)}
					<option {value} lang={value}>{t.m.settings.languageNames[value]}</option>
				{/each}
			</select>
			{#if errors.language}
				<p class="error" id={errId('language')}>{errors.language}</p>
			{/if}
		</div>

		<SettingsSection
			title={t.m.settings.family}
			summary={t.l.familySummary(members.map((m) => ({ factor: parse(m.factor) })))}
			bind:open={opened.family}
		>
			<fieldset id="family" tabindex="-1" aria-describedby={describedBy('members', 'members-hint')}>
				<legend class="visually-hidden">{t.m.settings.family}</legend>
				<p class="hint" id="members-hint">{t.m.settings.membersHint}</p>
				{#if errors.members}<p class="error" id={errId('members')}>{errors.members}</p>{/if}
				<div class="member-head" aria-hidden="true">
					<span>{t.m.settings.name}</span><span>{t.m.settings.portion}</span>
				</div>
				{#each members as m, i (m.key)}
					<fieldset class="member">
						<legend class="visually-hidden">{t.m.settings.person(i + 1)}</legend>
						<div class="member-row">
							<label class="visually-hidden" for="member-{m.key}-name">
								{t.m.settings.personName(i + 1)}
							</label>
							<input
								id="member-{m.key}-name"
								name="members.{i}.name"
								type="text"
								autocomplete="off"
								value={m.name}
								oninput={(e) => (m.name = e.currentTarget.value)}
								aria-invalid={invalid(`members.${i}.name`)}
								aria-describedby={describedBy(`members.${i}.name`)}
							/>
							<label class="visually-hidden" for="member-{m.key}-factor">
								{t.m.settings.personPortion(i + 1)}
							</label>
							<input
								id="member-{m.key}-factor"
								class="factor"
								name="members.{i}.factor"
								type="number"
								step="0.1"
								min="0.1"
								inputmode="decimal"
								value={m.factor}
								oninput={(e) => (m.factor = e.currentTarget.value)}
								aria-invalid={invalid(`members.${i}.factor`)}
								aria-describedby={describedBy(`members.${i}.factor`)}
							/>
							<button
								type="button"
								class="remove"
								disabled={members.length === 1}
								onclick={() => removeMember(m.key)}
								aria-label={t.m.settings.removePerson(m.name || t.m.settings.thePerson(i + 1))}
							>
								✕
							</button>
						</div>
						{#if errors[`members.${i}.name`]}
							<p class="error" id={errId(`members.${i}.name`)}>{errors[`members.${i}.name`]}</p>
						{/if}
						{#if errors[`members.${i}.factor`]}
							<p class="error" id={errId(`members.${i}.factor`)}>{errors[`members.${i}.factor`]}</p>
						{/if}
					</fieldset>
				{/each}
				<button type="button" class="add" bind:this={addButton} onclick={addMember}>
					<span aria-hidden="true">＋ </span>{t.m.settings.addPerson}
				</button>
				<p class="total" id="members-total">
					{t.m.settings.total}: {t.l.portionsText(memberTotal)}
				</p>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title={t.m.settings.quotas}
			summary={t.m.settings.quotasSummary(quotaTotal, mealCount)}
			bind:open={opened.quotas}
		>
			<fieldset
				id="quotas"
				tabindex="-1"
				aria-describedby={[totalError ? 'quota-error' : null, 'quota-hint']
					.filter(Boolean)
					.join(' ')}
			>
				<legend class="visually-hidden">{t.m.settings.quotas}</legend>
				<p class="hint" id="quota-hint">{t.m.settings.quotaHint(mealCount)}</p>
				<div class="quotas">
					{#each TAGS as tag (tag)}
						<div class="quota">
							<label for={idOf(`quota.${tag}`)}>{t.l.tags[tag]}</label>
							<div class="stepper">
								{#if scripted}
									<button
										type="button"
										aria-label={t.m.settings.removeQuota(t.l.tags[tag])}
										onclick={() => stepQuota(tag, -1)}
									>
										−
									</button>
								{/if}
								<input
									id={idOf(`quota.${tag}`)}
									name="quota.{tag}"
									type="number"
									step="1"
									min="0"
									inputmode="numeric"
									value={quotas[tag]}
									oninput={(e) => (quotas[tag] = e.currentTarget.value)}
									aria-invalid={invalid(`quota.${tag}`)}
									aria-describedby={describedBy(`quota.${tag}`, totalError ? 'quota-error' : null)}
								/>
								{#if scripted}
									<button
										type="button"
										aria-label={t.m.settings.addQuota(t.l.tags[tag])}
										onclick={() => stepQuota(tag, 1)}
									>
										＋
									</button>
								{/if}
							</div>
							{#if errors[`quota.${tag}`]}
								<p class="error" id={errId(`quota.${tag}`)}>{errors[`quota.${tag}`]}</p>
							{/if}
						</div>
					{/each}
				</div>
				<fieldset
					id="planned-meals"
					tabindex="-1"
					aria-describedby={errors.plannedMeals ? errId('plannedMeals') : undefined}
				>
					<legend>{t.m.settings.plannedMeals}</legend>
					{#if errors.plannedMeals}
						<p class="error" id={errId('plannedMeals')}>{errors.plannedMeals}</p>
					{/if}
					<table class="slots">
						<thead>
							<tr>
								<td></td>
								{#each weekColumns as day (day)}
									<th scope="col">
										<abbr title={t.l.dayName(day)}>{t.m.settings.dayLetters[day]}</abbr>
									</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each ['lunch', 'dinner'] as const as meal (meal)}
								<tr>
									<th scope="row">{t.l.meals[meal]}</th>
									{#each weekColumns as day (day)}
										<td>
											<input
												type="checkbox"
												name="plannedMeal"
												value={mealKey({ weekday: day, meal })}
												bind:group={plannedMeals}
												aria-label={t.m.settings.mealOnDay(t.l.meals[meal], t.l.dayName(day))}
											/>
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</fieldset>
				<div class="progress">
					<progress
						max={Math.max(mealCount, 1)}
						value={Math.min(quotaTotal, mealCount)}
						aria-label={t.m.settings.mealsPlanned}
					></progress>
					<p class="total">{t.m.settings.mealsCount(quotaTotal, mealCount)}</p>
				</div>
				<div aria-live="polite">
					{#if totalError}<p class="error" id="quota-error">{totalError}</p>{/if}
				</div>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title={t.m.settings.cookingDays}
			summary={daily
				? t.l.dailyCookingSummary(mainDay)
				: t.l.cookingDaysSummary(
						mainDay,
						secondSessionDay === '' ? null : (Number(secondSessionDay) as Weekday)
					)}
			bind:open={opened.cooking}
		>
			<fieldset>
				<legend class="visually-hidden">{t.m.settings.cookingDays}</legend>
				<div class="field">
					<label for="cookingMode">{t.m.settings.cookingMode}</label>
					<p class="hint" id="cookingMode-hint">{t.m.settings.cookingModeHint}</p>
					<select
						id="cookingMode"
						name="cookingMode"
						bind:value={cookingMode}
						aria-invalid={invalid('cookingMode')}
						aria-describedby={describedBy('cookingMode', 'cookingMode-hint')}
					>
						{#each COOKING_MODES as value (value)}
							<option {value}>{t.m.settings.cookingModes[value]}</option>
						{/each}
					</select>
					{#if errors.cookingMode}
						<p class="error" id={errId('cookingMode')}>{errors.cookingMode}</p>
					{/if}
				</div>
				<div class="field">
					<label for="mainSessionDay">
						{daily ? t.m.settings.weekStart : t.m.settings.mainSession}
					</label>
					{#if !daily}
						<p class="hint" id="mainSessionDay-hint">{t.m.settings.mainSessionHint}</p>
					{/if}
					<select
						id="mainSessionDay"
						name="mainSessionDay"
						bind:value={mainSessionDay}
						onchange={changeMainDay}
						aria-invalid={invalid('mainSessionDay')}
						aria-describedby={describedBy('mainSessionDay', daily ? null : 'mainSessionDay-hint')}
					>
						{#each MONDAY_FIRST as d (d)}
							<option value={String(d)}>{t.l.dayName(d)}</option>
						{/each}
					</select>
					{#if errors.mainSessionDay}
						<p class="error" id={errId('mainSessionDay')}>{errors.mainSessionDay}</p>
					{/if}
				</div>
				{#if daily}
					<input type="hidden" name="secondSessionDay" value={secondSessionDay} />
				{:else}
					<div class="field">
						<label for="secondSessionDay">{t.m.settings.secondSession}</label>
						<select
							id="secondSessionDay"
							name="secondSessionDay"
							bind:value={secondSessionDay}
							aria-invalid={invalid('secondSessionDay')}
							aria-describedby={describedBy('secondSessionDay')}
						>
							<option value="">{t.m.settings.none}</option>
							{#each secondOptions as d (d)}
								<option value={String(d)}>{t.l.dayName(d)}</option>
							{/each}
						</select>
						{#if errors.secondSessionDay}
							<p class="error" id={errId('secondSessionDay')}>{errors.secondSessionDay}</p>
						{/if}
					</div>
				{/if}
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title={t.m.settings.variety}
			summary={t.l.varietySummary(
				parse(String(varietyWeeks)) || 0,
				parse(String(favoriteWeight)),
				parse(String(repeatWeight))
			)}
			bind:open={opened.variety}
		>
			<fieldset>
				<legend class="visually-hidden">{t.m.settings.variety}</legend>
				<div class="field">
					<label for="varietyWeeks">{t.m.settings.varietyWeeks}</label>
					<input
						id="varietyWeeks"
						name="varietyWeeks"
						type="number"
						step="1"
						min="0"
						inputmode="numeric"
						bind:value={varietyWeeks}
						aria-invalid={invalid('varietyWeeks')}
						aria-describedby={describedBy('varietyWeeks')}
					/>
					{#if errors.varietyWeeks}<p class="error" id={errId('varietyWeeks')}>
							{errors.varietyWeeks}
						</p>{/if}
				</div>
				<div class="field">
					<label for="favoriteWeight">{t.m.settings.favoriteWeight}</label>
					<p class="hint" id="favoriteWeight-hint">{t.m.settings.favoriteHint}</p>
					<input
						id="favoriteWeight"
						name="favoriteWeight"
						type="number"
						step="0.1"
						min="0.1"
						inputmode="decimal"
						bind:value={favoriteWeight}
						aria-invalid={invalid('favoriteWeight')}
						aria-describedby={describedBy('favoriteWeight', 'favoriteWeight-hint')}
					/>
					{#if errors.favoriteWeight}<p class="error" id={errId('favoriteWeight')}>
							{errors.favoriteWeight}
						</p>{/if}
				</div>
				<div class="field">
					<label for="repeatWeight">{t.m.settings.repeatWeight}</label>
					<p class="hint" id="repeatWeight-hint">{t.m.settings.repeatHint}</p>
					<input
						id="repeatWeight"
						name="repeatWeight"
						type="number"
						step="0.1"
						min="0.1"
						inputmode="decimal"
						bind:value={repeatWeight}
						aria-invalid={invalid('repeatWeight')}
						aria-describedby={describedBy('repeatWeight', 'repeatWeight-hint')}
					/>
					{#if errors.repeatWeight}<p class="error" id={errId('repeatWeight')}>
							{errors.repeatWeight}
						</p>{/if}
				</div>
			</fieldset>
		</SettingsSection>

		<SettingsSection
			title={t.m.settings.recipes}
			summary={t.l.requirementsSummary(requirements as RequirementTag[])}
			bind:open={opened.recipes}
		>
			<fieldset
				id={idOf('requirements')}
				tabindex="-1"
				aria-describedby={describedBy('requirements', 'requirements-hint')}
			>
				<legend class="visually-hidden">{t.m.settings.recipes}</legend>
				<input type="hidden" name="requirementsShown" value="1" />
				<p class="hint" id="requirements-hint">{t.m.settings.recipesHint}</p>
				{#if errors.requirements}<p class="error" id={errId('requirements')}>
						{errors.requirements}
					</p>{/if}
				{#each REQUIREMENT_TAGS as tag (tag)}
					<label class="check">
						<input type="checkbox" name="requirement" value={tag} bind:group={requirements} />
						{t.l.requirements[tag]}
					</label>
				{/each}
			</fieldset>
		</SettingsSection>

		<SettingsSection
			id="mealie-tags"
			title={t.m.settings.mealieTags}
			summary={t.m.settings.mealieTagsSummary(mealieChosen, TAG_CONCEPTS.length + 1)}
			bind:open={opened.mealieTags}
		>
			<fieldset aria-describedby="mealie-tags-hint">
				<legend class="visually-hidden">{t.m.settings.mealieTags}</legend>
				<input type="hidden" name="mealieShown" value="1" />
				{#if data.organizers}
					<p class="hint" id="mealie-tags-hint">{t.m.settings.mealieTagsHint}</p>
					{@render organizerSelect(
						'mealie.mainCategory',
						'mealie.mainCategory',
						t.m.settings.mainCategory,
						mealieCategories,
						mealieMap.mainCategory,
						(v) => (mealieMap.mainCategory = v)
					)}
					{#each [{ legend: t.m.settings.planTypes, concepts: PROTEIN_TAGS }, { legend: t.m.settings.requirementTags, concepts: REQUIREMENT_TAGS }] as group (group.legend)}
						<fieldset class="tag-group">
							<legend>{group.legend}</legend>
							{#each group.concepts as c (c)}
								{@render organizerSelect(
									`mealie.${c}`,
									`mealie.tag.${c}`,
									c in t.l.tags ? t.l.tags[c as ProteinTag] : t.l.requirements[c as RequirementTag],
									mealieTags,
									mealieMap.tags[c],
									(v) => (mealieMap.tags[c] = v)
								)}
							{/each}
						</fieldset>
					{/each}
				{:else}
					<p id="mealie-tags-hint">{t.m.settings.mealieTagsOffline}</p>
					<input
						type="hidden"
						name="mealie.mainCategory"
						value={data.config.mealie.mainCategory ?? ''}
					/>
					{#each TAG_CONCEPTS as c (c)}
						<input type="hidden" name="mealie.tag.{c}" value={data.config.mealie.tags[c] ?? ''} />
					{/each}
				{/if}
			</fieldset>
		</SettingsSection>

		<button type="submit" class="primary save" disabled={saving.active}>
			<BusyLabel busy={saving.active} idle={t.m.settings.save} working={t.m.common.saving} />
		</button>
	</form>
</section>

<section class="others" aria-labelledby="others-heading">
	<h2 id="others-heading">{t.m.settings.more}</h2>
	<SettingsSection
		title="Mealie"
		summary={data.mealie.ok
			? t.m.settings.mealieConnected(data.mealie.groupSlug)
			: t.m.settings.mealieOffline}
		open={!data.mealie.ok}
	>
		{#if data.mealie.ok}
			<p>{t.m.settings.mealieAbout}</p>
		{:else if data.mealieError}
			<ErrorBanner message={data.mealieError} />
		{/if}
	</SettingsSection>
	<SettingsSection title={t.m.settings.export} summary={t.m.settings.exportSummary}>
		<p><a href={resolve('/settings/export')} download="config.json">{t.m.settings.download}</a></p>
	</SettingsSection>

	<SettingsSection
		title={t.m.settings.import}
		summary={t.m.settings.importSummary}
		open={Boolean(importForm && 'formError' in importForm && importForm.formError)}
	>
		{#if importForm && 'formError' in importForm && importForm.formError}
			<ErrorBanner message={importForm.formError} />
		{/if}
		<form
			method="POST"
			action="?/import"
			enctype="multipart/form-data"
			use:enhance={importing.submit}
		>
			<div class="field">
				<label for="import-file">{t.m.settings.importFile}</label>
				<input id="import-file" name="file" type="file" accept="application/json,.json" />
			</div>
			<button type="submit" disabled={importing.active}>
				<BusyLabel
					busy={importing.active}
					idle={t.m.settings.importButton}
					working={t.m.settings.importing}
				/>
			</button>
		</form>
	</SettingsSection>

	<SettingsSection title={t.m.settings.appearance} summary={t.m.settings.themesShort[theme]}>
		<form method="POST" action="?/theme" use:enhance={themeSubmit} bind:this={themeForm}>
			<fieldset>
				<legend>{t.m.settings.theme}</legend>
				{#each THEMES as value (value)}
					<label class="check">
						<input type="radio" name="theme" {value} bind:group={theme} onchange={applyTheme} />
						{t.m.settings.themes[value]}
					</label>
				{/each}
			</fieldset>
			<button type="submit" disabled={themeSaving.active}>
				<BusyLabel
					busy={themeSaving.active}
					idle={t.m.settings.saveTheme}
					working={t.m.common.saving}
				/>
			</button>
		</form>
	</SettingsSection>

	<SettingsSection
		id="clear-data"
		title={t.m.settings.clear}
		summary={t.m.settings.clearSummary}
		bind:open={clearOpen}
	>
		{#if cleared}
			<p class="done" tabindex="-1" bind:this={clearDone}>{t.l.clearedText(cleared)}</p>
		{/if}
		{#if clearError}
			<ErrorBanner message={clearError} />
		{/if}
		{#if showConfirm}
			<div class="confirm">
				<h3 id="clear-heading" tabindex="-1" bind:this={confirmHeading}>
					{t.m.settings.clearQuestion}
				</h3>
				{#if clearSummaryShown}
					<ul>
						{#each t.l.clearLines(clearSummaryShown) as line (line)}
							<li>{line}</li>
						{/each}
					</ul>
				{/if}
				<p><strong>{t.m.settings.cannotUndo}</strong></p>
				{#if clearTargets.includes('config')}
					<p>
						<a href={resolve('/settings/export')} download="config.json">
							{t.m.settings.exportFirst}
						</a>
					</p>
				{/if}
				<form method="POST" action="?/clear" use:enhance={clearing.submit} class="actions">
					{#each clearTargets as target (target)}
						<input type="hidden" name="target" value={target} />
					{/each}
					<button type="submit" class="danger" disabled={clearing.active}>
						<BusyLabel
							busy={clearing.active}
							idle={t.m.settings.clearYes}
							working={t.m.settings.clearing}
						/>
					</button>
					<a href="{resolve('/settings')}#clear-data" onclick={cancelClear}>{t.m.common.cancel}</a>
				</form>
			</div>
		{:else}
			<form method="POST" action="?/clearPreview" use:enhance={previewSubmit}>
				<fieldset>
					<legend>{t.m.settings.whatToClear}</legend>
					{#each CLEAR_OPTIONS as value (value)}
						<div class="field">
							<label class="check">
								<input
									type="checkbox"
									name="target"
									{value}
									aria-describedby="clear-{value}-hint"
								/>
								{t.m.settings.clearOptions[value].label}
							</label>
							<p class="hint" id="clear-{value}-hint">{t.m.settings.clearOptions[value].hint}</p>
						</div>
					{/each}
				</fieldset>
				<button type="submit" disabled={previewing.active}>{t.m.settings.clearButton}</button>
			</form>
		{/if}
	</SettingsSection>

	{#if data.passwordProtected}
		<SettingsSection title={t.m.settings.session} summary={t.m.settings.sessionSummary}>
			<form method="POST" action="/login?/logout">
				<button type="submit">{t.m.settings.logout}</button>
			</form>
			<form method="POST" action="?/logoutOthers" use:enhance={signOutSubmit} class="logout-others">
				<button type="submit" aria-describedby="logout-others-hint" disabled={signingOut.active}>
					{t.m.settings.logoutOthers}
				</button>
				<p class="hint" id="logout-others-hint">{t.m.settings.logoutOthersHint}</p>
			</form>
		</SettingsSection>
	{/if}
</section>

<style>
	.field {
		margin-bottom: var(--space);
	}
	label {
		display: block;
		font-weight: 600;
	}
	label.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		font-weight: 400;
	}
	input[type='checkbox'] {
		width: 1.5rem;
		height: 1.5rem;
	}
	input:not([type='checkbox']):not([type='file']),
	select {
		min-height: 2.75rem;
		padding: 0 0.5rem;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	input[aria-invalid='true'],
	select[aria-invalid='true'] {
		border-color: var(--danger);
		border-width: 2px;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: 700;
	}
	.tag-group {
		margin-bottom: var(--space);
	}
	.tag-group legend {
		margin-bottom: 0.5rem;
	}
	.confirm h3 {
		margin: 0 0 0.5rem;
		font-size: 1.125rem;
	}
	.confirm ul {
		margin: 0 0 0.75rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space);
	}
	button.danger {
		border-color: var(--danger);
		background: var(--danger-bg);
		color: var(--danger-text);
		font-weight: 600;
	}
	.done {
		font-weight: 600;
	}
	.logout-others {
		margin-top: var(--space);
	}
	.hint {
		margin: 0 0 0.5rem;
		color: var(--muted);
		font-size: 0.875rem;
	}
	.member-head,
	.member-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 5rem 2.75rem;
		gap: 0.5rem;
		align-items: center;
	}
	.member-head {
		color: var(--muted);
		font-size: 0.8125rem;
		font-weight: 600;
	}
	.member {
		margin-top: 0.5rem;
	}
	.member-row input {
		width: 100%;
	}
	.remove {
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0;
		font-weight: 700;
	}
	.add {
		margin-top: 0.75rem;
	}
	.quotas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.75rem var(--space);
		margin-bottom: var(--space);
	}
	.stepper {
		display: flex;
		width: fit-content;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
	}
	.stepper > :first-child {
		border-radius: var(--radius) 0 0 var(--radius);
	}
	.stepper > :last-child {
		border-radius: 0 var(--radius) var(--radius) 0;
	}
	.stepper button {
		min-width: 2.75rem;
		min-height: 2.75rem;
		border: 0;
		background: var(--skeleton);
		color: var(--text);
		font-size: 1.125rem;
		font-weight: 700;
	}
	.stepper input:not([type='checkbox']) {
		width: 3.5rem;
		border: 0;
		border-radius: 0;
		text-align: center;
	}
	.slots {
		width: 100%;
		max-width: 26rem;
		table-layout: fixed;
		border-collapse: collapse;
		margin-top: 0.5rem;
	}
	.slots th[scope='row'],
	.slots thead td {
		width: 4.25rem;
	}
	.slots th,
	.slots td {
		padding: 0.125rem;
		text-align: center;
	}
	.slots th[scope='row'] {
		padding-right: 0.5rem;
		text-align: left;
		font-weight: 600;
	}
	.slots abbr {
		text-decoration: none;
		color: var(--muted);
		font-weight: 600;
	}
	.slots input {
		display: block;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0.625rem auto;
	}
	.progress {
		margin-top: var(--space);
	}
	progress {
		width: 100%;
		height: 0.5rem;
		accent-color: var(--accent);
	}
	.save {
		width: 100%;
		margin-top: 0.25rem;
	}
	.household {
		margin-bottom: calc(var(--space) * 2);
		padding: var(--space);
		border: 1px solid var(--border);
		border-top: 4px solid var(--accent);
		border-radius: var(--radius-card);
		background: var(--ok-bg);
	}
	.household h2,
	.others h2 {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}
	.household-hint {
		margin: 0 0 var(--space);
		color: var(--ok-text);
	}
	.others h2 {
		margin-bottom: 0.75rem;
	}
	.error {
		margin: 0.25rem 0 0;
		color: var(--danger);
		font-weight: 600;
	}
	.total {
		margin: 0.5rem 0 0;
		font-weight: 600;
	}
	.summary {
		margin-bottom: var(--space);
		padding: 0.75rem var(--space);
		border: 1px solid var(--danger);
		border-left-width: 0.375rem;
		border-radius: var(--radius);
		background: var(--surface);
	}
	.summary ul {
		margin: 0;
	}
</style>
