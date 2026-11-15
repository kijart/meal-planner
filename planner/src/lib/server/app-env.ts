import * as privateEnv from '$app/env/private';
import { parseEnv, type Env } from './env';

let cached: Env | undefined;

export function getEnv(): Env {
	cached ??= parseEnv(privateEnv as unknown as Record<string, string | undefined>);
	return cached;
}
