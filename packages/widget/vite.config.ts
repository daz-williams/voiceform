import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds a single self-contained IIFE (React included) so embedding is one
// script tag with no build step required on the host site.
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    lib: {
      entry: 'src/main.tsx',
      name: 'Voiceform',
      formats: ['iife'],
      fileName: () => 'voiceform.js',
    },
    outDir: 'dist',
    emptyOutDir: true,
  },
});
