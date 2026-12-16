import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.db.test.ts'],
    exclude: ['node_modules/**', 'dist/**'],
    clearMocks: true,
    restoreMocks: true,
    fileParallelism: false,
  },
});
