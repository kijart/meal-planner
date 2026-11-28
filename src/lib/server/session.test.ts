import { describe, expect, it } from 'vitest';
import { REMEMBER_MS, sessionKey, signSession, verifySession } from './auth';
import { openDb } from './db/db';
import { sessionSecret } from './db/secrets-repo';
import { signOutOthers } from './session';

const PASSWORD = 'correct horse';
const NOW = 1_800_000_000_000;

describe('signOutOthers', () => {
	it('rotates the secret and re-signs this device', () => {
		const db = openDb(':memory:');
		const token = signSession(sessionKey(sessionSecret(db), PASSWORD), NOW + REMEMBER_MS);
		const cookie = signOutOthers(db, PASSWORD, token, NOW);
		expect(verifySession(sessionKey(sessionSecret(db), PASSWORD), cookie!.value, NOW)).toBe(true);
		expect(verifySession(sessionKey(sessionSecret(db), PASSWORD), token, NOW)).toBe(false);
	});

	it('a second request with the cookie of before does not rotate again', () => {
		const db = openDb(':memory:');
		const token = signSession(sessionKey(sessionSecret(db), PASSWORD), NOW + REMEMBER_MS);
		const first = signOutOthers(db, PASSWORD, token, NOW);
		expect(signOutOthers(db, PASSWORD, token, NOW)).toBeNull();
		expect(verifySession(sessionKey(sessionSecret(db), PASSWORD), first!.value, NOW)).toBe(true);
	});
});
