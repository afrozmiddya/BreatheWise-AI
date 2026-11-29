import type { IncomingMessage, ServerResponse } from 'node:http';
import airQualityHandler from '../air-quality.ts';
import assistantHandler from '../assistant.ts';
import cpcbAirQualityHandler from '../cpcb-air-quality.ts';
import geocodeHandler from '../geocode.ts';
import stationsHandler from '../stations.ts';
import weatherHandler from '../weather.ts';
import { sendError } from './cors.ts';

const handlers = new Map([
  ['/api/air-quality', airQualityHandler],
  ['/api/assistant', assistantHandler],
  ['/api/cpcb-air-quality', cpcbAirQualityHandler],
  ['/api/geocode', geocodeHandler],
  ['/api/stations', stationsHandler],
  ['/api/weather', weatherHandler],
]);

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const pathname = req.url?.split('?')[0] ?? '';
  const handler = handlers.get(pathname);
  if (!handler) {
    return sendError(res, 404, 'API route not found');
  }

  try {
    await handler(req, res);
  } catch {
    if (res.headersSent) {
      res.destroy();
    } else {
      sendError(res, 500, 'Internal server error');
    }
  }
}
