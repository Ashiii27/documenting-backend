import { defineConfig } from 'vitest/config';

process.loadEnvFile('.env.test'); // what's set already wins, for example in CI

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts'] } }, // no database, no network: milliseconds
      { test: { name: 'api', include: ['tests/**/*.test.ts'], globalSetup: 'tests/setup.ts', fileParallelism: false, testTimeout: 20_000 } },
    ],
    coverage: { include: ['src/**/*.ts'], exclude: ['src/generated/**', 'src/server.ts', 'src/worker.ts'] },
  },
});
