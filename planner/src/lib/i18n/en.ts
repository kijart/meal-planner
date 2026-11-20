import type { Messages } from './es';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (weekday: number) => DAYS[weekday];
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const list = (items: string[]) =>
	items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export const en: Messages = {
	app: {
		skipLink: 'Skip to content'
	},
	days: DAYS,
	months: [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	],
	meals: { lunch: 'Lunch', dinner: 'Dinner' },
	tags: {
		legumbre: 'Legumes',
		pescado: 'Fish',
		'pescado-azul': 'Oily fish',
		huevo: 'Eggs',
		carne: 'Meat',
		'carne-blanca': 'White meat'
	},
	requirements: { 'apto-bebe': 'Suitable for babies', 'bajo-en-sal': 'Low in salt' },
	labels: {
		weekHeading: (fromDay, fromMonth, toDay, toMonth) =>
			fromMonth === toMonth
				? `Week of ${fromDay}–${toDay} ${toMonth}`
				: `Week of ${fromDay} ${fromMonth} – ${toDay} ${toMonth}`,
		unmet: (missing, tag) =>
			`${missing} ${plural(missing, 'recipe', 'recipes')} short of ${tag.toLowerCase()}: add more recipes in Mealie or check Recipes in Settings`,
		mealieUnreachable:
			'Cannot connect to Mealie. Check MEALIE_URL and MEALIE_TOKEN in the .env file.',
		mealieRejected:
			'Mealie rejected the operation. A recipe may have been deleted or changed in Mealie: check the week.',
		noWeekCurrent: 'No plan for this week yet',
		noWeekOther: (heading) =>
			`No plan yet for the ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`,
		history: (weekday) =>
			`This week starts on ${day(weekday)}, from before the main session day changed.`,
		portions: (n, text) => `${text} ${plural(n, 'portion', 'portions')}`,
		reserved: (dm, meal, weekday) => `Week of ${dm} · ${meal} on ${day(weekday)}`,
		weekConfirmed: 'Week saved to Mealie',
		noAlternative: 'No other recipe fits this meal.',
		settingsSaved: 'Settings saved',
		settingsImported: 'Settings imported',
		themeSaved: 'Theme saved',
		cooking: (weekday) => `Cooked on ${day(weekday)}`,
		staleWeek: 'This week is no longer in the planner. Open Week again.',
		mayNotKeep: (weekday) => `⚠ May not keep until ${day(weekday)}`,
		slotWhere: (meal, weekday) => `${meal.toLowerCase()} on ${day(weekday)}`,
		thaw: (weekday, date) => `Thaw on ${day(weekday)} ${date}`,
		keeping: (freezable, fridgeDays) =>
			`${freezable ? 'Freezes' : 'Does not freeze'} · keeps ${fridgeDays} ${plural(fridgeDays, 'day', 'days')} in the fridge`,
		eatDays: (weekdays) => list(weekdays.map(day)),
		freezeChip: (n, weekday) => `❄ Freeze ${n} for ${day(weekday)}`,
		family: (people, portions, portionsText) =>
			`${people} ${plural(people, 'person', 'people')} · ${plural(people, 'eats', 'eat')} ${portionsText} adult ${plural(portions, 'portion', 'portions')}`,
		variety: (weeks, favorite, repeat) =>
			[
				weeks > 0 ? `No repeats for ${weeks} ${plural(weeks, 'week', 'weeks')}` : 'Repeats allowed',
				favorite && `favourites ${favorite}`,
				repeat && `repeat in the week ${repeat}`
			]
				.filter(Boolean)
				.join(' · '),
		cookingDays: (main, second) =>
			`${DAYS[main]} · ${second === null ? 'no second session' : `second on ${day(second)}`}`,
		allRecipes: 'All recipes',
		clearWeeks: (weeks, confirmed) => {
			const text = `${weeks} ${plural(weeks, 'week', 'weeks')}`;
			if (weeks === 1 && confirmed === 1) return `${text}, confirmed in Mealie`;
			if (confirmed === 0) return text;
			return `${text}, ${confirmed} of them confirmed in Mealie`;
		},
		clearFreezer: (n) => `${n} ${plural(n, 'dish', 'dishes')} in the freezer`,
		clearConfig: 'The settings',
		cleared: (names) => `Data deleted: ${list(names)}.`,
		clearTargets: { weeks: 'weeks', freezer: 'freezer', config: 'settings' }
	},
	errors: {
		duplicateTag: 'The weekly plan repeats a type',
		duplicateSlot: 'Repeated meal',
		noMeals: 'Tick at least one meal',
		sameSessionDay: 'The second session cannot be on the main session day',
		quotasSum: (meals) => `The quotas must add up to ${meals}`,
		total: (meals, total) => `The plan must add up to ${meals} meals (now ${total})`,
		missingPortions: 'Enter the portions',
		negativePortions: 'Portions cannot be negative',
		missingDish: 'Enter the dish',
		invalidDate: 'Invalid date',
		goneFromFreezer: 'That dish is no longer in the freezer',
		integer: 'Enter a whole number (0 or more)',
		positive: 'Enter a number greater than 0',
		memberName: 'Enter the name',
		noMembers: 'Add at least one person',
		invalidMeal: 'Invalid meal',
		pickDay: 'Choose a day',
		pickOtherDay: 'Choose another day or «None»',
		invalidRequirement: 'Invalid requirement',
		invalidFile: 'Invalid settings file',
		historyWeek: 'This week is from before the main session day changed: it cannot be edited.',
		invalidRecipe: 'Invalid recipe',
		invalidItem: 'Invalid item',
		noTarget: 'Tick at least one option',
		clearFailed: 'Could not delete in Mealie. Nothing was deleted; try again.',
		tooManyAttempts: 'Too many attempts. Wait a few minutes.',
		wrongPassword: 'Wrong password'
	},
	week: {
		swapping: (where) => `Swapping ${where}…`
	},
	nav: {
		label: 'Main',
		week: 'Week',
		sessions: 'Sessions',
		freezer: 'Freezer',
		settings: 'Settings',
		help: 'Help'
	},
	common: {
		saving: 'Saving…',
		prevWeek: 'Previous week',
		nextWeek: 'Next week',
		cookDouble: 'Cook double to freeze'
	},
	mealie: {
		noDish: 'No dish',
		recipeUnavailable: 'Recipe not available',
		thaw: (name) => `Thaw: ${name}`,
		shoppingList: (weekday, dm) => `Shopping ${day(weekday)} ${dm}`
	},
	recipeProblems: {
		fridgeDays: 'Days in the fridge',
		freezable: 'Whether it freezes',
		servings: 'Servings',
		proteinTag: 'Protein type'
	}
};
