import { describe, expect, it } from 'vitest';
import {
	createLoginLimiter,
	passwordMatches,
	REMEMBER_MS,
	resignedCookie,
	safeNext,
	SESSION_MS,
	sessionKey,
	signSession,
	verifySession
} from './auth';
import { baseCookieOptions } from './cookies';

const SECRET = Buffer.alloc(32, 1);
const key = sessionKey(SECRET, 'correct horse');
const NOW = 1_800_000_000_000;

describe('session tokens', () => {
	it('verifies a token before it expires', () => {
		expect(verifySession(key, signSession(key, NOW + 1000), NOW)).toBe(true);
	});

	it('rejects an expired token', () => {
		expect(verifySession(key, signSession(key, NOW - 1), NOW)).toBe(false);
	});

	it('rejects a tampered signature or expiry', () => {
		const token = signSession(key, NOW + 1000);
		const [expiry, signature] = token.split('.');
		const flipped = signature.slice(0, -1) + (signature.endsWith('A') ? 'B' : 'A');
		expect(verifySession(key, `${expiry}.${flipped}`, NOW)).toBe(false);
		expect(verifySession(key, `${Number(expiry) + 1}.${signature}`, NOW)).toBe(false);
	});

	it('rejects a token signed with another password', () => {
		expect(verifySession(key, signSession(sessionKey(SECRET, 'other'), NOW + 1000), NOW)).toBe(
			false
		);
	});

	it('rejects a token signed with another secret', () => {
		const other = sessionKey(Buffer.alloc(32, 2), 'correct horse');
		expect(verifySession(key, signSession(other, NOW + 1000), NOW)).toBe(false);
	});

	it('re-signs a token with a new key, keeping its expiry', () => {
		const next = sessionKey(Buffer.alloc(32, 2), 'correct horse');
		const remembered = resignedCookie(signSession(key, NOW + REMEMBER_MS), key, next, NOW);
		expect(remembered).toEqual({
			value: signSession(next, NOW + REMEMBER_MS),
			maxAge: REMEMBER_MS / 1000
		});
		const browserSession = resignedCookie(signSession(key, NOW + SESSION_MS), key, next, NOW);
		expect(browserSession).toEqual({ value: signSession(next, NOW + SESSION_MS) });
		expect(resignedCookie('1.x', key, next, NOW)).toBeNull();
		expect(resignedCookie(undefined, key, next, NOW)).toBeNull();
	});

	it('rejects missing and malformed tokens', () => {
		for (const token of [undefined, '', 'abc', '1.2.3', '.', 'x.y']) {
			expect(verifySession(key, token, NOW), String(token)).toBe(false);
		}
	});
});

describe('passwordMatches', () => {
	it('matches only the exact password', () => {
		expect(passwordMatches('a', 'a')).toBe(true);
		expect(passwordMatches('a', 'b')).toBe(false);
		expect(passwordMatches('a', 'aa')).toBe(false);
		expect(passwordMatches('', 'a')).toBe(false);
	});
});

describe('safeNext', () => {
	it('keeps a path inside the app', () => {
		expect(safeNext('/sessions?week=2026-11-15')).toBe('/sessions?week=2026-11-15');
	});

	it('falls back to the week for anything else', () => {
		for (const next of [
			null,
			'',
			'//evil.example',
			'/\\evil.example',
			'https://evil.example',
			'week',
			'/login',
			'/login?next=/x'
		]) {
			expect(safeNext(next), String(next)).toBe('/week');
		}
	});
});

describe('createLoginLimiter', () => {
	const MIN = 60_000;

	it('blocks after five failures and for ten minutes', () => {
		const limiter = createLoginLimiter();
		for (let i = 0; i < 4; i++) limiter.fail('ip', NOW);
		expect(limiter.blocked('ip', NOW)).toBe(false);
		limiter.fail('ip', NOW);
		expect(limiter.blocked('ip', NOW)).toBe(true);
		expect(limiter.blocked('ip', NOW + 10 * MIN - 1)).toBe(true);
		expect(limiter.blocked('ip', NOW + 10 * MIN)).toBe(false);
		expect(limiter.blocked('other', NOW)).toBe(false);
	});

	it('forgets failures older than ten minutes', () => {
		const limiter = createLoginLimiter();
		for (let i = 0; i < 4; i++) limiter.fail('ip', NOW);
		limiter.fail('ip', NOW + 10 * MIN);
		expect(limiter.blocked('ip', NOW + 10 * MIN)).toBe(false);
	});

	it('clears the count on success', () => {
		const limiter = createLoginLimiter();
		for (let i = 0; i < 4; i++) limiter.fail('ip', NOW);
		limiter.succeed('ip');
		limiter.fail('ip', NOW);
		expect(limiter.blocked('ip', NOW)).toBe(false);
	});
});

describe('baseCookieOptions', () => {
	it('is secure only over https', () => {
		expect(baseCookieOptions(new URL('http://192.168.1.10:3000/')).secure).toBe(false);
		expect(baseCookieOptions(new URL('https://planner.example/'))).toEqual({
			path: '/',
			sameSite: 'lax',
			httpOnly: true,
			secure: true
		});
	});
});
