import { defineConfig } from 'vitest/config';

// Unit tests (fast, no DB) — what CI runs via `pnpm test`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts', 'node_modules/**'],
    env: {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/mobile_planet_test',
      JWT_ACCESS_SECRET: 'test_access_secret_0123456789abcdef',
      JWT_REFRESH_SECRET: 'test_refresh_secret_0123456789abcdef',
    },
  },
});
