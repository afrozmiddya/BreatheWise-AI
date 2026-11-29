import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/app/App';
import { AppStateProvider } from '@/app/providers/AppContext';
import { NAV_ITEMS } from '@/lib/constants';

function renderApp(initialPath = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AppStateProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </AppStateProvider>
    </QueryClientProvider>
  );
}

describe('AppShell & Navigation', () => {
  it('renders all 9 navigation items in primary navigation', () => {
    renderApp('/');
    const nav = screen.getByRole('complementary', { name: 'Primary navigation' });
    for (const item of NAV_ITEMS) {
      expect(within(nav).getByRole('link', { name: item.label })).toBeInTheDocument();
    }
  });

  it('navigates across modules and updates Settings AQI scale preference', async () => {
    const user = userEvent.setup();
    renderApp('/');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Overview');
    expect(await screen.findByText('No active location configured')).toBeInTheDocument();
    expect(screen.getByText('No location set')).toBeInTheDocument();

    const nav = screen.getByRole('complementary', { name: 'Primary navigation' });
    await user.click(within(nav).getByRole('link', { name: 'Settings' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
    });

    await user.click(await screen.findByRole('button', { name: /European EEA AQI/i }));
    expect(screen.getByLabelText('Active AQI scale setting')).toHaveTextContent('EU AQI');
  });

  it('persists household preferences only when user grants consent', async () => {
    const user = userEvent.setup();
    renderApp('/settings');

    await user.click(await screen.findByRole('button', { name: /European EEA AQI/i }));
    expect(window.localStorage.getItem('breathewise:household:v1')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Enable local preference saving/i }));
    expect(window.localStorage.getItem('breathewise:household:v1')).toContain('european_aqi');

    await user.click(screen.getByRole('button', { name: /Clear all local data/i }));
    expect(window.localStorage.getItem('breathewise:household:v1')).toBeNull();
  });

  it('toggles theme between dark and light mode', async () => {
    const user = userEvent.setup();
    renderApp('/');

    const toggleBtn = screen.getByRole('button', { name: /switch to light theme/i });
    await user.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument();
  });

  it('opens and closes mobile navigation drawer', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }));
    const dialog = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole('link', { name: 'SmartDay Planner' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('SmartDay Planner');
    });
  });

  it('redirects /sustainable-choices alias cleanly to /sustainability', async () => {
    renderApp('/sustainable-choices');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sustainable Choices');
      },
      { timeout: 3000 }
    );
  });
});
