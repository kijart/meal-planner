import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { seedDataDir } from './tests/e2e/config-db';

const MOCK_URL = 'http://localhost:9926';
const MEALIE_ENV = { MEALIE_URL: MOCK_URL, MEALIE_TOKEN: 'test-token', MEALIE_CACHE_TTL_MS: '0' };

// A fresh database for every run. The config is evaluated by the runner and by each worker, so the
// directory is created once and handed down through the environment.
function dataDir(prefix: string): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	seedDataDir(dir);
	return dir;
}
process.env.PLANNER_E2E_DATA_DIR ??= dataDir('planner-e2e-');
process.env.PLANNER_E2E_AUTH_DATA_DIR ??= dataDir('planner-e2e-auth-');

export default defineConfig({
	testDir: 'tests/e2e',
	workers: 1,
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { trace: 'retain-on-failure' },
	projects: [
		{
			name: 'chromium',
			testIgnore: /auth\.spec\.ts/,
			use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' }
		},
		{
			name: 'auth',
			testMatch: /auth\.spec\.ts/,
			use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4174' }
		}
	],
	webServer: [
		{
			command: 'npx tsx scripts/mock-mealie.ts',
			url: `${MOCK_URL}/__calls`,
			env: { MOCK_MODE: 'ok' }
		},
		{
			command: 'npm run build && npm run preview',
			port: 4173,
			env: { ...MEALIE_ENV, DATA_DIR: process.env.PLANNER_E2E_DATA_DIR }
		},
		{
			// Same build as above with a password set: wait for the first server so it is not rebuilt.
			// --bypass-lock: Vite refuses a second preview of the same project otherwise.
			command:
				'node -e "const go=()=>fetch(\'http://localhost:4173/health\').then(r=>r.ok||Promise.reject()).catch(()=>new Promise(r=>setTimeout(r,500)).then(go));go()" && npx vite preview --port 4174 --strictPort --bypass-lock',
			port: 4174,
			timeout: 300_000,
			env: {
				...MEALIE_ENV,
				DATA_DIR: process.env.PLANNER_E2E_AUTH_DATA_DIR,
				PLANNER_PASSWORD: 'test-password'
			}
		}
	]
});
