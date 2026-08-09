import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';

export default defineConfig({
  ssr: {
    external: ['cloudflare:workers']
  },
  build: {
    rollupOptions: {
      external: ['cloudflare:workers']
    }
  },
  plugins: [
    tanstackStart({
      srcDirectory: 'app',
      router: {
        routesDirectory: 'routes',
        generatedRouteTree: 'routeTree.gen.ts',
        routeFileIgnorePrefix: 'api.'
      }
    }),
    react(),
    tailwindcss()
  ]
});
