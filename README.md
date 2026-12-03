<p align="center">
  <img src="static/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">Meal Planner</h1>

<p align="center">
  The week's meals planned in one click, for families who keep their recipes in <a href="https://mealie.io">Mealie</a>. Cooking day to day or batch cooking.
</p>

<p align="center">
  Made for the phone first, and installable on its home screen like an app.
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-green">
  <img alt="Mealie v3.32" src="https://img.shields.io/badge/Mealie-v3.32-blue">
  <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-brightgreen">
  <img alt="Svelte 5" src="https://img.shields.io/badge/Svelte-5-orange">
  <img alt="SvelteKit 3" src="https://img.shields.io/badge/SvelteKit-3-orange">
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/WCAG-2.2%20AA-purple">
</p>

<p align="center">
  <a href="https://github.com/kijart/meal-planner/releases"><img alt="Latest version" src="https://img.shields.io/github/v/tag/kijart/meal-planner?sort=semver&label=version"></a>
  <a href="https://github.com/kijart/meal-planner/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/kijart/meal-planner/ci.yml?branch=master&label=CI"></a>
  <a href="https://github.com/kijart/meal-planner/blob/master/.github/dependabot.yml"><img alt="Dependabot enabled" src="https://img.shields.io/badge/Dependabot-enabled-025e8c?logo=dependabot"></a>
</p>

<p align="center">
  <a href="https://github.com/kijart/meal-planner/pkgs/container/meal-planner"><img alt="ghcr.io/kijart/meal-planner" src="https://img.shields.io/badge/ghcr.io-kijart%2Fmeal--planner-blue?logo=github"></a>
  <a href="https://hub.docker.com/r/kijart/meal-planner"><img alt="Docker Hub kijart/meal-planner" src="https://img.shields.io/docker/v/kijart/meal-planner?sort=semver&label=Docker%20Hub&logo=docker&logoColor=white"></a>
  <img alt="Image size" src="https://img.shields.io/docker/image-size/kijart/meal-planner?sort=semver&label=image">
  <img alt="Platforms: amd64, arm64" src="https://img.shields.io/badge/platforms-amd64%20%7C%20arm64-lightgrey">
</p>

<p align="center">
  <a href="#getting-started"><strong>Getting started</strong></a>
  &nbsp;·&nbsp;
  <a href="#recipe-conventions-in-mealie"><strong>Recipes in Mealie</strong></a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md"><strong>Contributing</strong></a>
</p>

<img src="docs/images/screen-week.png" alt="The Week screen: seven days of lunches and dinners with their protein types, the quotas met and the dishes per cooking session. Light theme on the left, dark on the right" width="1280">

## Contents <!-- omit in toc -->

