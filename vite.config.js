import { defineConfig } from 'vite';

export default defineConfig({
  base: '/pato-debugger/',
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
