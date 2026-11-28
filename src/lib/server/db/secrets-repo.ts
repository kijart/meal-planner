import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const SESSION = 'session';
// Read on every request; one process owns the database, so only a rotation changes it.
const cache = new WeakMap<DatabaseSync, Buffer>();

export function sessionSecret(db: DatabaseSync): Buffer {
	const cached = cache.get(db);
	if (cached) return cached;
	// OR IGNORE: two first requests at once must end up with the same secret.
	db.prepare('INSERT OR IGNORE INTO secrets (name, value) VALUES (?, ?)').run(
		SESSION,
		randomBytes(32)
	);
	const row = db.prepare('SELECT value FROM secrets WHERE name = ?').get(SESSION) as {
		value: Uint8Array;
	};
	const secret = Buffer.from(row.value);
	cache.set(db, secret);
	return secret;
}

export function rotateSessionSecret(db: DatabaseSync): Buffer {
	const secret = randomBytes(32);
	db.prepare('INSERT OR REPLACE INTO secrets (name, value) VALUES (?, ?)').run(SESSION, secret);
	cache.set(db, secret);
	return secret;
}
