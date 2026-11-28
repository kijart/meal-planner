import { z } from 'zod';

const stripSlashes = (s: string) => s.replace(/\/+$/, '');

function isTimeZone(tz: string): boolean {
	try {
		new Intl.DateTimeFormat('en-CA', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

const schema = z.object({
	MEALIE_URL: z
		.string({ error: 'MEALIE_URL is required' })
		.min(1, 'MEALIE_URL is required')
		.transform(stripSlashes),
	MEALIE_PUBLIC_URL: z.string().min(1).transform(stripSlashes).optional(),
	MEALIE_TOKEN: z.string({ error: 'MEALIE_TOKEN is required' }).min(1, 'MEALIE_TOKEN is required'),
	DATA_DIR: z.string().min(1).default('./data/dev'),
	MEALIE_CACHE_TTL_MS: z.coerce.number().int().min(0).default(60000),
	TZ: z.string().refine(isTimeZone, 'TZ must be an IANA time zone').default('Europe/Madrid'),
	PLANNER_PASSWORD: z.string().optional()
});

export interface Env {
	MEALIE_URL: string;
	MEALIE_PUBLIC_URL: string;
	MEALIE_TOKEN: string;
	DATA_DIR: string;
	MEALIE_CACHE_TTL_MS: number;
	TZ: string;
	PLANNER_PASSWORD?: string;
}

/** Pure parser, reusable outside SvelteKit (scripts, tests). Empty strings count as unset. */
export function parseEnv(source: Record<string, string | undefined>): Env {
	const cleaned: Record<string, string | undefined> = {};
	for (const key of Object.keys(schema.shape)) {
		const v = source[key];
		cleaned[key] = v === undefined || v === '' ? undefined : v;
	}
	const parsed = schema.safeParse(cleaned);
	if (!parsed.success) {
		const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
		throw new Error(`Invalid environment: ${msg}`);
	}
	const d = parsed.data;
	return { ...d, MEALIE_PUBLIC_URL: d.MEALIE_PUBLIC_URL ?? d.MEALIE_URL };
}
