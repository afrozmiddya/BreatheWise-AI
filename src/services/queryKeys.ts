export const queryKeys = {
  geocode: (query: string) => ['geocode', query.trim().toLowerCase()] as const,
  airQuality: (lat: number, lon: number, timezone: string) =>
    ['air-quality', Number(lat.toFixed(4)), Number(lon.toFixed(4)), timezone] as const,
  weather: (lat: number, lon: number, timezone: string) =>
    ['weather', Number(lat.toFixed(4)), Number(lon.toFixed(4)), timezone] as const,
};
