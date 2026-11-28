import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const SESSION = 'session';

export function sessionSecret(db: DatabaseSync): Buffer {
	// OR IGNORE: two first requests at once must end up with the same secret.
	db.prepare('INSERT OR IGNORE INTO secrets (name, value) VALUES (?, ?)').run(
		SESSION,
		randomBytes(32)
	);
	const row = db.prepare('SELECT value FROM secrets WHERE name = ?').get(SESSION) as {
		value: Uint8Array;
	};
	return Buffer.from(row.value);
}

export function rotateSessionSecret(db: DatabaseSync): Buffer {
	const secret = randomBytes(32);
	db.prepare('INSERT OR REPLACE INTO secrets (name, value) VALUES (?, ?)').run(SESSION, secret);
	return secret;
}
