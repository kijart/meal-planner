import * as privateEnv from '$app/env/private';
import { parseEnv, type Env } from './env';

let cached: Env | undefined;

/** Reads the private env vars once and memoises the parsed result. */
export function getEnv(): Env {
	cached ??= parseEnv(privateEnv as unknown as Record<string, string | undefined>);
	return cached;
}
