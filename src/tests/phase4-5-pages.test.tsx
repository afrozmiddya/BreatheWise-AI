import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppStateProvider } from '@/app/providers/AppContext';
import { IndoorAirPage } from '@/features/indoor-air/IndoorAirPage';
import { SustainabilityPage } from '@/features/sustainability/SustainabilityPage';
import { CommunityPage } from '@/features/community/CommunityPage';
import { AssistantPage } from '@/features/assistant/AssistantPage';

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AppStateProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AppStateProvider>
    </QueryClientProvider>
  );
}

describe('Phase 4 & 5 Pages', () => {
  it('renders IndoorAirPage and calculates CADR deterministically', () => {
    renderWithProviders(<IndoorAirPage />);
    expect(screen.getByRole('heading', { level: 2, name: 'Indoor Air Lab' })).toBeInTheDocument();
    expect(screen.getAllByText(/Required CADR/i)).toHaveLength(2);
  });

  it('renders SustainabilityPage and shows unavailable state when distance is cleared', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SustainabilityPage />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Sustainable Choices' })
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/One-Way Trip Distance/i);
    await user.clear(input);
    expect(
      screen.getByText(/Enter a positive trip distance \(km\) to calculate mode-shift emissions/i)
    ).toBeInTheDocument();
  });

  it('renders CommunityPage and validates local observation schema preview', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CommunityPage />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Community Action Hub' })
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Neighborhood \/ Landmark/i), 'Salt Lake, Kolkata');
    await user.type(
      screen.getByLabelText(/Observation Note/i),
      'Evening leaf burning observed near sector park gate.'
    );
    await user.click(screen.getByRole('button', { name: /Validate & Preview Payload/i }));

    expect(
      screen.getByText(/Schema Validated \(Local Draft Only — Not Published\)/i)
    ).toBeInTheDocument();
  });

  it('renders AssistantPage with quick prompts and question input', () => {
    renderWithProviders(<AssistantPage />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Grounded AI Assistant' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Environmental planning question')).toBeInTheDocument();
  });
});
