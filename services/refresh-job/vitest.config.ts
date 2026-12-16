import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export const serverConditions = ['@chidock/source', ...defaultServerConditions];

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
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
