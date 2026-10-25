import { defineConfig } from 'vitest/config';

import unitConfig from './vitest.config.js';

export default defineConfig({
  resolve: unitConfig.resolve,
  ssr: unitConfig.ssr,
  test: {
    include: ['test/integration/**/*.int.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
