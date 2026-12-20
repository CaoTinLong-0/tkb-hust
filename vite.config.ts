import { defineConfig } from 'vitest/config';

export default defineConfig({
  // đường dẫn tương đối để chạy được trên GitHub Pages (username.github.io/<repo>/)
  base: './',
  worker: { format: 'es' },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
