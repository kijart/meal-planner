# Adding a language

The planner speaks English and Spanish. Each language is a typed dictionary plus a version of the Help page; the household picks one under **Settings → Household settings → Language**. The steps below use French (`fr`) as the example. Paths are relative to `planner/`.

## 1. Register the code

In `src/lib/core/types.ts`, add the code to `LANGUAGES`:

```ts
export const LANGUAGES = ["en", "es", "fr"] as const;
```

`Language` follows from this list, so `npm run check` now points at every place that needs the new language. The steps below cover them all.

In the same file, add the default member names to `MEMBER_NAMES`. They are used for a new installation and after clearing the configuration.

## 2. Write the dictionary

Copy `src/lib/i18n/en.ts` to `src/lib/i18n/fr.ts`. Rename the export to `fr` and translate every message. Keep the `Messages` type: it comes from `es.ts`, the reference dictionary, so a missing or extra key fails the type check.

- Messages that take values are functions: translate the sentence and keep the arguments. Helpers such as `day`, `plural` and `list` at the top of the file follow the grammar of the language, so adjust them as needed.
- `days` starts on Sunday, and `months` starts on January.
- Every dictionary names every language in `settings.languageNames`, in its own language. Add `fr: 'Français'` to `es.ts` and `en.ts`. In `fr.ts`, fill in all three names.

## 3. Hook it up

In `src/lib/i18n/index.ts`, add the dictionary to `DICTIONARIES`. Then add its `Intl` locale to `LOCALES`, for example `fr: 'fr-FR'`. The locale sets the format of dates and numbers.

## 4. Translate the Help page

Copy `src/lib/help/HelpEn.svelte` to `HelpFr.svelte` and translate it. Then show it in `src/routes/help/+page.svelte` for the new language.

## 5. Optional: Mealie names and units

The planner works with any tag names, because the household chooses them in **Settings → Mealie tags**. Two lists only help with recipes written in the new language:

- `PROPOSALS` in `src/lib/core/tag-map.ts`: the tag and category slugs the planner proposes when nothing is chosen yet, such as `plat-principal` or `legumineuses`.
- `SPOON_UNITS` and `GROUP_UNITS` in `src/lib/core/units.ts`: unit names as recipes spell them in Mealie. They round spoons to quarters and name the food in plural after a container («1 barquette de champignons»).

Plural names of foods and units come from Mealie itself and need no change.

## 6. Tests

- `src/lib/i18n/i18n.test.ts`: add the dictionary to the list in the first test. It checks that every message is filled in and that all dictionaries share the same keys. Also add the new locale to the locale test.
- `tests/e2e/i18n.spec.ts`: add a case that switches to the new language and checks a page, for example the `lang` attribute and a heading.
- Run every check:

```sh
npm run check && npm run lint && npm test && npm run test:e2e
```
