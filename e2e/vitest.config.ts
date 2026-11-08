import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Node never applies Vite's 'module' condition; @opentelemetry/api (via @google-cloud/firestore)
// maps it to an ESM build with extensionless imports that Node cannot load.
const nodeConditions = (conditions: readonly string[]) => conditions.filter((c) => c !== 'module');

// Pure helper tests only; the deployed suite runs solely from Cloud Deploy dev verification.
export default defineConfig({
  resolve: { conditions: nodeConditions(defaultClientConditions) },
  ssr: { resolve: { conditions: nodeConditions(defaultServerConditions) } },
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
  },
});
