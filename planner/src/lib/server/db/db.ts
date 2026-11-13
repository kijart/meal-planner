import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations } from './migrations';

/** Runs `fn` inside a transaction, rolling back on error. */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
	db.exec('BEGIN');
	try {
		const result = fn();
		db.exec('COMMIT');
		return result;
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

function migrate(db: DatabaseSync): void {
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let v = user_version; v < migrations.length; v++) {
		transaction(db, () => {
			db.exec(migrations[v]);
			db.exec(`PRAGMA user_version = ${v + 1}`);
		});
	}
}

/** Opens (creating if needed) the planner database and brings its schema up to date. */
export function openDb(path: string): DatabaseSync {
	const inMemory = path === ':memory:';
	if (!inMemory) mkdirSync(dirname(path), { recursive: true });
	const db = new DatabaseSync(path);
	db.exec('PRAGMA foreign_keys = ON');
	if (!inMemory) db.exec('PRAGMA journal_mode = WAL');
	migrate(db);
	return db;
}
