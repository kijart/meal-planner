import { addDays, currentWeekStart, weekdayOf } from '../core/dates';
import type { Day, Language, Meal, RequirementTag, Slot, UnmetQuota, Weekday } from '../core/types';
import { weekdayOfDay } from '../core/week-days';
import { localeOf, messagesFor } from '../i18n';
import { ingredientText } from './quantity';

export type ClearTarget = 'weeks' | 'freezer' | 'config';

const dayMonth = (date: string) => {
	const [, m, d] = date.split('-');
	return `${d}/${m}`;
};

export function dateText(date: string): string {
	const [y, m, d] = date.split('-');
	return `${d}/${m}/${y}`;
}

const dayNumber = (date: string) => {
	const [y, m, d] = date.split('-').map(Number);
	return Date.UTC(y, m - 1, d) / 86_400_000;
};

export const expiresSoon = (bestBefore: string, today: string) =>
	dayNumber(bestBefore) - dayNumber(today) <= 14;

function createLabels(language: Language) {
	const m = messagesFor(language);
	const l = m.labels;
	const number = new Intl.NumberFormat(localeOf(language), { maximumFractionDigits: 2 });
	const weekdayAt = (weekStart: string, day: Day) => weekdayOfDay(weekStart, day);
	const parts = (date: string) => {
		const [, mm, dd] = date.split('-').map(Number);
		return { day: dd, month: m.months[mm - 1] };
	};

	const weekHeading = (weekStart: string) => {
		const from = parts(weekStart);
		const to = parts(addDays(weekStart, 6));
		return l.weekHeading(from.day, from.month, to.day, to.month);
	};

	const formStatusText = (form: unknown): string => {
		if (typeof form !== 'object' || form === null) return '';
		const f = form as {
			confirmed?: unknown;
			generated?: unknown;
			noAlternative?: unknown;
			saved?: unknown;
			action?: unknown;
			themeSaved?: unknown;
			loggedOutOthers?: unknown;
			cleared?: ClearTarget[];
		};
		if (f.confirmed) return l.weekConfirmed;
		if (f.generated) return m.week.generated;
		if (f.noAlternative) return l.noAlternative;
		if (f.saved) return f.action === 'import' ? l.settingsImported : l.settingsSaved;
		if (f.themeSaved) return l.themeSaved;
		if (f.loggedOutOthers) return l.loggedOutOthers;
		if (f.cleared) return clearedText(f.cleared);
		return '';
	};

	const clearedText = (targets: ClearTarget[]) => l.cleared(targets.map((t) => l.clearTargets[t]));

	return {
		messages: m,
		tags: m.tags,
		requirements: m.requirements,
		meals: m.meals,
		dayName: (weekday: Weekday) => m.days[weekday],
		weekHeading,
		unmetMessage: (u: UnmetQuota) => l.unmet(u.missing, m.tags[u.tag]),
		/** No answer, or a proxy's 502–504 in front of a stopped Mealie, means it is down. */
		mealieErrorText: (status: number | null) =>
			status === null || (status >= 502 && status <= 504)
				? l.mealieUnreachable
				: status === 401 || status === 403
					? l.mealieToken
					: l.mealieRejected,
		// A week starts on its own main session day, so its start's weekday finds the current week.
		noWeekText: (weekStart: string, today: string) =>
			weekStart === currentWeekStart(today, weekdayOf(weekStart))
				? l.noWeekCurrent
				: l.noWeekOther(weekHeading(weekStart)),
		historyText: (weekStart: string) => l.history(weekdayOf(weekStart)),
		sessionHeading: (weekStart: string, day: Day) =>
			`${m.days[weekdayAt(weekStart, day)]} ${dayMonth(addDays(weekStart, day))}`,
		formatNumber: (n: number) => number.format(n),
		portionsText: (n: number) => {
			const text = number.format(n);
			return l.portions(text === '1' ? 1 : 2, text);
		},
		shortDateText: (date: string, today: string) => {
			const [y, mm, dd] = date.split('-');
			const text = `${Number(dd)} ${m.months[Number(mm) - 1].slice(0, 3)}`;
			return y === today.slice(0, 4) ? text : `${text} ${y}`;
		},
		reservedText: (reservedFor: { weekStart: string; slot: { day: Day; meal: Meal } } | null) => {
			if (!reservedFor) return '—';
			const { day, meal } = reservedFor.slot;
			return l.reserved(
				dayMonth(reservedFor.weekStart),
				m.meals[meal],
				weekdayAt(reservedFor.weekStart, day)
			);
		},
		formStatusText,
		cookingText: (weekStart: string, day: Day) => l.cooking(weekdayAt(weekStart, day)),
		staleWeek: l.staleWeek,
		mayNotKeepText: (weekStart: string, eatSlots: Slot[]) =>
			l.mayNotKeep(weekdayAt(weekStart, eatSlots[eatSlots.length - 1].day)),
		slotWhere: (weekStart: string, slot: Slot) =>
			l.slotWhere(m.meals[slot.meal], weekdayAt(weekStart, slot.day)),
		thawText: (date: string) => l.thaw(weekdayOf(date), Number(date.slice(-2))),
		keepingText: (freezable: boolean, fridgeDays: number) => l.keeping(freezable, fridgeDays),
		eatDaysText: (weekStart: string, slots: Slot[]) =>
			l.eatDays([...new Set(slots.map((s) => s.day))].map((d) => weekdayAt(weekStart, d))),
		freezeChips: (weekStart: string, slots: Slot[]) => {
			const counts = new Map<Day, number>();
			for (const s of slots) counts.set(s.day, (counts.get(s.day) ?? 0) + 1);
			return [...counts].map(([day, n]) => l.freezeChip(n, weekdayAt(weekStart, day)));
		},
		familySummary: (members: { factor: number }[]) => {
			const total = members.reduce((sum, x) => sum + (Number.isFinite(x.factor) ? x.factor : 0), 0);
			return l.family(members.length, total, number.format(Math.round(total * 100) / 100));
		},
		varietySummary: (weeks: number, favoriteWeight: number, repeatWeight: number) => {
			const factor = (n: number) => (n > 0 ? `×${number.format(n)}` : null);
			return l.variety(weeks, factor(favoriteWeight), factor(repeatWeight));
		},
		cookingDaysSummary: (main: Weekday, second: Weekday | null) => l.cookingDays(main, second),
		dailyCookingSummary: (first: Weekday) => l.dailyCooking(first),
		requirementsSummary: (tags: RequirementTag[]) =>
			tags.length === 0 ? l.allRecipes : tags.map((t) => m.requirements[t]).join(' · '),
		clearLines: (s: {
			weeks: number | null;
			confirmedWeeks: number;
			freezerItems: number | null;
			config: boolean;
		}) => {
			const lines: string[] = [];
			if (s.weeks !== null) lines.push(l.clearWeeks(s.weeks, s.confirmedWeeks));
			if (s.freezerItems !== null) lines.push(l.clearFreezer(s.freezerItems));
			if (s.config) lines.push(l.clearConfig);
			return lines;
		},
		clearedText,
		ingredientText: (line: Parameters<typeof ingredientText>[0]) =>
			ingredientText(line, { ...m.ingredients, decimal: (n) => number.format(n) })
	};
}

export type Labels = ReturnType<typeof createLabels>;

const cache = new Map<Language, Labels>();

export function labelsFor(language: Language): Labels {
	let labels = cache.get(language);
	if (!labels) cache.set(language, (labels = createLabels(language)));
	return labels;
}
