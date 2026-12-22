import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'apps/web/src/**/*.test.ts',
      'apps/server/**/*.test.ts',
      'features/**/*.test.ts',
      'packages/**/*.test.ts',
      'scripts/**/*.test.mjs',
    ],
    // The starter's own tests run inside the installed starter (packages/starters/starters.test.ts).
    exclude: ['**/node_modules/**', 'packages/starters/catalog/**'],
    // Suites prepare a real database in beforeAll; while the starter installs and builds next to
    // them, 10 seconds is not always enough.
    hookTimeout: 30_000,
  },
});
