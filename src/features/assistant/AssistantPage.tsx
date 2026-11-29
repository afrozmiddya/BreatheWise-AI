import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bot, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { useAppState } from '@/app/providers/AppContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataProvenanceBar,
  ErrorState,
  LoadingState,
} from '@/components/ui';
import { askAssistant } from '@/services/ai/assistant.service';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { queryKeys } from '@/services/queryKeys';
import type { AssistantStructuredResponse } from '@/types';

const QUICK_PROMPTS = [
  'Should we open windows for natural ventilation right now?',
  'What precautions apply for children and elderly residents today?',
  'How do current PM2.5 and NO₂ levels affect an evening outdoor walk?',
] as const;

export function AssistantPage() {
  const { location, household, familyProfile } = useAppState();
  const [question, setQuestion] = useState('');
  const [lastResponse, setLastResponse] = useState<AssistantStructuredResponse | null>(null);

  const { data: aqiData } = useQuery({
    queryKey: location
      ? queryKeys.airQuality(location.latitude, location.longitude, location.timezone)
      : ['air-quality', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchAirQuality(
            {
              latitude: location.latitude,
              longitude: location.longitude,
              timezone: location.timezone,
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const householdSummary = useMemo(() => {
    const memberRoles = familyProfile.members.map((m) => m.role).join(', ');
    return `${familyProfile.householdName} (${familyProfile.members.length} members: ${memberRoles || 'standard'})`;
  }, [familyProfile]);

  const getPollutant = (key: string) =>
    aqiData?.pollutants.find((p) => p.key === key)?.value ?? null;

  const mutation = useMutation({
    mutationFn: (promptText: string) =>
      askAssistant({
        question: promptText,
        locationName: location?.name ?? 'Unspecified Location',
        aqiScale: household.preferredAqiScale,
        airQualityContext: aqiData
          ? {
              currentAqi:
                household.preferredAqiScale === 'european_aqi'
                  ? aqiData.europeanAqi
                  : aqiData.usAqi,
              pm2_5: getPollutant('pm2_5'),
              pm10: getPollutant('pm10'),
              ozone: getPollutant('ozone'),
              nitrogen_dioxide: getPollutant('nitrogen_dioxide'),
              dataTimestamp: aqiData.currentTime,
              source: aqiData.provenance.source,
            }
          : null,
        householdSummary,
      }),
    onSuccess: (data) => {
      setLastResponse(data);
    },
  });

  const submitQuestion = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 2 || mutation.isPending) return;
    setQuestion(trimmed);
    mutation.mutate(trimmed);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Grounded AI Assistant
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Structured environmental reasoning grounded strictly in retrieved air quality readings
            and explicit assumptions.
          </p>
        </div>
        <Badge tone="emerald">Server-Side Grounded</Badge>
      </div>

      {aqiData && <DataProvenanceBar provenance={aqiData.provenance} />}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[var(--accent-primary)]" />
            <CardTitle>Ask About Current Conditions</CardTitle>
          </div>
          <CardDescription>
            Questions are paired with live readings for {location?.name ?? 'your active location'}{' '}
            and validated via strict Zod schemas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => submitQuestion(prompt)}
                className="text-left text-xs px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(question);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask an environmental planning question (2–600 chars)..."
              aria-label="Environmental planning question"
              className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={question.trim().length < 2 || mutation.isPending}
              leftIcon={<Send className="w-4 h-4" />}
            >
              Ask
            </Button>
          </form>

          {mutation.isPending && (
            <LoadingState label="Synthesizing grounded environmental guidance..." />
          )}

          {mutation.isError && (
            <ErrorState
              title="Assistant request failed"
              message={
                mutation.error instanceof Error
                  ? mutation.error.message
                  : 'Unable to reach /api/assistant.'
              }
              onRetry={() => submitQuestion(question)}
            />
          )}

          {lastResponse && !mutation.isPending && (
            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/30 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-sky-300">
                    Retrieved Factual Readings
                  </span>
                  <Badge tone="teal">{lastResponse.model}</Badge>
                </div>
                <p className="text-sm text-[var(--text-primary)]">{lastResponse.factualSummary}</p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Structured Recommendations
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {lastResponse.recommendations.map((rec) => (
                    <div
                      key={rec.title}
                      className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {rec.title}
                        </span>
                        <Badge
                          tone={
                            rec.priority === 'high'
                              ? 'rose'
                              : rec.priority === 'medium'
                                ? 'amber'
                                : 'emerald'
                          }
                        >
                          {rec.priority}
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--text-primary)]">{rec.action}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">{rec.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 text-xs">
                <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">Assumptions</div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                    {lastResponse.assumptions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">Limitations</div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                    {lastResponse.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{lastResponse.disclaimer}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
