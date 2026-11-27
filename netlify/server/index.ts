import { createServer } from 'node:http';
import type { Config } from '@netlify/server';
import { handleApiRequest } from '../../api/lib/routes.ts';

export default createServer(handleApiRequest);

export const config: Config = { path: '/api/*' };
