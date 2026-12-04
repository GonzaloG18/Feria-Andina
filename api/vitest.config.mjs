import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.spec.ts'],
    fileParallelism: false,
    env: {
      PGHOST: process.env['PGHOST'] ?? '127.0.0.1',
      PGPORT: process.env['PGPORT'] ?? '5433',
      PGUSER: process.env['PGUSER'] ?? 'feria_test',
      PGDATABASE: process.env['PGDATABASE'] ?? 'feria_andina_test',
    },
  },
});
