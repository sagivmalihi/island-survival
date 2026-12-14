import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset URLs, so dist/ works from any path (GitHub Pages project site or a subdomain).
  base: './',
  build: {
    target: 'es2022',
    // three.js alone is ~600 kB minified; one chunk is fine for a game that loads once.
    chunkSizeWarningLimit: 1000,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // The guard tests run ESLint with type information, which takes a few seconds.
    testTimeout: 60_000,
  },
});
