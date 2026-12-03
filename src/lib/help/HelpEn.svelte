<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/ui/Icon.svelte';
</script>

<h1>How to use the planner</h1>

<p>
	The planner suggests the week's meals and, for batch cooking, organises the cooking sessions and
	keeps track of the freezer. Recipes, the meal calendar and the shopping list live in Mealie.
</p>

<details class="card">
	<summary><Icon name="help" size={20} /> Getting around</summary>
	<ul>
		<li>
			On a phone, the tabs are at the bottom: Week, Sessions, Freezer and Settings. On a computer
			they form the bar at the top. Sessions and Freezer only show for batch cooking.
		</li>
		<li>The <strong>?</strong> button opens this help from any page.</li>
		<li>
			Buttons show when they are busy: they are disabled and display a spinning circle until the
			action finishes.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="phone" size={20} /> On the phone</summary>
	<p>
		The planner can be installed on the home screen and then opens full screen from its own icon,
		like an app. Open it in the browser and:
	</p>
	<ul>
		<li><strong>iPhone and iPad (Safari):</strong> Share → <strong>Add to Home Screen</strong>.</li>
		<li>
			<strong>Android (Chrome):</strong> menu ⋮ → <strong>Install app</strong> (or
			<strong>Add to home screen</strong>).
		</li>
		<li>
			<strong>Android (Firefox):</strong> menu ⋮ → <strong>Install</strong> (or
			<strong>Add to Home screen</strong>).
		</li>
	</ul>
	<p>
		On Android it only installs as an app over HTTPS; over plain HTTP it adds a shortcut that opens
		in a browser tab.
	</p>
</details>

