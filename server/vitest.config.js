import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fsModuleCache: false,
    setupFiles: ['./tests/setup.js'],
    testTimeout: 15_000,
    hookTimeout: 20_000,
  },
});
