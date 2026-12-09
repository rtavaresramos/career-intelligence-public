import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { bffPlugin } from './server/vite-bff-plugin.mjs';

export default defineConfig({
  cacheDir: '.vite-cache/personal',
  plugins: [tailwind(), react(), bffPlugin({ port: 4190 })],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: 'index.html',
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4190,
    strictPort: true,
    fs: { allow: ['.', '../../ui-lab'] },
  },
  preview: {
    host: '127.0.0.1',
    port: 4190,
    strictPort: true,
  },
});