<details class="card">
	<summary><Icon name="settings" size={20} /> First things first: Settings</summary>
	<p>
		Each section of <a href={resolve('/settings')}>Settings</a> shows a summary; tap it to open it.
		Household changes are saved with <strong>Save settings</strong>.
	</p>
	<ul>
		<li>
			<strong>Language:</strong> the planner's language for the whole household (Spanish or English).
			It is also used in the notes and lists sent to Mealie.
		</li>
		<li>
			<strong>Family:</strong> how much each person eats (1 = an adult, 0.5 = half). As the children start
			eating more, raise their number and the quantities are recalculated.
		</li>
		<li>
			<strong>Weekly plan:</strong> which lunches and dinners are planned, ticked on the week grid, and
			how many of each type, using − and ＋. The plan must add up to the meals ticked.
		</li>
		<li>
			<strong>Cooking days:</strong> how you cook, and the days.
			<ul>
				<li>
					<strong>Day to day</strong>: each dish is cooked on the day it is eaten. Only the day the
					week starts is chosen. Recipes don't need to say how long they keep in the fridge or
					whether they freeze.
				</li>
				<li>
					<strong>Batch cooking</strong>: the day of the main session, which is when the planner's
					week starts, and the day of the second session, or ‘None’. Whatever is eaten on a session
					day is cooked in that session.
				</li>
			</ul>
			It can be changed at any time: nothing is deleted and weeks already planned stay as they were. The
			new way applies when the week is generated.
		</li>
		<li>
			<strong>Variety:</strong> how many weeks before a dish can repeat, how strongly to prefer favourites
			(the ones anyone in the household marks in Mealie) and how often to repeat a dish within the same
			week.
		</li>
		<li>
			<strong>Recipes:</strong> what every recipe must meet (suitable for babies, low in salt). Once there
			is no longer a baby at home, untick ‘Suitable for babies’: all recipes are used and the baby notes
			stop appearing.
		</li>
		<li>
			<strong>Mealie tags:</strong> which category in your Mealie holds the main dishes, and which tag
			stands for each type of the weekly plan and each requirement. The planner proposes the ones it finds
			by name; if one is missing, create it in Mealie and choose it here. Week warns when a needed one
			is missing.
		</li>
		<li>
			<strong>Appearance:</strong> automatic, light or dark theme, saved on each device.
		</li>
		<li>
			<strong>Delete data:</strong> to start from scratch. Choose what to delete (weeks, freezer or settings)
			and you are shown how much will be deleted before anything goes. Deleting the weeks also removes
			from Mealie the menu and shopping lists the planner created. This cannot be undone.
		</li>
		<li>
			<strong>Session:</strong> if the planner has a password, ‘Remember me on this device’ keeps you
			signed in for a few months. The last section has ‘Sign out’ and ‘Sign out on every other device’,
			useful if a phone is lost.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="external" size={20} /> Preparing a recipe in Mealie</summary>
	<ul>
		<li>
			Always: the main-dish category, a type tag (legumes, fish…) and the servings. Which tags stand
			for each one is chosen in Settings → Mealie tags.
		</li>
		<li>
			If the household ticks requirements in Settings → Recipes (suitable for babies, low in salt),
			the recipe needs those tags to be planned.
		</li>
		<li>
			For batch cooking only, in the recipe's “extras”: <code>fridge_days</code> (days in the
			fridge) and <code>freezable</code> (<code>true</code> or <code>false</code>). Optional:
			<code>freezer_months</code> and <code>toddler_notes</code> (a note for the baby).
		</li>
		<li>
			If a recipe is missing something, Week says “N recipes cannot be used” and what each one
			lacks, with a link to complete it in Mealie.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="week" size={20} /> At the weekend: Week</summary>
	<ol>
		<li>
			Go to ‘Next week’ in <a href={resolve('/week')}>Week</a> and press
			<strong>Generate week</strong>.
		</li>
		<li>
			Press a dish's name to see its details: the photo, when it is cooked, how long it keeps, the
			baby note and the <strong>Open in Mealie</strong> link.
		</li>
		<li>
			If you don't fancy a dish, press <strong>↻ Swap</strong>. To keep it when generating again,
			press <strong>📌 Pin</strong>.
		</li>
		<li>
			If it warns that recipes of a type are missing, add recipes in Mealie or check Recipes and the
			weekly plan in Settings.
		</li>
		<li>
			If ‘recipes cannot be used’ appears, those recipes are missing information in Mealie: open
			them from the warning and fill it in.
		</li>
		<li>
			Press <strong>Confirm week</strong>: the plan goes to the Mealie calendar and a shopping list
			is created for each session.
		</li>
	</ol>
</details>

<details class="card">
	<summary><Icon name="sessions" size={20} /> Before cooking: Sessions</summary>
	<p>Batch cooking only.</p>
	<ul>
		<li>
			In <a href={resolve('/sessions')}>Sessions</a>, each session has two tabs on a phone:
			<strong>What to cook</strong> and <strong>Ingredients</strong>. On a computer both are shown
			side by side.
		</li>
		<li>
			Each dish says how many servings to make, which days it is eaten and what to freeze. The baby
			note is shown separately, marked with 👶.
		</li>
		<li>
			Ingredients are listed by dish, with rounded quantities. Tick what you already have at home:
			the counter keeps the tally.
		</li>
		<li>
			The <strong>Cook double to freeze</strong> switch appears on dishes that freeze well. Afterwards,
			go back to Week and confirm again so the shopping list includes it.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="freezer" size={20} /> The freezer and day to day</summary>
	<p>The freezer is for batch cooking: when cooking day to day, planning doesn't use it.</p>
	<ul>
		<li>
			<a href={resolve('/freezer')}>Freezer</a> shows what expires soonest first. Change the
			portions with − and ＋, and add dishes with <strong>Add to the freezer</strong>.
		</li>
		<li>
			The planner suggests frozen dishes in the following weeks and takes off the portions once the
			day they are eaten has passed.
		</li>
		<li>
			<strong>Changes to the week are made here</strong> and confirmed again: anything edited directly
			in Mealie gets overwritten.
		</li>
	</ul>
</details>
