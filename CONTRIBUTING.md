# Contributing

Meal Planner is a small companion app for a self-hosted [Mealie](https://mealie.io). This guide covers how to set up a development copy, which checks a change has to pass, and the conventions the code follows.

## Setup

Requirements: Node.js 24 or later, and Docker for a local Mealie (optional).

```sh
cd planner
npm install
npx playwright install chromium   # browser for the e2e tests
```

### With the mock Mealie

The quickest way to see the app with data. The mock serves a fixed set of recipes, tags and categories on port 9926:

```sh
npx tsx scripts/mock-mealie.ts &
MEALIE_URL=http://localhost:9926 MEALIE_TOKEN=test-token npm run dev
```

`POST /__mode` switches the mock to error cases (`unauthorized`, `reject`, `no-favorites`), and `POST /__reset` brings it back. The header of `scripts/mock-mealie.ts` lists every mode.

### With a real Mealie

```sh
cp .env.example .env              # at the repository root; fill in the token
docker compose up -d mealie
cd planner
set -a; . ../.env; set +a
npm run dev
```

The development database goes to `planner/data/planner.db` (`DATA_DIR`, git-ignored). Never commit `.env` or a Mealie token.

## Checks

Every change passes all four, from `planner/`:

```sh
npm run check      # types (svelte-check)
npm run lint       # Prettier and ESLint; npm run format fixes formatting
npm test           # unit tests (Vitest)
npm run test:e2e   # browser tests (Playwright)
```

The e2e tests build the app and run it against the mock Mealie, each on a fresh temporary database. Nothing touches a real Mealie or the development database.

## Conventions

**Code**

- TypeScript, SvelteKit with Svelte 5 runes, SQLite through `node:sqlite`, zod for validation. A new dependency needs a good reason.
- Test first: a unit test for logic in `src/lib`, a Playwright test for anything on screen. A bug fix starts with a test that reproduces it.
- Keep it simple. Comments only for a non-obvious reason, never to restate the code.
- Code, comments, documentation, URLs and paths are in English.

**Screens**

- Every form works without JavaScript; JavaScript only makes it smoother.
- Accessibility target: WCAG 2.2 AA. The e2e tests run axe on every screen. Also check keyboard use, focus and what a screen reader announces.
- Every UI text lives in the dictionaries: `src/lib/i18n/es.ts` (the reference) and `en.ts`. Never hard-code text in a component. `npm run check` fails if a text is missing in one language. To add a language, see [Adding a language](docs/adding-a-language.md).

**Database**

- Schema and data changes are new entries at the end of `src/lib/server/db/migrations.ts`. Never edit, reorder or remove an existing entry: each one runs once on every installation, by position.

**Documentation**

- The [README](README.md) describes every feature a household can use. Update it with the change.
- Plain, impersonal tone: no "you" or "your".

**Git**

- One branch per change.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org), on one line: `feat(settings): …`, `fix(week): …`, `docs: …`.
