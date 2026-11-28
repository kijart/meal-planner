import { sessionKey } from './auth';
import { getDb } from './context';
import { sessionSecret } from './db/secrets-repo';

export function currentSessionKey(password: string): Buffer {
	return sessionKey(sessionSecret(getDb()), password);
}
