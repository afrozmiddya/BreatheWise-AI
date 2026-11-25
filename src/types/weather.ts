import { z } from 'zod';
import { DataProvenanceSchema } from './provenance';

export const CurrentWeatherSchema = z.object({
  time: z.string().nullable(),
  temperatureC: z.number().nullable(),
  apparentTemperatureC: z.number().nullable(),
  relativeHumidityPct: z.number().nullable(),
  windSpeedKmh: z.number().nullable(),
  windDirectionDeg: z.number().nullable(),
  windGustsKmh: z.number().nullable(),
  surfacePressureHpa: z.number().nullable(),
  precipitationMm: z.number().nullable(),
  weatherCode: z.number().nullable(),
});
export type CurrentWeather = z.infer<typeof CurrentWeatherSchema>;

export const HourlyWeatherPointSchema = z.object({
  time: z.string(),
  temperatureC: z.number().nullable(),
  relativeHumidityPct: z.number().nullable(),
  windSpeedKmh: z.number().nullable(),
  surfacePressureHpa: z.number().nullable(),
  precipitationMm: z.number().nullable(),
});
export type HourlyWeatherPoint = z.infer<typeof HourlyWeatherPointSchema>;

export const DailyWeatherPointSchema = z.object({
  date: z.string(),
  tempMaxC: z.number().nullable(),
  tempMinC: z.number().nullable(),
  sunrise: z.string().nullable(),
  sunset: z.string().nullable(),
  precipitationSumMm: z.number().nullable(),
  windSpeedMaxKmh: z.number().nullable(),
});
export type DailyWeatherPoint = z.infer<typeof DailyWeatherPointSchema>;

export const WeatherSnapshotSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  current: CurrentWeatherSchema,
  hourly: z.array(HourlyWeatherPointSchema),
  daily: z.array(DailyWeatherPointSchema),
  provenance: DataProvenanceSchema,
});
export type WeatherSnapshot = z.infer<typeof WeatherSnapshotSchema>;
