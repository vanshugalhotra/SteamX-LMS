// TEMPORARY (ENT-3 before/after capture). No per-file reset, so the seeded fixture survives between runs.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/e2e/ent3.capture-spec.ts'],
    setupFiles: ['./test/support/setup/setup-env.ts'],
    globalSetup: ['./test/support/setup/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 300000,
    hookTimeout: 300000,
  },
  resolve: {
    tsconfigPaths: true,
  },
});
