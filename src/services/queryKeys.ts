export const queryKeys = {
  geocode: (query: string) => ['geocode', query.trim().toLowerCase()] as const,
  airQuality: (lat: number, lon: number, timezone: string, forecastDays: number = 1) =>
    ['air-quality', Number(lat.toFixed(4)), Number(lon.toFixed(4)), timezone, forecastDays] as const,
  weather: (lat: number, lon: number, timezone: string, forecastDays: number = 1) =>
    ['weather', Number(lat.toFixed(4)), Number(lon.toFixed(4)), timezone, forecastDays] as const,
  cpcbStations: (city?: string, lat?: number, lon?: number) =>
    ['cpcb-stations', city || 'all', lat ? Number(lat.toFixed(3)) : 'none', lon ? Number(lon.toFixed(3)) : 'none'] as const,
  stations: (lat: number, lon: number, city?: string, radiusKm: number = 70) =>
    ['stations', Number(lat.toFixed(3)), Number(lon.toFixed(3)), (city ?? '').trim().toLowerCase(), radiusKm] as const,
};
