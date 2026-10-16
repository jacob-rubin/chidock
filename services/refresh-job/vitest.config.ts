import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Resolve workspace packages to TypeScript source through the @chidock/source export condition,
// so tests never need a prior build of @chidock/shared.
export default defineConfig({
  resolve: {
    conditions: ['@chidock/source', ...defaultClientConditions],
  },
  ssr: {
    resolve: {
      conditions: ['@chidock/source', ...defaultServerConditions],
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/integration/**', '**/node_modules/**'],
    environment: 'node',
  },
});
