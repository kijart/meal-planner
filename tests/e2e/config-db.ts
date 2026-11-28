import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { defaultConfig, type HouseholdConfig } from '../../src/lib/core/types';
import { openDb } from '../../src/lib/server/db/db';
import { saveConfig } from '../../src/lib/server/db/config-repo';

// The suite asserts Spanish text, so its household is Spanish unless a test says otherwise.
export const SPANISH: HouseholdConfig = { ...defaultConfig('es'), cookingMode: 'batch' };

/** Replaces the stored config; the default is the Spanish household. */
export function storeConfig(db: DatabaseSync, config: HouseholdConfig = SPANISH): void {
	db.prepare('DELETE FROM config').run();
	db.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(JSON.stringify(config));
}

/** Creates a migrated database in `dir` holding the Spanish household. */
export function seedDataDir(dir: string): void {
	const db = openDb(join(dir, 'planner.db'));
	saveConfig(db, SPANISH);
	db.close();
}
