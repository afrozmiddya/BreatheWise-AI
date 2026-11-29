import type { FamilyAlert } from '@/types';
import {
  ENVIRONMENTAL_REFERENCE_THRESHOLDS,
  type FamilyExposureEvaluation,
  type SourceEvaluation,
} from './types';

function formatSourceReading(source: SourceEvaluation, fallback: string): string {
  if (source.pm2_5 !== null) {
    return `PM2.5: ${source.pm2_5.toFixed(1)} µg/m³`;
  }
  if (source.primaryIndexValue !== null) {
    return `${source.primaryIndexLabel}: ${source.primaryIndexValue}`;
  }
  return fallback;
}

function buildSourceAlerts(
  source: SourceEvaluation,
  kindKey: 'cpcb' | 'cams',
  nowIso: string
): FamilyAlert[] {
  if (!source.available) return [];

  const alerts: FamilyAlert[] = [];
  const isGround = kindKey === 'cpcb';

  if (!source.timestampValid || source.freshness === 'stale') {
    alerts.push({
      id: `data_quality:${kindKey}:stale:${source.timestamp ?? 'invalid'}`,
      title: isGround
        ? !source.timestampValid
          ? 'CPCB station timestamp invalid or missing'
          : 'CPCB ground-station observation is stale'
        : 'CAMS atmospheric model data is stale or missing timestamp',
      severity: 'data_warning',
      category: 'data_quality',
      affectedPollutant: isGround ? 'Station Telemetry' : 'Model Context',
      relevantReading: source.timestamp ?? (isGround ? 'Invalid timestamp' : 'Unavailable'),
      source: source.sourceName,
      sourceKind: source.sourceKind,
      timestamp: source.timestamp,
      freshness: source.freshness,
      explanation: isGround
        ? 'The nearest CPCB ground station reported a stale or invalid observation timestamp; current local conditions may have changed.'
        : 'The regional atmospheric model snapshot has aged beyond fresh thresholds.',
      suggestedAction: isGround
        ? 'Cross-check CAMS regional model estimates or refresh station telemetry.'
        : 'Trigger a manual refresh before relying on this snapshot for scheduling.',
      read: false,
      generatedAt: nowIso,
    });
  }

  if (
    source.timestampValid &&
    source.freshness !== 'stale' &&
    (source.tier === 'elevated' || source.tier === 'high_caution')
  ) {
    const isHigh = source.tier === 'high_caution';
    alerts.push({
      id: `observation:${kindKey}:${source.tier}:${source.timestamp ?? 'current'}`,
      title: isGround
        ? isHigh
          ? 'High-caution particulate observation at ground station'
          : 'Elevated particulate observation at ground station'
        : isHigh
          ? 'High-caution CAMS regional model estimate'
          : 'Elevated CAMS regional model estimate',
      severity: isHigh ? 'high_caution' : 'caution',
      category: 'observation',
      affectedPollutant:
        source.pm2_5 !== null ? 'PM2.5' : isGround ? 'PM10 / Sub-Index' : 'AQI Model',
      relevantReading: formatSourceReading(
        source,
        isGround ? 'Elevated particulates' : 'Elevated model reading'
      ),
      source: source.sourceName,
      sourceKind: source.sourceKind,
      timestamp: source.timestamp,
      freshness: source.freshness,
      explanation: isGround
        ? 'Ground-station sensor measurements exceed general environmental reference benchmarks.'
        : 'Copernicus CAMS regional model estimates exceed general environmental reference benchmarks.',
      suggestedAction: isGround
        ? 'Reduce prolonged outdoor exertion for children, elderly residents, and outdoor workers.'
        : 'Review SmartDay Planner for relatively lower-exposure outdoor windows.',
      read: false,
      generatedAt: nowIso,
    });
  }

  return alerts;
}

/**
 * Deterministic alert generator producing observation, forecast, data-quality,
 * and recovery alerts without fabricating historical alerts.
 */
