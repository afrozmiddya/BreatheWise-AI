import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from './providers/AppContext';
import { ErrorBoundary } from './ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { LoadingState } from '@/components/ui/LoadingState';

const OverviewPage = lazy(() =>
  import('@/features/overview/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const AirQualityPage = lazy(() =>
  import('@/features/air-quality/AirQualityPage').then((m) => ({ default: m.AirQualityPage }))
);
const SmartDayPage = lazy(() =>
  import('@/features/smartday/SmartDayPage').then((m) => ({ default: m.SmartDayPage }))
);
const FamilyPage = lazy(() =>
  import('@/features/family/FamilyPage').then((m) => ({ default: m.FamilyPage }))
);
const IndoorAirPage = lazy(() =>
  import('@/features/indoor-air/IndoorAirPage').then((m) => ({ default: m.IndoorAirPage }))
);
const SustainabilityPage = lazy(() =>
  import('@/features/sustainability/SustainabilityPage').then((m) => ({
    default: m.SustainabilityPage,
  }))
);
const AssistantPage = lazy(() =>
  import('@/features/assistant/AssistantPage').then((m) => ({ default: m.AssistantPage }))
);
const CommunityPage = lazy(() =>
  import('@/features/community/CommunityPage').then((m) => ({ default: m.CommunityPage }))
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingState label="Loading module..." rows={4} />}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/air-quality" element={<AirQualityPage />} />
          <Route path="/smartday" element={<SmartDayPage />} />
          <Route path="/family" element={<FamilyPage />} />
          <Route path="/indoor-air" element={<IndoorAirPage />} />
          <Route path="/sustainability" element={<SustainabilityPage />} />
          <Route path="/sustainable-choices" element={<Navigate to="/sustainability" replace />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AppStateProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AppStateProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
