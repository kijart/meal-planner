# Recipe loader

Loads normalised recipes into Mealie, following the conventions the planner expects: protein tags, the `plato-principal` category, the extras `fridge_days`, `freezable`, `freezer_months` and `toddler_notes`, parsed ingredients and an image.

- `fetch-page.mjs`: renders JavaScript-heavy pages (mycook.es) with the headless Chromium installed for the planner e2e tests (`cd planner && npx playwright install chromium`).
- `RULES.md`: the normalisation rules (format, tags, canonical food names, units, children's safety, sources, images, Crock-Pot and MyCook recipes). Batches are prepared from external sources following these rules.
- `load.py`: pushes a batch file into Mealie. Recipes are matched by slug, so loading the same batch again updates them instead of duplicating them. Missing tags, categories, foods and units are created, with the plural names the batch gives (`foodPlural`, `unitPlural`); existing foods and units without a plural get it filled in. The image is downloaded only when the recipe has none, or always with `FORCE_IMAGES=1`.
- `data/` (git-ignored): batch files (`batch-*.json`) and `CONTEXT.md`, the list of existing dishes and canonical food names used to avoid duplicates. The batches hold recipe content taken from third-party sources, so they stay out of the repository.

## Usage

From the repository root, with Mealie running and `MEALIE_URL`/`MEALIE_TOKEN` set in `.env`:

```sh
set -a; . ./.env; set +a
python3 -I tools/recipes/load.py tools/recipes/data/batch-01.json
```

Requires Python 3 (standard library only).