- [Why](#why)
- [Features](#features)
- [On the phone](#on-the-phone)
- [How it works with Mealie](#how-it-works-with-mealie)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [Configuration](#configuration)
  - [Password](#password)
- [Recipe conventions in Mealie](#recipe-conventions-in-mealie)
  - [What a recipe needs](#what-a-recipe-needs)
- [Data, backups and moving hosts](#data-backups-and-moving-hosts)
- [Privacy](#privacy)
- [Accessibility](#accessibility)
- [Known limitations](#known-limitations)
- [Screenshots](#screenshots)
- [Project layout](#project-layout)
- [Development](#development)
- [Recipe tools](#recipe-tools)
- [AI assistance](#ai-assistance)
- [Contributing](#contributing)
- [License](#license)

## Why

[Mealie](https://mealie.io) is a great place to keep a family's recipes, and it has a meal-plan calendar and shopping lists. Filling that calendar every week is still a chore: picking dishes that balance legumes, fish and eggs, not repeating last week, matching what the family likes, and, for batch cooking, working out what to cook on Sunday so it still keeps on Thursday.

Meal Planner does that part. It reads the recipes from Mealie, plans the week to the household's rules in one click, and writes the meal plan and the shopping list back into Mealie.

**It is a companion to Mealie, not a replacement.** It needs a running Mealie, and Mealie stays the place for the recipes, the calendar and the shopping list. On top of Mealie it adds:

- weekly quotas per protein type (e.g. 3 legumes, 1 oily fish, 2 eggs) and variety rules;
- one-click generation, with single dishes swapped or pinned;
- portions scaled to each member of the family;
- for batch cooking: cooking sessions, fridge and freezer keeping rules, a freezer inventory and thaw reminders.

## Features

- **Two ways of cooking**, chosen in **Settings → Cooking days** and changeable at any time without losing anything:
  - **Day to day** (the default): each dish is cooked on the day it is eaten. The week is planned with quotas, variety and favourites, and one shopping list goes to Mealie. Recipes need no keeping data.
  - **Batch cooking**: dishes are cooked in one or two sessions a week and kept in the fridge or the freezer. Adds **Sessions** and **Freezer**.
- **Week:** generates the week from the household's planned meals and protein quotas (legumes, fish, oily fish, eggs, meat, white meat). Each dish can be swapped (**Swap**) or pinned (**Pin**) so it survives the next generation. **Confirm week** writes the meal plan to Mealie, with one shopping list for the week (day to day) or one per cooking session (batch cooking).
- **Sessions** (batch cooking): what to cook in each session, with portions scaled to the family, the days each dish is eaten, what to freeze and an ingredient checklist. A dish that freezes well can be cooked double to fill the freezer.
- **Freezer** (batch cooking): what is frozen, how many portions are left and when it expires. Frozen dishes are offered in later weeks and their portions are taken off once eaten. Thaw reminders go to the Mealie calendar.
- **Settings:**
  - the language of the planner (English or Spanish), also used for the notes and shopping-list names it writes into Mealie;
  - the family and how much each person eats;
  - which meals of the week are planned (lunch and dinner, any day) and how many of each protein;
  - how the household cooks and the cooking days: day to day with the day the week starts, or batch cooking with a main session, which starts the planner's week, and an optional second one;
  - variety (weeks without repeating a dish, preference for favourites, how often one dish covers two days of the same week);
  - recipe requirements (suitable for babies, low in salt);
  - which Mealie category and tags stand for main dishes, each protein type and each requirement (see [Recipe conventions in Mealie](#recipe-conventions-in-mealie)).
    Settings can be exported and imported as JSON. **Delete data** deletes the weeks, the freezer and/or the settings after a confirmation that shows what goes; deleting the weeks also deletes the meal-plan entries and shopping lists the planner created in Mealie.
- **Keeping rules** (batch cooking): a dish is only placed on a day it can reach fresh from a session, or frozen. Dishes eaten on a session day are cooked in that session.
- **Each week keeps its settings:** changing **Settings** never alters a week already generated; **Generate again** applies the new settings. Weeks stored before a change of the main session day stay viewable as read-only history.
- **Help:** an in-app guide to the weekly routine.
- **Made for the phone first** and installable on the home screen (see [On the phone](#on-the-phone)).
- Optional shared password, light and dark themes, works without JavaScript, built to WCAG 2.2 AA.

## On the phone

The planner is designed for the phone first: the navigation sits at the bottom within reach of the thumb, **Confirm week** stays in view while scrolling, and the buttons are large enough to tap (44 px). On a wide screen the same pages spread into columns.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/week-phone-dark.png">
    <img src="docs/images/week-phone-light.png" alt="The Week screen on a phone: the days stacked one under another, Confirm week fixed above the bottom navigation" width="300">
  </picture>
</p>

To install it on the home screen, open the planner in the browser and:

- **iPhone and iPad (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** menu ⋮ → **Install app** (or **Add to home screen**).
- **Android (Firefox):** menu ⋮ → **Install** (or **Add to Home screen**).

It then opens full screen from its own icon, without the browser bar. On Android it only installs as an app over HTTPS (or at `localhost`); over plain HTTP on the home network the browser adds a shortcut that opens in a tab. **Help** in the planner shows the same steps.

## How it works with Mealie

- Recipes, images, the meal-plan calendar and the shopping lists live in Mealie.
- The planner reads the recipes through the Mealie API (with a token) and keeps its own small database: settings, weeks and freezer.
- The planner owns the week. Confirming a week again replaces the meal-plan entries and shopping lists it created before, so changes made to them directly in Mealie are lost. Changes belong in the planner, followed by a new confirmation.

## Requirements

- Docker with Compose (or Podman with `podman compose`).
- For development only: Node 24.

## Getting started

1. Copy the environment file:

   ```sh
   cp .env.example .env
   chmod 600 .env
   mkdir -p data/planner
   ```

   `.env` holds the Mealie token and the planner password, so only its owner should be able to read it.

2. Start Mealie on its own:

   ```sh
   docker compose up -d mealie
   ```

3. Open <http://localhost:9000> and log in with Mealie's default admin, `changeme@example.com` / `MyPassword`. **Change that password straight away.**
4. Create an API token at <http://localhost:9000/user/profile/api-tokens> and set it in `.env` as `MEALIE_TOKEN`.
5. Start everything:

   ```sh
   docker compose up -d
   ```

6. Open <http://localhost:3000>, go to **Settings** and describe the household. **Help** explains the rest.

Compose builds the planner image from this folder. It is also published for amd64 and arm64 (a Raspberry Pi 4 or 5 works) as `ghcr.io/kijart/meal-planner` and, with the same tags, as `kijart/meal-planner` on Docker Hub. To run it instead of building, uncomment the `image:` line of the planner in `compose.yaml` and remove `build:`.

`docker compose ps` should show both services as `healthy`. **Settings → Mealie** shows whether the planner can reach Mealie.

The planner must know the exact address it is opened at, or form submissions are rejected. When it is opened at anything other than `http://localhost:3000`, set `PLANNER_PUBLIC_URL` to that address. An IP address and a host name are different origins (`http://192.168.1.10:3000` is not `http://casa.local:3000`), so use the one the phones open.

### Updating

Building from this folder:

```sh
git pull
docker compose up -d --build
```

With the published image:

```sh
docker compose pull
docker compose up -d
```

What changed in each version is on the [releases page](https://github.com/kijart/meal-planner/releases).

The `latest` tag follows every change on `master`, released or not. To update only with releases, use the major version (`ghcr.io/kijart/meal-planner:1`), which skips breaking changes, or an exact one (`:1.0.0`) to update by hand.

## Configuration

All settings go in `.env` at the repository root (git-ignored):

| Variable             | Purpose                                                                                                                                                         | In `.env.example`       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `MEALIE_TOKEN`       | Mealie API token (required). Never commit it.                                                                                                                   | `change-me`             |
| `MEALIE_PUBLIC_URL`  | Address of Mealie as opened in a browser, used for links to recipes.                                                                                            | `http://localhost:9000` |
| `MEALIE_URL`         | Address of Mealie for commands run on the host (`npm run dev`, recipe export). The container always uses `http://mealie:9000`.                                  | `http://localhost:9000` |
| `PLANNER_PUBLIC_URL` | Address the planner is opened at (see above).                                                                                                                   | `http://localhost:3000` |
| `PLANNER_PASSWORD`   | Shared password for the planner. Empty means no password.                                                                                                       | (empty)                 |
| `MEALIE_PORT`        | Host port for Mealie.                                                                                                                                           | `9000`                  |
| `PLANNER_PORT`       | Host port for the planner.                                                                                                                                      | `3000`                  |
| `BIND_ADDRESS`       | Host address both ports listen on. `0.0.0.0` opens them to the home network; `127.0.0.1` keeps them local, for a reverse proxy on the same host.                | `0.0.0.0`               |
| `TZ`                 | Time zone, which decides what "today" and "this week" are.                                                                                                      | `Europe/Madrid`         |
| `PUID`, `PGID`       | User and group the planner runs as. On Linux, set them to the output of `id -u` and `id -g` so the files in `data/planner/` belong to the user running Compose. | `1000`                  |

On Linux, `data/planner/` must exist before the first start (step 1 creates it) and belong to the user set in `PUID` and `PGID`; otherwise Docker creates it as root and the planner cannot write to it. With rootless Podman, the container's users are shifted, so add a `compose.override.yaml` with `services: { planner: { userns_mode: keep-id } }` to map `PUID` to the host user. Using a named volume instead of `./data/planner` needs `PUID=65532` and `PGID=65532`, the owner of `/data` in the image.

### Password

Set `PLANNER_PASSWORD` in `.env` and restart the planner (`docker compose up -d planner`). Leave it empty to turn the protection off.

- Every page asks for the password first. "Remember me on this device" keeps the device signed in for 180 days. Without it, the session ends when the browser closes (12 hours at most).
- "Sign out" is at the end of **Settings**.
- **Sign out on every other device**, next to it, signs out every device but the current one, for example after losing a phone. Changing the password signs every device out.
- Sessions are signed with a random secret kept in the planner's database, so a copied session cookie cannot be used to guess the password. Whoever holds both a cookie and a copy of `planner.db` still could: keep backups of `data/` as private as `.env`.
- After 5 wrong attempts from the same address, logging in is blocked for 10 minutes.
- `/health` stays public for the container health check and returns no data.

The password only protects the planner. Mealie has its own login.

## Recipe conventions in Mealie

The planner works with a fixed set of concepts: the main-dish category, six protein types (legumes, fish, oily fish, eggs, meat, white meat) and two requirements (suitable for babies, low in salt). **Settings → Mealie tags** says which category and tags of the household's own Mealie stand for each one, so any names and any language work. Until one is chosen, the planner proposes a tag or category whose slug is the expected English or Spanish name:

| Concept              | Proposed slugs                   |
| -------------------- | -------------------------------- |
| Main dish (category) | `main-course`, `plato-principal` |
| Legumes              | `legumes`, `legumbre`            |
| Fish                 | `fish`, `pescado`                |
| Oily fish            | `oily-fish`, `pescado-azul`      |
| Eggs                 | `eggs`, `huevo`                  |
| Meat                 | `meat`, `carne`                  |
| White meat           | `white-meat`, `carne-blanca`     |
| Suitable for babies  | `baby-safe`, `apto-bebe`         |
| Low in salt          | `low-salt`, `bajo-en-sal`        |

The choice is stored by Mealie id, so renaming a tag in Mealie keeps it. The planner never creates tags: create missing ones in Mealie, then choose them in Settings. Week warns about any concept the household needs that has no tag.

### What a recipe needs

| What                                                                             | Where in Mealie              | Needed                                                                 |
| -------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| The main-dish category                                                           | Categories                   | always: other recipes are not planned                                  |
| One protein-type tag (several if it fits more than one, e.g. fish and oily fish) | Tags                         | always                                                                 |
| Servings                                                                         | Servings (or yield quantity) | always: portions are scaled from it                                    |
| Each requirement the household ticks under **Settings → Recipes**                | Tags                         | only for those households ("Suitable for babies" is ticked by default) |
| `fridge_days`, `freezable`                                                       | Recipe settings → extras     | batch cooking only                                                     |
| `freezer_months`, `toddler_notes`                                                | Recipe settings → extras     | optional                                                               |

The extras are key/value pairs:

| Key              | Value                                   | Required for batch cooking |
| ---------------- | --------------------------------------- | -------------------------- |
| `fridge_days`    | days it keeps in the fridge, e.g. `3`   | yes                        |
| `freezable`      | `true` or `false`                       | yes                        |
| `freezer_months` | months it keeps frozen, e.g. `3`        | no (3 when missing)        |
| `toddler_notes`  | free text shown for the youngest eaters | no                         |

An example, for a household tagged in Spanish:

- **Name:** Lentejas con verduras
- **Category:** Plato principal
- **Tags:** Legumbre, Apto bebé
- **Servings:** 4
- **Extras:** `fridge_days` = `3`, `freezable` = `true`, `freezer_months` = `3`, `toddler_notes` = `Sin sal; chafar las lentejas`

Cooking day to day, the same recipe works without any extra.

**When something is missing,** Week says "N recipes cannot be used" (in Spanish «N recetas no se pueden usar») with a list of what each one lacks (servings, protein type, and for batch cooking the days in the fridge or whether it freezes) and a link to fix it in Mealie. A recipe outside the main-dish category, or without a requirement the household ticks, is simply not planned and not listed. A concept with no Mealie tag at all shows its own warning, pointing to **Settings → Mealie tags**.

`toddler_notes` is shown only while "Suitable for babies" is ticked. Recipes marked as favourites in Mealie by anyone in the household are picked more often. Mealie has no API for a household's favourites, so the planner asks for the recipes matching the query filter `favoritedBy.householdId`, which relies on Mealie internals; it is tested with Mealie v3.32. If a newer Mealie rejects that filter, the planner keeps planning without preferring favourites and **Week** says so.

Week lists the main dishes that miss one of these values, with a link to fix each one in Mealie. Ingredients parsed in Mealie (quantity, unit, food) give better ingredient lists and shopping lists. Foods and units show their plural name from Mealie (plural name in the food or unit settings) when more than one is needed, e.g. «2 cebollas», «10 lonchas de jamón serrano». After a container or bunch unit (bandeja, paquete, puñado, taza… or punnet, packet, handful, cup…) the food is named in plural when it has one: «1 bandeja de champiñones». Spoon units (cucharada, cucharadita, pizca, tablespoon, teaspoon, pinch) are rounded to quarters. A food or unit without a plural name stays singular. The words around the quantity («de», «al gusto» / “to taste”) and the decimal separator follow the app language.

## Data, backups and moving hosts

All state lives in `data/` (git-ignored):

- `data/mealie/`: Mealie's database, images and its own backups.
- `data/planner/`: `planner.db` (settings, weeks, freezer).

**Always stop the stack before copying `data/`.** Both databases are SQLite, and copying them while in use can corrupt them.

```sh
docker compose down
tar czf meal-planner-data-$(date +%F).tgz data .env
docker compose up -d
```

Keep that archive on another machine.

To move to another host (e.g. a home server):

1. Run `docker compose down` on the old host.
2. Copy the whole project folder, including `data/` and `.env`.
3. On the new host, update `MEALIE_PUBLIC_URL` and `PLANNER_PUBLIC_URL` in `.env` to the new addresses.
4. Run `docker compose up -d`.

Mealie also offers Admin → Backups (`/admin/backups`) for a portable backup of its own data. The planner's settings alone can be exported and imported as JSON from **Settings**.

Database schema changes apply automatically when an updated planner first opens the database.

## Privacy

- Everything runs at home: Mealie and the planner, with their data in `data/`.
- No accounts, no analytics, no telemetry and no calls to third-party services. The planner only talks to the household's Mealie.
- The Mealie token and the optional password stay in `.env` on the server. The browser keeps at most two cookies: the theme, once one is chosen, and the session, when a password is set.

## Accessibility

The planner targets WCAG 2.2 AA:

- every form works without JavaScript;
- keyboard use throughout, with visible focus and a skip link;
- results and progress are announced to screen readers;
- light and dark themes, following the system or chosen in **Settings**;
- no motion when the system asks for reduced motion.

The browser tests run [axe](https://github.com/dequelabs/axe-core) on every screen at desktop and phone width, and on the main screens in dark mode.

## Known limitations

- **One household per installation**, with one optional shared password and no user accounts.
- **Mealie is required.** The planner is tested with Mealie v3.32. Favourites rely on a Mealie query filter that is not part of its public API (see [What a recipe needs](#what-a-recipe-needs)).
- **The planner owns the week.** Confirming a week again replaces the meal-plan entries and shopping lists it created in Mealie, so edits made to them in Mealie are lost.
- **A fixed set of concepts:** one main-dish category, six protein types and two requirements. Only main dishes are planned (no breakfasts, starters or desserts).
- **English and Spanish only.** [Adding a language](docs/adding-a-language.md) lists the steps.
- **No offline mode:** the phone needs to reach the home server. To use it away from home, put it behind HTTPS, through a reverse proxy or a VPN.

## Screenshots

<details>
<summary>Show the screenshots</summary>

Each screenshot is split diagonally: light theme on the left, dark on the right. The household below cooks in batches, which adds **Sessions** and **Freezer**.

### Week

The week generated from the household's quotas, with each dish ready to swap or pin, the plan counted against the quotas and the dishes cooked in each session. **Confirm week** writes it to Mealie. The screenshot is the one at the top of this README.

### Sessions

What to cook in each session, with portions for the family, the days each dish is eaten, what to freeze, notes for the baby and an ingredient checklist.

<img src="docs/images/screen-sessions.png" alt="The Sessions screen: the dishes for Sunday's session with portions, days, freeze labels and a baby note, next to the ingredient checklist" width="1280">

### Freezer

What is frozen, how many portions are left, when it expires and which week has reserved it.

<img src="docs/images/screen-freezer.png" alt="The Freezer screen: frozen dishes with their portions, freezing and expiry dates, and the meals that have reserved them" width="1280">

### Settings

The family, the weekly plan and quotas, cooking days, variety, recipe requirements and the Mealie tags, each in its own section.

<img src="docs/images/screen-settings.png" alt="The Settings screen: language and the collapsed sections Family, Weekly plan, Cooking days, Variety, Recipes and Mealie tags" width="1280">

### Help

An in-app guide to the weekly routine.

<img src="docs/images/screen-help.png" alt="The Help screen: the guide's sections, from getting around to the freezer" width="1280">

</details>

## Project layout

```text
src/lib/core/       planning logic: generation, keeping rules, sessions, dates
src/lib/server/     database, Mealie client, planner service
src/lib/i18n/       English and Spanish dictionaries (typed)
src/lib/ui/         shared components and label builders
src/routes/         pages: week, sessions, freezer, settings, help, login
static/             logo, icons and the web app manifest
tests/e2e/          Playwright tests against a mock Mealie
scripts/            recipe export and the mock Mealie
tools/recipes/      optional loader for normalised recipe batches
docs/               guides and screenshots
compose.yaml        Mealie and the planner
Dockerfile          the planner image
data/               runtime data (git-ignored)
```

## Development

```sh
npm install
npx tsx scripts/mock-mealie.ts &   # a mock Mealie with sample recipes
MEALIE_URL=http://localhost:9926 MEALIE_TOKEN=test-token npm run dev
```

[CONTRIBUTING.md](CONTRIBUTING.md) covers the setup with a real Mealie, the checks every change passes and the code conventions.

## Recipe tools

**Export.** `npm run recipes:export` writes every Mealie recipe to a read-only Markdown mirror in `recipes/` (git-ignored), handy for searching the library with an AI assistant. It reads `.env`. Use `npm run recipes:export -- --out <dir>` for another folder. Each written file carries `source_app: "mealie-export"` in its front matter; when a recipe is gone from Mealie, the export deletes only files with that marker, and their photos. The front matter also carries `source_note`, the recipe's «Origen» note (variant or adaptation remarks), or `null`. A recipe with a photo gets it next to its file, named like it with `.webp` (`lentejas.md` → `lentejas.webp`), listed in the front matter as `image` (with `image_version`, Mealie's photo version) and shown under the front matter. A photo is downloaded again only when it changed in Mealie or is missing.

**Loader.** `tools/recipes/` loads normalised recipe batches into Mealie with the tags and extras the planner expects. See [tools/recipes/README.md](tools/recipes/README.md).

## AI assistance

This project was developed with the help of AI coding assistants, used to generate and refactor code. All code has been manually reviewed and tested; the design, decisions and responsibility remain with the author.

## Contributing

Contributions are welcome, especially new languages. [CONTRIBUTING.md](CONTRIBUTING.md) covers the setup, the checks every change passes and the conventions, and [Adding a language](docs/adding-a-language.md) lists the steps for a new language.

## License

[MIT](LICENSE).
