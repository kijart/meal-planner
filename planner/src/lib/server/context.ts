import type { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { todayIn } from '../core/dates';
import { getEnv } from './app-env';
import { openDb } from './db/db';
import { createMealieClient, type MealieClient } from './mealie/client';
import type { PlannerDeps } from './planner-service';

let db: DatabaseSync | undefined;
let mealie: MealieClient | undefined;

/** The planner database, opened once per process. */
export function getDb(): DatabaseSync {
	db ??= openDb(join(getEnv().DATA_DIR, 'planner.db'));
	return db;
}

/** One Mealie client per process, so its recipe cache is shared. */
export function getMealie(): MealieClient {
	const env = getEnv();
	mealie ??= createMealieClient({
		baseUrl: env.MEALIE_URL,
		token: env.MEALIE_TOKEN,
		cacheTtlMs: env.MEALIE_CACHE_TTL_MS
	});
	return mealie;
}

/** Today's date (YYYY-MM-DD) in the configured time zone. */
export function today(): string {
	return todayIn(getEnv().TZ);
}

export function plannerDeps(): PlannerDeps {
	return { db: getDb(), client: getMealie(), today: today() };
}
