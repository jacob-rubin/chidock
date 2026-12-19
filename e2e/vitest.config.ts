import { defineConfig } from 'vitest/config';

// Pure helper tests only; the deployed suite runs solely from deploy-dev.yml.
export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
    unstubGlobals: true,
  },
});
