import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from './providers/AppContext';
import { ErrorBoundary } from './ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { AirQualityPage } from '@/features/air-quality/AirQualityPage';
import { SmartDayPage } from '@/features/smartday/SmartDayPage';
import { FamilyPage } from '@/features/family/FamilyPage';
import { IndoorAirPage } from '@/features/indoor-air/IndoorAirPage';
import { SustainabilityPage } from '@/features/sustainability/SustainabilityPage';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { CommunityPage } from '@/features/community/CommunityPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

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
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/air-quality" element={<AirQualityPage />} />
        <Route path="/smartday" element={<SmartDayPage />} />
        <Route path="/family" element={<FamilyPage />} />
        <Route path="/indoor-air" element={<IndoorAirPage />} />
        <Route path="/sustainability" element={<SustainabilityPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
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
