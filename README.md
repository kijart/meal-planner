<p align="center"><img src="planner/static/logo.svg" alt="" width="64" height="64"></p>

# Meal Planner

A small family meal planner that sits next to a self-hosted [Mealie](https://mealie.io).
Mealie keeps the recipes. The planner (a SvelteKit app, UI in Spanish) builds the week:

- the meals each household chooses (lunch and dinner, any day of the week);
- protein quotas and variety across weeks;
- a main cooking session that starts the week, and an optional second one, with the fridge and freezer in mind;
- portions scaled to the family.

All of this is set in **Ajustes**: "Reparto semanal" (which meals are planned and how many of each type) and "Días de cocina" (the main session day, where the planner's week starts, and the second session day or none). A week keeps the settings it was generated with until it is generated again. Weeks stored before a change of the main session day stay viewable as read-only history.

When you confirm a week, the planner writes the meal plan and the shopping lists to Mealie.

Both run with Docker Compose: `mealie` on port 9925 and `planner` on port 3000.

## First run

1. Copy the environment file:

   ```sh
   cp .env.example .env
   ```

2. Start Mealie on its own:

   ```sh
   docker compose up -d mealie
   ```

3. Open <http://localhost:9925> and log in with Mealie's default admin, `changeme@example.com` / `MyPassword`. **Change the password immediately.**
4. Create an API token at <http://localhost:9925/user/profile/api-tokens> and put it in `.env` as `MEALIE_TOKEN`.
5. Start everything:

   ```sh
   docker compose up -d
   ```

   Then open <http://localhost:3000>.

`docker compose ps` should show both services as `healthy`. If you open the planner at another address (another host name or port), set `PLANNER_PUBLIC_URL` in `.env` to that address. Otherwise form submissions are rejected. An IP address and a host name are different origins (`http://192.168.1.10:3000` is not `http://casa.local:3000`), so use the one you open on the phone. The **Ajustes** page shows whether the planner can reach Mealie.

## Password

The planner can ask for one shared password. Set `PLANNER_PASSWORD` in `.env` and restart the planner (`docker compose up -d planner`); leave it empty to turn the protection off.

- Every page asks for the password first. "Recordarme en este dispositivo" keeps the device signed in for 180 days; without it, the session ends when the browser closes (12 hours at most).
- "Cerrar sesión" is at the end of **Ajustes**.
- Changing the password signs every device out.
- After 5 wrong attempts from the same address, logging in is blocked for 10 minutes.
- `/health` stays public for the container health check and returns no data.

The password only protects the planner. Mealie has its own login.

## Recipe conventions in Mealie

The planner only uses recipes that:

- are in the category `plato-principal`;
- have at least one protein tag: `legumbre`, `pescado`, `pescado-azul`, `huevo`, `carne` or `carne-blanca`;
- have every tag the household requires under **Ajustes → Recetas**: `apto-bebe` for "Aptas para bebé" (checked by default) and `bajo-en-sal` for "Bajas en sal".

The `toddler_notes` extra is shown only while "Aptas para bebé" is checked.

Each recipe also needs a number of servings and these **extras** (recipe settings → extras, key/value):

| Key              | Value                                   | Required |
| ---------------- | --------------------------------------- | -------- |
| `fridge_days`    | days it keeps in the fridge, e.g. `3`   | yes      |
| `freezable`      | `true` or `false`                       | yes      |
| `freezer_months` | months it keeps frozen, e.g. `3`        | no       |
| `toddler_notes`  | free text shown for the youngest eaters | no       |

The planner lists recipes that are tagged for it but miss one of these values, so you can fix them. Ingredients parsed in Mealie (quantity, unit, food) give better shopping lists.

## Edit the week in the planner, not in Mealie

The planner owns the week. Re-confirming a week replaces the meal-plan entries and shopping lists it created in Mealie, so changes made to them directly in Mealie are lost. Make changes in the planner and confirm again.

## Data, backups and moving hosts

All state lives in the project folder, in `data/` (git-ignored):

- `data/mealie/`: Mealie's database, images and its own backups.
- `data/planner/`: `planner.db` (settings, weeks, freezer).

**Always stop the stack before copying `data/`.** Both databases are SQLite, and copying them while they are in use can corrupt them.

```sh
docker compose down
tar czf meal-planner-data-$(date +%F).tgz data .env
docker compose up -d
```

Keep that archive off this host.

**To move to another host** (e.g. a homelab):

1. Run `docker compose down` on the old host.
2. Copy the whole project folder, including `data/` and `.env`.
3. On the new host, update `MEALIE_PUBLIC_URL` and `PLANNER_PUBLIC_URL` in `.env` to the new addresses.
4. Run `docker compose up -d --build`.

Mealie also offers Admin → Backups (`/admin/backups`) for a portable backup of its own data.

Settings alone (family, quotas, planned meals, cooking days) can also be exported and imported as JSON from **Ajustes**. Files exported by older versions still import.

## Development

The app lives in `planner/` and needs Node 24.

```sh
docker compose up -d mealie
cd planner
npm install
set -a; . ../.env; set +a   # MEALIE_URL, MEALIE_TOKEN, ... from the root .env
npm run dev
```

The dev database goes to `planner/data/planner.db` (`DATA_DIR`, git-ignored). Checks: `npm run check`, `npm run lint`, `npm test` and `npm run test:e2e`. The e2e tests run against a mock Mealie, not the real one.

## Recipe export

```sh
cd planner
npm run recipes:export
```

This writes every Mealie recipe to a read-only Markdown mirror in `recipes/` (git-ignored), so an AI assistant can search the library. It reads `../.env`. Use `npm run recipes:export -- --out <dir>` to write somewhere else. Each file it writes carries `source_app: "mealie-export"` in its front matter; when a recipe is gone from Mealie, the export deletes only `.md` files with that marker and leaves your other files alone.
