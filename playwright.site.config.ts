import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/site',
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4180' },
	webServer: { command: 'npm run site:preview', url: 'http://localhost:4180/' }
});
