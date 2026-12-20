import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/globalSetup.js',
    setupFiles: ['./tests/setup.js'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-that-is-long-enough',
      SCHEDULER_ENABLED: 'false',
      ALLOW_PRIVATE_TARGETS: 'false',
    },
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
