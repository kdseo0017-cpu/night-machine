import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    // Some tests play whole days or many raids. The limit only ends one that hangs: the machine that checks the trunk is slower than ours.
    testTimeout: 120_000,
  },
});
