import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'planner_session';
export const REMEMBER_MS = 180 * 24 * 3600 * 1000;
export const SESSION_MS = 12 * 3600 * 1000;

// The secret keeps a copied cookie from testing passwords offline; the password is part of the
// key so changing it signs every device out.
export function sessionKey(secret: Buffer, password: string): Buffer {
	return createHmac('sha256', secret).update(password).digest();
}

const signature = (key: Buffer, expiresAt: string) =>
	createHmac('sha256', key).update(expiresAt).digest('base64url');

export function signSession(key: Buffer, expiresAt: number): string {
	return `${expiresAt}.${signature(key, String(expiresAt))}`;
}

export function verifySession(key: Buffer, token: string | undefined, now: number): boolean {
	const [expiresAt, given, ...rest] = (token ?? '').split('.');
	if (rest.length > 0 || !/^\d+$/.test(expiresAt) || !given) return false;
	const expected = Buffer.from(signature(key, expiresAt));
	const actual = Buffer.from(given);
	return (
		actual.length === expected.length &&
		timingSafeEqual(actual, expected) &&
		Number(expiresAt) > now
	);
}

// A cookie that came without "Remember me" lasts SESSION_MS at most and stays a browser-session cookie.
// A remembered one with less than that left becomes one too: it expires within hours anyway.
export function resignedCookie(
	token: string | undefined,
	oldKey: Buffer,
	newKey: Buffer,
	now: number
): { value: string; maxAge?: number } | null {
	if (!verifySession(oldKey, token, now)) return null;
	const expiresAt = Number(token!.split('.')[0]);
	const value = signSession(newKey, expiresAt);
	return expiresAt - now > SESSION_MS
		? { value, maxAge: Math.floor((expiresAt - now) / 1000) }
		: { value };
}

const digest = (text: string) => createHash('sha256').update(text).digest();

export function passwordMatches(given: string, expected: string): boolean {
	return timingSafeEqual(digest(given), digest(expected));
}

export function safeNext(next: string | null): string {
	if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
		return '/week';
	}
	const path = next.split(/[?#]/)[0];
	return path === '/login' || path.startsWith('/login/') ? '/week' : next;
}

export function createLoginLimiter({
	max = 5,
	windowMs = 10 * 60_000,
	blockMs = 10 * 60_000
} = {}) {
	const entries = new Map<string, { failures: number[]; blockedUntil: number }>();

	const recent = (failures: number[], now: number) => failures.filter((t) => now - t < windowMs);

	return {
		blocked(id: string, now: number): boolean {
			return (entries.get(id)?.blockedUntil ?? 0) > now;
		},
		fail(id: string, now: number): void {
			for (const [key, e] of entries) {
				if (e.blockedUntil <= now && recent(e.failures, now).length === 0) entries.delete(key);
			}
			const entry = entries.get(id) ?? { failures: [], blockedUntil: 0 };
			entry.failures = [...recent(entry.failures, now), now];
			if (entry.failures.length >= max) {
				entry.blockedUntil = now + blockMs;
				entry.failures = [];
			}
			entries.set(id, entry);
		},
		succeed(id: string): void {
			entries.delete(id);
		}
	};
}
