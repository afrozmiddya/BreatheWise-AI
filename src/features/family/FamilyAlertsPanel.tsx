import { AlertTriangle, Bell, CheckCheck, Clock, Info, ShieldAlert, Trash2 } from 'lucide-react';
import type { AlertSeverity, FamilyAlert } from '@/types';
import { formatTimestampLabel } from '@/lib/provenance';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  type BadgeTone,
} from '@/components/ui';

const SEVERITY_TONES: Record<AlertSeverity, BadgeTone> = {
  info: 'emerald',
  advisory: 'teal',
  caution: 'amber',
  high_caution: 'rose',
  data_warning: 'slate',
};

const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  info: 'Improvement',
  advisory: 'Forecast Advisory',
  caution: 'Caution',
  high_caution: 'High Caution',
  data_warning: 'Data Notice',
};

function AlertIcon({ severity }: { severity: AlertSeverity }) {
  if (severity === 'high_caution' || severity === 'caution') {
    return <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />;
  }
  if (severity === 'data_warning') {
    return <ShieldAlert className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />;
}

export interface FamilyAlertsPanelProps {
  currentAlerts: FamilyAlert[];
  alertHistory: FamilyAlert[];
  onMarkRead: (alertId: string) => void;
  onClearHistory: () => void;
}

export function FamilyAlertsPanel({
  currentAlerts,
  alertHistory,
  onMarkRead,
  onClearHistory,
}: FamilyAlertsPanelProps) {
  const activeObservationOrDataAlerts = currentAlerts.filter((a) => a.category !== 'forecast');
  const forecastAlerts = currentAlerts.filter((a) => a.category === 'forecast');

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Current Alerts */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  <span>Current Environmental Alerts</span>
                </CardTitle>
                <CardDescription>
                  Generated deterministically from active observations and data-quality checks.
                </CardDescription>
              </div>
              <Badge tone={activeObservationOrDataAlerts.length > 0 ? 'amber' : 'emerald'}>
                {activeObservationOrDataAlerts.length} Active
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeObservationOrDataAlerts.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No elevated observation alerts or data-quality warnings for the current readings.
              </p>
            ) : (
              activeObservationOrDataAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertIcon severity={alert.severity} />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {alert.title}
                      </span>
                    </div>
                    <Badge tone={SEVERITY_TONES[alert.severity]}>
                      {SEVERITY_LABELS[alert.severity]}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{alert.explanation}</p>
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
                    Suggested action: {alert.suggestedAction}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>{alert.affectedPollutant}: {alert.relevantReading}</span>
                    <span>&bull; {alert.source}</span>
                    <span>&bull; {alert.category === 'forecast' ? 'Forecast-based' : 'Observation/Status'}</span>
                    <span>&bull; {alert.timestamp ?? 'Timestamp unavailable'}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Upcoming Forecast Concerns */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-teal-500" aria-hidden="true" />
                  <span>Upcoming Forecast Concerns</span>
                </CardTitle>
                <CardDescription>
                  24-hour Copernicus CAMS model horizon alerts (model-based estimates).
                </CardDescription>
              </div>
              <Badge tone={forecastAlerts.length > 0 ? 'teal' : 'slate'}>
                {forecastAlerts.length} Forecast
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {forecastAlerts.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No elevated 24-hour particulate forecast peaks detected in available model data.
              </p>
            ) : (
              forecastAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-teal-500/30 bg-teal-500/8 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {alert.title}
                    </span>
                    <Badge tone="teal">Forecast-Based</Badge>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{alert.explanation}</p>
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-300">
                    Suggested action: {alert.suggestedAction}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>{alert.relevantReading}</span>
                    <span>&bull; {alert.source}</span>
                    <span>&bull; Horizon: {formatTimestampLabel(alert.timestamp)}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Real Generated Alert History */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Alert History</CardTitle>
              <CardDescription>
                Records only alerts actually generated during your sessions—zero synthetic history.
              </CardDescription>
            </div>
            {alertHistory.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearHistory}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
              >
                Clear Alert History
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {alertHistory.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No alerts have been recorded yet. Alerts appear here when environmental evaluations
              trigger an observation, forecast, data-quality, or recovery notice.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {alertHistory.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={SEVERITY_TONES[item.severity]}>
                        {SEVERITY_LABELS[item.severity]}
                      </Badge>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </span>
                      {!item.read && <Badge tone="slate" className="bg-indigo-500/15 text-indigo-400 border-indigo-500/30">Unread</Badge>}
                    </div>
                    <p className="text-slate-500 dark:text-slate-400">
                      {item.relevantReading} &bull; {item.source} &bull; Recorded:{' '}
                      {formatTimestampLabel(item.generatedAt)}
                    </p>
                  </div>

                  {!item.read && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onMarkRead(item.id)}
                      leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
                    >
                      Mark Read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
