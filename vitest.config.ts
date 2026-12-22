import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    // Some tests play whole days; on a busy machine that takes longer than the usual five seconds.
    testTimeout: 30_000,
  },
});
