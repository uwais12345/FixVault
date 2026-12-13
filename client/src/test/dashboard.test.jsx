import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as statsApi from '../api/statsApi';
import { AuthContext } from '../context/authContextInstance';
import Dashboard from '../pages/Dashboard';

vi.mock('../api/statsApi', () => ({
  fetchStats: vi.fn(),
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 500, height: 230 }}>{children}</div>
    ),
  };
});

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderDashboard(user = { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com' }) {
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isAuthLoading: false }}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/fixes" element={<LocationDisplay />} />
          <Route path="/fixes/:id" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const sampleStats = {
  overview: {
    totalUsers: 12,
    totalFixes: 25,
    totalUpvotes: 48,
    totalComments: 19,
  },
  fixesBySeverity: [
    { severity: 'low', count: 8 },
    { severity: 'medium', count: 11 },
    { severity: 'high', count: 6 },
  ],
  fixesByEnvironment: [
    { environment: 'dev', count: 14 },
    { environment: 'staging', count: 7 },
    { environment: 'prod', count: 4 },
  ],
  topTags: [
    { tag: 'react', count: 10 },
    { tag: 'mongodb', count: 7 },
  ],
  topFixes: [
    {
      _id: 'fix-top-1',
      title: 'CORS policy error on login API',
      severity: 'high',
      tags: ['cors', 'express'],
      upvoteCount: 9,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  recentFixes: [
    {
      _id: 'fix-recent-1',
      title: 'Mongoose text index setup',
      severity: 'medium',
      tags: ['mongodb'],
      createdAt: '2026-12-10T10:00:00.000Z',
    },
  ],
};

describe('Dashboard page (mocked statsApi and ResponsiveContainer)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state then renders real overview totals, charts, and fix lists', async () => {
    let resolveStats;
    statsApi.fetchStats.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveStats = resolve;
        }),
    );

    renderDashboard();
    expect(screen.getByText('Loading dashboard statistics...')).toBeInTheDocument();

    resolveStats(sampleStats);

    expect(await screen.findByText('Welcome back, Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText('19')).toBeInTheDocument();

    expect(screen.getByText('Low: 8')).toBeInTheDocument();
    expect(screen.getByText('Medium: 11')).toBeInTheDocument();
    expect(screen.getByText('High: 6')).toBeInTheDocument();
    expect(screen.getByText('react (10)')).toBeInTheDocument();
    expect(screen.getByText('CORS policy error on login API')).toBeInTheDocument();
    expect(screen.getByText('Mongoose text index setup')).toBeInTheDocument();
  });

  it('handles zero-valued statistics and empty charts/lists cleanly', async () => {
    statsApi.fetchStats.mockResolvedValue({
      overview: { totalUsers: 0, totalFixes: 0, totalUpvotes: 0, totalComments: 0 },
      fixesBySeverity: [
        { severity: 'low', count: 0 },
        { severity: 'medium', count: 0 },
        { severity: 'high', count: 0 },
      ],
      fixesByEnvironment: [
        { environment: 'dev', count: 0 },
        { environment: 'staging', count: 0 },
        { environment: 'prod', count: 0 },
      ],
      topTags: [],
      topFixes: [],
      recentFixes: [],
    });

    renderDashboard();

    expect(await screen.findByText('Your knowledge base has no fixes yet')).toBeInTheDocument();
    expect(screen.getByText('No fixes recorded yet by severity.')).toBeInTheDocument();
    expect(screen.getByText('No fixes recorded yet by environment.')).toBeInTheDocument();
    expect(screen.getByText('No tags recorded yet.')).toBeInTheDocument();
    expect(screen.getByText('No trending fixes yet.')).toBeInTheDocument();
    expect(screen.getByText('No fixes added yet.')).toBeInTheDocument();
  });

  it('displays error state on API failure and recovers on retry', async () => {
    const user = userEvent.setup();
    statsApi.fetchStats
      .mockRejectedValueOnce({ status: 500, message: 'Stats service unavailable.' })
      .mockResolvedValueOnce(sampleStats);

    renderDashboard();

    expect(await screen.findByText('Unable to load dashboard statistics')).toBeInTheDocument();
    expect(screen.getByText('Stats service unavailable.')).toBeInTheDocument();
    expect(screen.queryByText('Total Fixes')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('25')).toBeInTheDocument();
  });

  it('navigates from trending/recent fix links and dashboard search shortcut', async () => {
    const user = userEvent.setup();
    statsApi.fetchStats.mockResolvedValue(sampleStats);

    renderDashboard();
    await screen.findByText('CORS policy error on login API');

    // Whitespace-only dashboard search should validate and stay on dashboard
    const searchInput = screen.getByLabelText(/search knowledge base from dashboard/i);
    await user.type(searchInput, '   ');
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    expect(screen.getByText('Enter a search term.')).toBeInTheDocument();

    // Valid search navigates to /fixes?q=...
    await user.clear(searchInput);
    await user.type(searchInput, 'cors policy');
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    expect(screen.getByTestId('location')).toHaveTextContent('/fixes?q=cors+policy');
  });

  it('navigates to fix details when clicking a trending or recent fix', async () => {
    const user = userEvent.setup();
    statsApi.fetchStats.mockResolvedValue(sampleStats);

    renderDashboard();
    const link = await screen.findByRole('link', { name: 'CORS policy error on login API' });
    await user.click(link);
    expect(screen.getByTestId('location')).toHaveTextContent('/fixes/fix-top-1');
  });
});
