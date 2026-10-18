import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Node ignores the `module` condition; with it, @opentelemetry/api (via Firestore) resolves to a
// bundler-only ESM build that Node cannot load.
export const serverConditions = [
  '@chidock/source',
  ...defaultServerConditions.filter((c) => c !== 'module'),
];

// Resolve workspace packages to TypeScript source through the @chidock/source export condition,
// so tests never need a prior build of @chidock/shared.
export default defineConfig({
  resolve: {
    conditions: ['@chidock/source', ...defaultClientConditions],
  },
  ssr: {
    resolve: {
      conditions: serverConditions,
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/integration/**', '**/node_modules/**'],
    environment: 'node',
  },
});