export function generateFamilyAlerts(
  evaluation: FamilyExposureEvaluation,
  previousAlerts: FamilyAlert[] = [],
  nowIso: string = new Date().toISOString()
): FamilyAlert[] {
  const alerts: FamilyAlert[] = [
    ...buildSourceAlerts(evaluation.cpcb, 'cpcb', nowIso),
    ...buildSourceAlerts(evaluation.cams, 'cams', nowIso),
  ];

  // Forecast-based upcoming concern
  if (
    evaluation.forecast.available &&
    evaluation.forecast.hasUpcomingConcern &&
    evaluation.forecast.peakPm25 !== null
  ) {
    alerts.push({
      id: `forecast:cams:pm25:${evaluation.forecast.peakPm25Time ?? '24h'}`,
      title: 'Upcoming elevated PM2.5 forecast within 24 hours',
      severity:
        evaluation.forecast.peakPm25 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm2_5.highCaution
          ? 'caution'
          : 'advisory',
      category: 'forecast',
      affectedPollutant: 'PM2.5 (24h Forecast Peak)',
      relevantReading: `Peak ~${evaluation.forecast.peakPm25.toFixed(1)} µg/m³`,
      source: 'Open-Meteo / Copernicus CAMS Forecast',
      sourceKind: 'model_estimate',
      timestamp: evaluation.forecast.peakPm25Time,
      freshness: evaluation.cams.freshness,
      explanation:
        'Hourly model forecast indicates elevated fine particulate concentrations over the next 24 hours.',
      suggestedAction:
        'Plan outdoor commutes or children’s outdoor play before or after the forecast peak window.',
      read: false,
      generatedAt: nowIso,
    });
  }

  // Missing data alert when both sources unavailable or key particulate fields missing
  if (!evaluation.cpcb.available && !evaluation.cams.available) {
    alerts.push({
      id: 'data_quality:system:both_unavailable',
      title: 'Environmental data sources unavailable',
      severity: 'data_warning',
      category: 'data_quality',
      affectedPollutant: 'All Pollutants',
      relevantReading: 'No live readings',
      source: 'BreatheWise Data Pipeline',
      sourceKind: 'system',
      timestamp: null,
      freshness: 'unavailable',
      explanation:
        'Neither CPCB ground-station observations nor CAMS model estimates are currently available.',
      suggestedAction: 'Verify location selection in Settings or retry the data request.',
      read: false,
      generatedAt: nowIso,
    });
  } else if (evaluation.overallTier === 'limited_data') {
    alerts.push({
      id: `data_quality:system:missing_fields:${evaluation.cpcb.timestamp ?? evaluation.cams.timestamp ?? 'now'}`,
      title: 'Key particulate measurements missing',
      severity: 'data_warning',
      category: 'data_quality',
      affectedPollutant: 'PM2.5 / PM10',
      relevantReading: 'Null sensor/model values',
      source: evaluation.cpcb.available ? evaluation.cpcb.sourceName : evaluation.cams.sourceName,
      sourceKind: evaluation.cpcb.available ? 'ground_station' : 'model_estimate',
      timestamp: evaluation.cpcb.timestamp ?? evaluation.cams.timestamp,
      freshness: evaluation.cpcb.available ? evaluation.cpcb.freshness : evaluation.cams.freshness,
      explanation: 'Particulate concentrations were null in the upstream response and were not approximated.',
      suggestedAction: 'Wait for the next hourly update or check the complementary data source.',
      read: false,
      generatedAt: nowIso,
    });
  }

  // Recovery alert when previous elevated observation existed and current valid, non-stale readings improved to normal
  const hadPreviousElevated = previousAlerts.some(
    (a) =>
      a.category === 'observation' &&
      (a.severity === 'caution' || a.severity === 'high_caution')
  );
  const recoverySrc =
    evaluation.cpcb.available && evaluation.cpcb.timestampValid && evaluation.cpcb.freshness !== 'stale'
      ? evaluation.cpcb
      : evaluation.cams;

  if (
    hadPreviousElevated &&
    evaluation.overallTier === 'normal' &&
    recoverySrc.available &&
    recoverySrc.timestampValid &&
    recoverySrc.freshness !== 'stale'
  ) {
    alerts.push({
      id: `recovery:${recoverySrc.sourceKind}:${recoverySrc.timestamp ?? 'latest'}`,
      title: 'Air quality readings improved to lower-concern range',
      severity: 'info',
      category: 'recovery',
      affectedPollutant: 'PM2.5 / AQI',
      relevantReading: formatSourceReading(recoverySrc, 'Lower-concern range'),
      source: recoverySrc.sourceName,
      sourceKind: recoverySrc.sourceKind,
      timestamp: recoverySrc.timestamp,
      freshness: recoverySrc.freshness,
      explanation:
        'Newer environmental readings show particulate levels have declined below elevated reference benchmarks compared to earlier alerts.',
      suggestedAction:
        'Normal outdoor routines may be resumed with standard environmental awareness.',
      read: false,
      generatedAt: nowIso,
    });
  }

  return alerts;
}

/**
 * Merges newly generated alerts into existing history while preventing duplicates
 * by stable alert ID and preserving read state.
 */
export function mergeAlertHistory(
  existing: FamilyAlert[],
  incoming: FamilyAlert[],
  maxEntries: number = 50
): FamilyAlert[] {
  const byId = new Map<string, FamilyAlert>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const alert of incoming) {
    const prev = byId.get(alert.id);
    if (prev) {
      byId.set(alert.id, {
        ...alert,
        read: prev.read,
        generatedAt: prev.generatedAt,
      });
    } else {
      byId.set(alert.id, alert);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
    .slice(0, maxEntries);
}
