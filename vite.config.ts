import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { handleApiRequest } from './api/lib/routes';

/**
 * Serves the shared Node API routes during local Vite development.
 */
function devApiServerPlugin(): Plugin {
  return {
    name: 'breathewise-dev-api-server',
    apply: 'serve', // Strictly restricted to development mode
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }
        return handleApiRequest(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApiServerPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
