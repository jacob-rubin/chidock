import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Node never applies Vite's 'module' condition; @opentelemetry/api (via @google-cloud/firestore)
// maps it to an ESM build with extensionless imports that Node cannot load.
const nodeConditions = (conditions: readonly string[]) => conditions.filter((c) => c !== 'module');

// Resolve workspace packages to TypeScript source through the @chidock/source export condition,
// so tests never need a prior build of @chidock/shared.
export default defineConfig({
  resolve: {
    conditions: ['@chidock/source', ...nodeConditions(defaultClientConditions)],
  },
  ssr: {
    resolve: {
      conditions: ['@chidock/source', ...nodeConditions(defaultServerConditions)],
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/integration/**', '**/node_modules/**'],
    environment: 'node',
  },
});
