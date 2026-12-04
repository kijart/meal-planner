import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// The root .env holds the home installation's secrets: dev, preview and the e2e servers must not
			// pick them up on their own. Commands that need it load it explicitly.
			env: { dir: 'no-dotenv' }
		})
	],
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
		passWithNoTests: true,
		// Screens and routes are covered by the e2e tests.
		coverage: {
			provider: 'v8',
			include: ['src/lib/**/*.ts', 'scripts/**/*.ts'],
			exclude: [
				'**/*.test.ts',
				'**/*.fixtures.ts',
				'scripts/mock-mealie.ts',
				'scripts/screenshots.ts',
				'scripts/serve-site.ts',
				'src/lib/index.ts'
			],
			reporter: ['text-summary', 'html'],
			thresholds: { statements: 84, branches: 87, functions: 74, lines: 84 }
		}
	}
});
