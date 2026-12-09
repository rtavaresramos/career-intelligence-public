import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function demoRootRewritePlugin() {
  return {
    name: 'career-intelligence-demo-root',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (request.url === '/' || request.url?.startsWith('/?')) {
          request.url = '/demo.html';
        }
        next();
      });
    },
  };
}

export default defineConfig({
  cacheDir: '.vite-cache/demo',
  plugins: [tailwind(), react(), demoRootRewritePlugin()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: {
    outDir: 'dist-demo',
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: 'demo.html',
    },
  },
  server: {
    host: '127.0.0.1',
    port: 4191,
    strictPort: true,
    fs: { allow: ['.', '../../ui-lab'] },
  },
  preview: {
    host: '127.0.0.1',
    port: 4191,
    strictPort: true,
  },
});
