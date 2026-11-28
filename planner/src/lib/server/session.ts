import type { DatabaseSync } from 'node:sqlite';
import { resignedCookie, sessionKey, verifySession } from './auth';
import { getDb } from './context';
import { rotateSessionSecret, sessionSecret } from './db/secrets-repo';

export function currentSessionKey(password: string): Buffer {
	return sessionKey(sessionSecret(getDb()), password);
}

// Checked before rotating: a repeated submit carries the cookie of before and must not rotate again,
// or this device would be signed out too.
export function signOutOthers(
	db: DatabaseSync,
	password: string,
	token: string | undefined,
	now: number
): { value: string; maxAge?: number } | null {
	const oldKey = sessionKey(sessionSecret(db), password);
	if (!verifySession(oldKey, token, now)) return null;
	const newKey = sessionKey(rotateSessionSecret(db), password);
	return resignedCookie(token, oldKey, newKey, now);
}
