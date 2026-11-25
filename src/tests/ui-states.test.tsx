import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataProvenanceBar, EmptyState, ErrorState, LoadingState } from '@/components/ui';

describe('UI state components', () => {
  it('renders LoadingState with accessible status role', () => {
    render(<LoadingState label="Fetching Open-Meteo readings" rows={2} />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Fetching Open-Meteo readings');
  });

  it('renders EmptyState title, description, and optional action', () => {
    render(
      <EmptyState
        title="No location chosen"
        description="Search for a city to view air quality."
        action={<button type="button">Select City</button>}
      />
    );
    expect(screen.getByText('No location chosen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select City' })).toBeInTheDocument();
  });

  it('renders ErrorState alert and invokes retry handler', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorState title="Upstream timeout" message="Open-Meteo timed out." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Open-Meteo timed out.');
    await user.click(screen.getByRole('button', { name: /retry request/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders DataProvenanceBar distinguishing kind and freshness', () => {
    render(
      <DataProvenanceBar
        provenance={{
          source: 'Open-Meteo Air Quality',
          attribution: 'Open-Meteo CC-BY 4.0',
          kind: 'forecast',
          fetchedAt: '2026-11-25T12:00:00.000Z',
          dataTimestamp: '2026-11-25T12:00',
          freshness: 'fresh',
          resolutionNote: '~11 km CAMS grid',
          limitations: [],
        }}
      />
    );

    expect(screen.getByLabelText('Data provenance')).toHaveTextContent('Forecast');
    expect(screen.getByLabelText('Data provenance')).toHaveTextContent('Freshness: fresh');
    expect(screen.getByLabelText('Data provenance')).toHaveTextContent('~11 km CAMS grid');
  });
});
