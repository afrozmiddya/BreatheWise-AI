import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

import geocodeHandler from './api/geocode';
import airQualityHandler from './api/air-quality';
import weatherHandler from './api/weather';
import cpcbAirQualityHandler from './api/cpcb-air-quality';

/**
 * Custom Vite Plugin for local serverless function development.
 * Maps incoming dev requests to explicitly registered API handlers
 * with the standard Node (req, res) serverless signature.
 * In production, Vercel natively executes api/*.ts as serverless functions.
 */
function devApiServerPlugin(): Plugin {
  const registeredHandlers: Record<
    string,
    (req: IncomingMessage, res: ServerResponse) => Promise<void>
  > = {
    '/api/geocode': geocodeHandler,
    '/api/air-quality': airQualityHandler,
    '/api/weather': weatherHandler,
    '/api/cpcb-air-quality': cpcbAirQualityHandler,
  };

  return {
    name: 'breathewise-dev-api-server',
    apply: 'serve', // Strictly restricted to development mode
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlPath = req.url?.split('?')[0] ?? '';

        if (!urlPath.startsWith('/api/')) {
          return next();
        }

        const handler = registeredHandlers[urlPath];

        if (!handler) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.statusCode = 404;
          res.end(JSON.stringify({ error: `API route not found: ${urlPath}` }));
          return;
        }

        try {
          await handler(req, res);
        } catch (err: unknown) {
          console.error(`[API Error in ${urlPath}]:`, err);
          if (!res.headersSent) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                error: 'Internal Server Error in API handler',
                timestamp: new Date().toISOString(),
              })
            );
          }
        }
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
