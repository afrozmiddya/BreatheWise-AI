import { z } from 'zod';
import { AqiScaleSchema } from '@/types';

const ClientEnvSchema = z.object({
  VITE_APP_NAME: z.string().default('BreatheWise AI'),
  VITE_APP_ENV: z.string().default('development'),
  VITE_DEFAULT_AQI_SCALE: AqiScaleSchema.default('us_aqi'),
});

export const clientEnv = ClientEnvSchema.parse({
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME || undefined,
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV || undefined,
  VITE_DEFAULT_AQI_SCALE: import.meta.env.VITE_DEFAULT_AQI_SCALE || undefined,
});
