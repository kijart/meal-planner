import type { Messages } from './es';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (weekday: number) => DAYS[weekday];
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const list = (items: string[]) =>
	items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export const en: Messages = {
	app: {
		skipLink: 'Skip to content',
		name: 'Meal Planner',
		title: (page) => `${page} · Meal Planner`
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
		legumes: 'Legumes',
		fish: 'Fish',
		'oily-fish': 'Oily fish',
		eggs: 'Eggs',
		meat: 'Meat',
		'white-meat': 'White meat'
	},
	requirements: { 'baby-safe': 'Suitable for babies', 'low-salt': 'Low in salt' },
	labels: {
		weekHeading: (fromDay, fromMonth, toDay, toMonth) =>
			fromMonth === toMonth
				? `Week of ${fromDay}–${toDay} ${toMonth}`
				: `Week of ${fromDay} ${fromMonth} – ${toDay} ${toMonth}`,
		unmet: (missing, tag) =>
			`${missing} ${plural(missing, 'recipe', 'recipes')} short of ${tag.toLowerCase()}: add more recipes in Mealie or check Recipes in Settings`,
		mealieUnreachable:
			'Mealie is not responding. Check that it is running and that MEALIE_URL in the .env file is correct.',
		mealieToken: 'Mealie does not accept the token. Check MEALIE_TOKEN in the .env file.',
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
		loggedOutOthers: 'Signed out on every other device',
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
		dailyCooking: (first) => `Day to day · the week starts on ${day(first)}`,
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
		duplicateMealieTag: (name) => `Tag already used for ‘${name}’`,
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
		pickLanguage: 'Choose a language',
		pickCookingMode: 'Choose how you cook',
		pickOtherDay: 'Choose another day or ‘None’',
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
		unresolvedTag: (name) => `‘${name}’ has no Mealie tag: choose one in`,
		unresolvedCategory: 'No Mealie category for main dishes: choose one in',
		tagsLink: 'Settings → Mealie tags',
		favoritesFailed:
			"Mealie didn't accept the favourites query (perhaps a new Mealie version): the week is planned without preferring them.",
		swapping: (where) => `Swapping ${where}…`,
		title: 'Week',
		summary: 'Week summary',
		quotas: "This week's plan",
		sessions: 'Sessions',
		dishes: (n) => `${n} ${plural(n, 'dish', 'dishes')}`,
		generate: 'Generate week',
		generateAgain: 'Generate again',
		generating: 'Generating…',
		generatingStatus: 'Generating week…',
		generated: 'Week generated',
		confirm: 'Confirm week',
		confirming: 'Confirming…',
		confirmingStatus: 'Confirming week…',
		confirmed: 'Confirmed',
		draft: 'Draft',
		unusable: (n) => `${n} ${plural(n, 'recipe cannot be used', 'recipes cannot be used')}`,
		showWhich: (n) => plural(n, 'Show it', 'Show them'),
		issuesHint: 'They are missing information in Mealie. Fill it in there and they will come back.',
		open: 'Open',
		inMealie: 'in Mealie',
		missing: 'Missing'
	},
	slot: {
		noDish: 'No dish',
		noRecipe: (where) => `No recipe for ${where}`,
		recipeUnavailable: 'Recipe not available',
		fromFreezer: 'From the freezer',
		noAlternative: 'No other recipe fits',
		swap: 'Swap',
		pin: 'Pin',
		pinned: 'Pinned',
		outOfFreezer: 'Comes out of the freezer',
		forBaby: 'For the baby',
		openInMealie: 'Open in Mealie'
	},
	sessions: {
		title: 'Cooking sessions',
		draftNotice: 'Unconfirmed draft. To confirm it, go to',
		dailyWeek:
			'This week was planned for cooking day to day: it has no cooking sessions. How you cook is set in',
		goToWeek: 'Go to Week',
		show: 'Show',
		whatToCook: 'What to cook',
		ingredients: 'Ingredients',
		bases: 'Bases',
		ticked: (n, total) => `${n} of ${total} at home`
	},
	freezer: {
		title: 'Freezer',
		dailyNotice: "Cooking day to day, planning doesn't use the freezer. How you cook is set in",
		empty: 'The freezer is empty',
		total: (n, portions) => `${n} ${plural(n, 'dish', 'dishes')} · ${portions}`,
		addTitle: 'Add to the freezer',
		dish: 'Dish',
		pickDish: 'Choose a dish',
		portions: 'Portions',
		frozenOnOptional: 'Frozen on (optional)',
		add: 'Add',
		adding: 'Adding…',
		listHeading: 'Dishes in the freezer, soonest to expire first',
		gone: (name) => `${name}: none left in the freezer`,
		removePortion: (name) => `Remove a portion of ${name}`,
		addPortion: (name) => `Add a portion of ${name}`,
		portionsOf: (name) => `Portions of ${name}`,
		savePortionsOf: (name) => `portions of ${name}`,
		frozen: (date) => `Frozen ${date}`,
		expiresSoon: (date) => `Expires soon · ${date}`,
		bestBefore: (date) => `Until ${date}`,
		reserved: (text) => `Reserved · ${text}`,
		remove: 'Remove',
		removeWhat: (name) => `remove ${name}`,
		removing: 'Removing…'
	},
	login: {
		title: 'Sign in',
		username: 'Username',
		password: 'Password',
		remember: 'Remember me on this device',
		submit: 'Sign in',
		entering: 'Signing in…'
	},
	settings: {
		mealieTags: 'Mealie tags',
		mealieTagsSummary: (n, total) => `${n} of ${total} assigned`,
		mealieTagsHint:
			'Which tag or category in your Mealie stands for each thing. If one is missing, create it in Mealie and come back.',
		mainCategory: 'Main dish (category)',
		planTypes: 'Weekly plan types',
		requirementTags: 'Requirements',
		notChosen: '— Not chosen —',
		mealieTagsOffline: "Mealie's tags can't be read right now; the chosen ones are kept.",
		title: 'Settings',
		household: 'Household settings',
		householdHint: 'Applies to the whole household. Changes are saved with the button at the end.',
		language: 'Language',
		languageNames: { es: 'Español', en: 'English' },
		errorSummary: 'Check the fields with errors:',
		family: 'Family',
		membersHint: 'How much each person eats: 1 = an adult, 0.5 = half.',
		name: 'Name',
		portion: 'Portion',
		person: (n) => `Person ${n}`,
		personName: (n) => `Name of person ${n}`,
		personPortion: (n) => `Portion of person ${n}`,
		thePerson: (n) => `person ${n}`,
		removePerson: (name) => `Remove ${name}`,
		addPerson: 'Add person',
		total: 'Total',
		quotas: 'Weekly plan',
		quotasSummary: (n, meals) => `${n} of ${meals} meals planned`,
		quotaHint: (meals) => `How many meals of each type. Must add up to ${meals}.`,
		removeQuota: (tag) => `Remove a meal of ${tag}`,
		addQuota: (tag) => `Add a meal of ${tag}`,
		plannedMeals: 'Meals to plan',
		dayLetters: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
		mealOnDay: (meal, day) => `${meal} on ${day}`,
		mealsPlanned: 'Meals planned',
		mealsCount: (n, meals) => `${n} of ${meals} meals`,
		cookingDays: 'Cooking days',
		mainSession: 'Main session',
		mainSessionHint: "The planner's week starts on this day.",
		secondSession: 'Second session',
		cookingMode: 'How you cook',
		cookingModes: { daily: 'Day to day', batch: 'Batch cooking' },
		cookingModeHint:
			'Day to day: each dish is cooked on the day it is eaten. Batch cooking: cook in one or two sessions and keep dishes in the fridge or freezer.',
		weekStart: 'Week starts on',
		none: 'None',
		variety: 'Variety',
		varietyWeeks: 'Do not repeat a dish for (weeks)',
		favoriteWeight: 'Prefer favourites',
		favoriteHint:
			'The ones anyone in the household marks in Mealie. 2 = twice as likely as another dish.',
		repeatWeight: 'Repeat within the week',
		repeatHint: '2 = twice as likely to cook a dish for two days.',
		recipes: 'Recipes',
		recipesHint: 'Only recipes that are:',
		save: 'Save settings',
		more: 'More options',
		mealieConnected: (group) => `Connected (group ${group})`,
		mealieOffline: 'Not connected',
		mealieAbout: 'The planner reads recipes from Mealie and saves the week and the shopping there.',
		export: 'Export settings',
		exportSummary: 'All household settings',
		download: 'Download config.json',
		import: 'Import settings',
		importSummary: 'From a config.json',
		importFile: 'Settings file',
		importButton: 'Import',
		importing: 'Importing…',
		appearance: 'Appearance',
		theme: 'Theme',
		themes: { system: 'Automatic (follows the system)', light: 'Light', dark: 'Dark' },
		themesShort: { system: 'Automatic', light: 'Light', dark: 'Dark' },
		saveTheme: 'Save theme',
		clear: 'Delete data',
		clearSummary: 'Weeks, freezer or settings',
		clearQuestion: 'Delete this data?',
		cannotUndo: 'This cannot be undone.',
		exportFirst: 'Export the settings first',
		clearYes: 'Yes, delete',
		clearing: 'Deleting…',
		whatToClear: 'What to delete',
		clearButton: 'Delete…',
		clearOptions: {
			weeks: {
				label: 'Weeks',
				hint: 'Deletes every week, history included: recent dishes may come up again. In Mealie, the menu, thaw reminders and shopping lists the planner created are deleted.'
			},
			freezer: {
				label: 'Freezer',
				hint: 'Empties the freezer. Saved weeks still show those dishes, but no longer take portions from it.'
			},
			config: {
				label: 'Settings',
				hint: 'Family, weekly plan, cooking days, variety and recipes go back to their defaults. Weeks already generated do not change.'
			}
		},
		session: 'Session',
		sessionSummary: 'Sign out here or on other devices',
		logout: 'Sign out',
		logoutOthers: 'Sign out on every other device',
		logoutOthersHint: 'This device stays signed in.'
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
		cookDouble: 'Cook double to freeze',
		save: 'Save',
		cancel: 'Cancel',
		confirm: 'Confirm',
		close: 'Close',
		dismiss: 'Dismiss',
		hide: 'Hide',
		newTab: '(opens in a new tab)'
	},
	ingredients: {
		toTaste: (food) => `${food} (to taste)`,
		withUnit: (quantity, food) => `${quantity} ${food}`
	},
	mealie: {
		noDish: 'No dish',
		recipeUnavailable: 'Recipe not available',
		thaw: (name) => `Thaw: ${name}`,
		shoppingList: (weekday, dm) => `Shopping ${day(weekday)} ${dm}`,
		weekShoppingList: (dm) => `Shopping week ${dm}`
	},
	recipeProblems: {
		fridgeDays: 'Days in the fridge',
		freezable: 'Whether it freezes',
		servings: 'Servings',
		proteinTag: 'Protein type'
	}
};
