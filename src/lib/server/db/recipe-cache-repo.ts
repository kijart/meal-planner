import type { DatabaseSync } from 'node:sqlite';
import type { CachedRecipe, RecipeStore } from '../mealie/client';

/** Full Mealie recipes kept between restarts, so only new or edited ones are fetched again. */
export function recipeCacheStore(db: DatabaseSync): RecipeStore {
	return {
		load() {
			const rows = db.prepare('SELECT id, updated_at, json FROM recipe_cache').all() as {
				id: string;
				updated_at: string;
				json: string;
			}[];
			return new Map(
				rows.map((r) => [r.id, { updatedAt: r.updated_at, recipe: JSON.parse(r.json) }])
			);
		},
		update(saved: CachedRecipe[], keepIds: string[]) {
			const upsert = db.prepare(
				`INSERT INTO recipe_cache (id, updated_at, json) VALUES (?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at, json = excluded.json`
			);
			const keep = new Set(keepIds);
			const stale = (db.prepare('SELECT id FROM recipe_cache').all() as { id: string }[])
				.map((r) => r.id)
				.filter((id) => !keep.has(id));
			const remove = db.prepare('DELETE FROM recipe_cache WHERE id = ?');
			db.exec('BEGIN');
			try {
				for (const r of saved) upsert.run(r.recipe.id, r.updatedAt, JSON.stringify(r.recipe));
				for (const id of stale) remove.run(id);
				db.exec('COMMIT');
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		}
	};
}
