# Contributing

Meal Planner is a small companion app for a self-hosted [Mealie](https://mealie.io). This guide covers how to set up a development copy, which checks a change has to pass, and the conventions the code follows.

## Setup

Requirements: Node.js 24 or later, and Docker for a local Mealie (optional).

```sh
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
cp .env.example .env              # fill in the token
docker compose up -d mealie
set -a; . ./.env; set +a
npm run dev
```

The development database goes to `data/dev/planner.db` (`DATA_DIR`, git-ignored), apart from the home installation's `data/planner/`. Never commit `.env` or a Mealie token.

## Checks

Every change passes all five, and so does CI on every push and pull request:

```sh
npm run check      # types (svelte-check)
npm run lint       # Prettier, ESLint and DCLint; npm run format fixes formatting
npm run coverage   # unit tests (Vitest) with coverage thresholds; npm test runs them without
npm run test:e2e   # browser tests (Playwright)
npm run test:site  # website tests (Playwright)
```

DCLint checks `compose.yaml`, including the order of the keys in each service; `npx dclint compose.yaml --fix` sorts them (run `npm run format` after it). `.dclintrc` turns off `no-unbound-port-interfaces`, which does not read the `BIND_ADDRESS` variable.

The e2e tests build the app and run it against the mock Mealie, each on a fresh temporary database. Nothing touches a real Mealie or the development database.

Coverage counts the logic in `src/lib` and `scripts`; screens and routes are covered by the e2e tests. The report opens at `coverage/index.html`. A change that drops coverage below the thresholds in `vite.config.ts` fails the check: add the missing tests rather than lowering them.

## Screenshots and website

`npm run screenshots` builds the app, plans a batch-cooking week against the mock Mealie (`MOCK_LANG=en` or `es` picks the recipe fixtures) and rewrites every image in `docs/images/` (English) and `docs/images/es/` (Spanish): the desktop screens split light and dark, the phone in light and dark, and the social preview `og.png`. PNG is for the README and social previews, WebP for the website. Each run plans a new week, so the dishes change.

The website is plain HTML and CSS in `site/` (English) and `site/es/` (Spanish), with no build tool. `npm run site:preview` assembles it with its images in `_site/` and serves it on <http://localhost:4180/>. The Pages workflow (`.github/workflows/pages.yml`) publishes it to <https://kijart.github.io/meal-planner/> on every push to `master` that changes it, and can also be run by hand.

The Lighthouse workflow (`.github/workflows/lighthouse.yml`) runs on every change to the website's files and fails when a category (Performance, Accessibility, Best Practices, SEO) scores below 95 on either page, on mobile (`lighthouserc.json`) or desktop (`lighthouserc.desktop.json`). The reports are kept as a workflow artifact for 7 days. To run it locally, with Chrome installed:

```sh
npm run site:build
npx @lhci/cli@0.16.1 autorun                                    # mobile
npx @lhci/cli@0.16.1 autorun --config=lighthouserc.desktop.json # desktop
```

Reports land in `.lighthouseci/`.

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

- The [README](README.md) describes every feature a household can use. Update it with the change, and its Spanish version, [README.es.md](README.es.md), with it.
- Plain, impersonal tone: no "you" or "your".

**Git**

- One branch per change.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org), on one line: `feat(settings): …`, `fix(week): …`, `docs: …`.

## Releases and dependencies

- [release-please](https://github.com/googleapis/release-please) keeps a release pull request open with the next version and its changelog, worked out from the commit types: `feat` raises the minor version, `fix` and `perf` the patch, and a `!` the major. Merging it tags the version and publishes a GitHub release. It runs as a GitHub App, set in the repository variable `RELEASE_APP_CLIENT_ID` and the secret `RELEASE_APP_PRIVATE_KEY`, with write access to contents and pull requests: tags pushed with the default token would not trigger the image workflow.
- Every push to `master` that changes the image publishes it as `latest`; every version tag publishes `x.y.z`, `x.y` and `x`. The image is built for amd64 and arm64, smoke-tested, scanned with Trivy (a fixed critical or high vulnerability stops the publish) and pushed to ghcr.io and Docker Hub with an SBOM and provenance. Docker Hub needs the repository variable `DOCKERHUB_USERNAME` and the secret `DOCKERHUB_TOKEN`.
- Dependabot opens weekly pull requests for the npm packages (minor and patch grouped; majors one by one), the GitHub Actions, the two Dockerfile images (together, so both keep the same Node) and Mealie in `compose.yaml`. A Mealie update needs testing against the planner before merging.
