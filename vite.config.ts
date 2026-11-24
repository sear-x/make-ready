import { defineConfig } from 'vite';

// Relative base so builds work from any static host path (e.g. GitHub Pages).
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
