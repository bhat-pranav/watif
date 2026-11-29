import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: { name: 'engine', root: './packages/engine', include: ['test/**/*.test.ts'] },
      },
      {
        test: {
          name: 'outline-parser',
          root: './packages/outline-parser',
          include: ['test/**/*.test.ts'],
          environment: 'jsdom',
        },
      },
      {
        test: { name: 'schema', root: './packages/schema', include: ['test/**/*.test.ts'] },
      },
      {
        extends: './apps/web/vite.config.ts',
        test: {
          name: 'web',
          root: './apps/web',
          include: ['src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
});
