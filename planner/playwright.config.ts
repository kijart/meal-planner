import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const MOCK_URL = 'http://localhost:9926';

// A fresh database for every run. The config is evaluated by the runner and by each worker, so the
// directory is created once and handed down through the environment.
process.env.PLANNER_E2E_DATA_DIR ??= mkdtempSync(join(tmpdir(), 'planner-e2e-'));

export default defineConfig({
	testDir: 'tests/e2e',
	workers: 1,
	use: { baseURL: 'http://localhost:4173' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: [
		{
			command: 'npx tsx scripts/mock-mealie.ts',
			url: `${MOCK_URL}/__calls`,
			env: { MOCK_MODE: 'ok' }
		},
		{
			command: 'npm run build && npm run preview',
			port: 4173,
			env: {
				MEALIE_URL: MOCK_URL,
				MEALIE_TOKEN: 'test-token',
				MEALIE_CACHE_TTL_MS: '0',
				DATA_DIR: process.env.PLANNER_E2E_DATA_DIR
			}
		}
	]
});
