import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5175,
    host: true,
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
  },
});
