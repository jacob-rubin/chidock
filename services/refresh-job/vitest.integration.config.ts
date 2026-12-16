import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

import { serverConditions } from './vitest.config.js';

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
    include: ['test/integration/**/*.int.test.ts'],
    environment: 'node',
    unstubEnvs: true,
    unstubGlobals: true,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
