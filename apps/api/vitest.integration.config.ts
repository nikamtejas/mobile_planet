import { defineConfig } from 'vitest/config';

// Integration tests — spin up an in-memory MongoDB (mongodb-memory-server).
// Run with `pnpm test:integration`. Tip: set MONGOMS_SYSTEM_BINARY to a local
// mongod path to skip the binary download.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.integration.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    env: {
      // MONGODB_URI is just for env validation; the test connects to the in-memory server.
      MONGODB_URI: 'mongodb://127.0.0.1:27017/placeholder',
      JWT_ACCESS_SECRET: 'test_access_secret_0123456789abcdef',
      JWT_REFRESH_SECRET: 'test_refresh_secret_0123456789abcdef',
      ADMIN_SETUP_KEY: 'test_setup_key_123456',
    },
  },
});
