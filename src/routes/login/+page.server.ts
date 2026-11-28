import { fail, redirect } from '@sveltejs/kit';
import { getEnv } from '#lib/server/app-env.ts';
import {
	createLoginLimiter,
	passwordMatches,
	REMEMBER_MS,
	safeNext,
	SESSION_COOKIE,
	SESSION_MS,
	signSession,
	verifySession
} from '#lib/server/auth.ts';
import { baseCookieOptions } from '#lib/server/cookies.ts';
import { currentSessionKey } from '#lib/server/session.ts';
import { householdLabels } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

const limiter = createLoginLimiter();

export const load: PageServerLoad = ({ url, cookies }) => {
	const password = getEnv().PLANNER_PASSWORD;
	const next = safeNext(url.searchParams.get('next'));
	if (
		!password ||
		verifySession(currentSessionKey(password), cookies.get(SESSION_COOKIE), Date.now())
	) {
		redirect(303, next);
	}
	return { next };
};

export const actions: Actions = {
	login: async ({ request, cookies, url, getClientAddress }) => {
		const password = getEnv().PLANNER_PASSWORD;
		const data = await request.formData();
		const next = safeNext(String(data.get('next') ?? ''));
		if (!password) redirect(303, next);

		const client = getClientAddress();
		const now = Date.now();
		if (limiter.blocked(client, now)) {
			return fail(429, { error: householdLabels().messages.errors.tooManyAttempts });
		}
		if (!passwordMatches(String(data.get('password') ?? ''), password)) {
			limiter.fail(client, now);
			return fail(400, { error: householdLabels().messages.errors.wrongPassword });
		}
		limiter.succeed(client);

		const remember = data.get('remember') === 'on';
		cookies.set(
			SESSION_COOKIE,
			signSession(currentSessionKey(password), now + (remember ? REMEMBER_MS : SESSION_MS)),
			{ ...baseCookieOptions(url), ...(remember ? { maxAge: REMEMBER_MS / 1000 } : {}) }
		);
		redirect(303, next);
	},
	logout: ({ cookies, url }) => {
		cookies.delete(SESSION_COOKIE, baseCookieOptions(url));
		redirect(303, '/login');
	}
};
