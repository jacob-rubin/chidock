import { fileURLToPath } from 'node:url';

import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

import { SafeReporter } from './src/reporter.js';

// Node never applies Vite's 'module' condition; @opentelemetry/api (via @google-cloud/firestore)
// maps it to an ESM build with extensionless imports that Node cannot load.
const nodeConditions = (conditions: readonly string[]) => conditions.filter((c) => c !== 'module');

// Run only by EP-13's Cloud Deploy dev verification, from the image root, never locally or in CI.
export default defineConfig({
  // Cloud Deploy starts Vitest from the repo root, so pin the root to this package.
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: { conditions: nodeConditions(defaultClientConditions) },
  ssr: { resolve: { conditions: nodeConditions(defaultServerConditions) } },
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
