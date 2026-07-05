import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  build: {
    // The dev container serves dist/ live while `--watch` rebuilds it. Never
    // empty the dir mid-rebuild or /admin 404s for anyone browsing right then.
    emptyOutDir: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/widget': 'http://localhost:4000',
      '/f': 'http://localhost:4000',
    },
  },
});
