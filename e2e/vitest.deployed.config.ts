import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

import { SafeReporter } from './src/reporter.js';

// Run only by deploy-dev.yml, from the image root, never locally or in CI.
export default defineConfig({
  // deploy-dev.yml starts Vitest from the repo root, so pin the root to this package.
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    include: ['test/deployed/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    retry: 0,
    silent: true,
    reporters: [new SafeReporter()],
  },
});
