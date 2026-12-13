import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as fixesApi from '../api/fixesApi';
import FixCard from '../components/fixes/FixCard';
import ExploreFixes from '../pages/ExploreFixes';

vi.mock('../api/fixesApi', () => ({
  fetchFixes: vi.fn(),
  searchFixes: vi.fn(),
}));

function LocationSpy() {
  const location = useLocation();
  return <div data-testid="explore-location">{`${location.pathname}${location.search}`}</div>;
}

function renderExplore(initialEntries = ['/fixes']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <LocationSpy />
      <Routes>
        <Route path="/fixes" element={<ExploreFixes />} />
        <Route path="/fixes/:id" element={<div data-testid="details-route">Details</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const sampleFixes = [
  {
    _id: 'fix-1',
    title: 'CORS policy error on login API',
    errorMessage: 'Access to fetch blocked by CORS policy: No Access-Control-Allow-Origin header.',
    severity: 'high',
    environment: 'prod',
    tags: ['cors', 'express'],
    author: { _id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com' },
    upvotes: ['u1', 'u2', 'u3'],
    createdAt: '2026-12-05T10:00:00.000Z',
  },
  {
    _id: 'fix-2',
    title: 'React state stale closure',
    errorMessage: 'Old state value captured inside useEffect callback',
    severity: 'medium',
    environment: 'dev',
    tags: ['react', 'hooks'],
    author: { _id: 'u2', name: 'Grace Hopper', email: 'grace@example.com' },
    upvotes: ['u1'],
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    _id: 'fix-3',
    title: 'MongoDB staging timeout',
    errorMessage: 'Server selection timed out after 30000ms',
    severity: 'low',
    environment: 'staging',
    tags: ['mongodb', 'cors'],
    author: 'raw-user-id-99',
    upvotes: [],
    createdAt: '2026-12-01T10:00:00.000Z',
  },
];

describe('FixCard component', () => {
  it('renders actual data, computes upvotes, hides author email, handles raw author IDs, and escapes XSS safely', () => {
    const xssFix = {
      ...sampleFixes[0],
      title: '<script>alert("xss")</script> Safe Title',
      errorMessage: '<img src=x onerror=alert(1)> Error text',
      author: { _id: 'u1', name: 'Ada Lovelace', email: 'private@example.com' },
    };

    const { container } = render(
      <MemoryRouter>
        <FixCard fix={xssFix} />
      </MemoryRouter>,
    );

    expect(screen.getByText('<script>alert("xss")</script> Safe Title')).toBeInTheDocument();
    expect(screen.getByText('<img src=x onerror=alert(1)> Error text')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.queryByText('private@example.com')).not.toBeInTheDocument();
    expect(screen.getByText('3 upvotes')).toBeInTheDocument();
    expect(screen.getByText('Production')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view fix/i })).toHaveAttribute('href', '/fixes/fix-1');

    render(
      <MemoryRouter>
        <FixCard fix={sampleFixes[2]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Developer')).toBeInTheDocument();
    expect(screen.getByText('0 upvotes')).toBeInTheDocument();
  });
});

describe('ExploreFixes page (mocked fixesApi)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads fixes for normal browsing and supports empty knowledge-base state', async () => {
    fixesApi.fetchFixes.mockResolvedValueOnce([]);
    renderExplore(['/fixes']);

    expect(await screen.findByText('No fixes saved yet')).toBeInTheDocument();
    expect(fixesApi.fetchFixes).toHaveBeenCalledTimes(1);
    expect(fixesApi.searchFixes).not.toHaveBeenCalled();
  });

  it('synchronizes search with URL, restores direct URL query, validates length, and clears back to browse', async () => {
    const user = userEvent.setup();
    fixesApi.fetchFixes.mockResolvedValue(sampleFixes);
    fixesApi.searchFixes.mockResolvedValue([sampleFixes[0]]);

    renderExplore(['/fixes']);
    await screen.findByText('CORS policy error on login API');

    const input = screen.getByRole('searchbox', { name: /search fixes/i });

    // Whitespace-only query should be rejected without calling searchFixes
    await user.type(input, '   ');
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    expect(screen.getByText('Enter a search term.')).toBeInTheDocument();
    expect(fixesApi.searchFixes).not.toHaveBeenCalled();

    // >200 chars query should be rejected without calling searchFixes
    await user.clear(input);
    await user.type(input, 'a'.repeat(201));
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    expect(screen.getByText('Search query must be 200 characters or fewer.')).toBeInTheDocument();
    expect(fixesApi.searchFixes).not.toHaveBeenCalled();

    // Valid search updates URL and calls searchFixes
    await user.clear(input);
    await user.type(input, '  cors policy  ');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(fixesApi.searchFixes).toHaveBeenCalledWith('cors policy', expect.any(Object));
    });
    expect(screen.getByTestId('explore-location')).toHaveTextContent('/fixes?q=cors+policy');
    expect(screen.getByText(/Showing/i)).toBeInTheDocument();

    // Clearing search restores browse mode and removes ?q
    await user.click(screen.getByRole('button', { name: /^clear search$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('explore-location')).toHaveTextContent('/fixes');
    });
    expect(fixesApi.fetchFixes).toHaveBeenCalledTimes(2);
  });

  it('restores query from direct URL, preserves backend relevance order, and shows empty search results', async () => {
    // Relevance order puts fix-3 before fix-2 even though fix-2 is newer and has more upvotes
    fixesApi.searchFixes.mockResolvedValueOnce([sampleFixes[2], sampleFixes[1]]);
    renderExplore(['/fixes?q=react']);

    await waitFor(() => {
      expect(fixesApi.searchFixes).toHaveBeenCalledWith('react', expect.any(Object));
    });
    expect(screen.getByRole('searchbox', { name: /search fixes/i })).toHaveValue('react');

    const headings = await screen.findAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'MongoDB staging timeout',
      'React state stale closure',
    ]);

    // Empty search results state
    fixesApi.searchFixes.mockResolvedValueOnce([]);
    renderExplore(['/fixes?q=unmatchedterm']);
    expect(await screen.findByText('No search results found')).toBeInTheDocument();
  });

  it('supports combined severity, environment, and tag filters plus sorting and reset', async () => {
    const user = userEvent.setup();
    fixesApi.fetchFixes.mockResolvedValue(sampleFixes);

    renderExplore(['/fixes']);
    await screen.findByText('CORS policy error on login API');

    // Default sort is Newest: fix-2 (Dec 8), fix-1 (Dec 5), fix-3 (Dec 1)
    let headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'React state stale closure',
      'CORS policy error on login API',
      'MongoDB staging timeout',
    ]);

    // Sort by Most upvoted: fix-1 (3), fix-2 (1), fix-3 (0)
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'upvotes');
    headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'CORS policy error on login API',
      'React state stale closure',
      'MongoDB staging timeout',
    ]);

    // Sort by Oldest: fix-3, fix-1, fix-2
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'oldest');
    headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'MongoDB staging timeout',
      'CORS policy error on login API',
      'React state stale closure',
    ]);

    // Filter by tag 'cors' -> fix-1 and fix-3
    await user.selectOptions(screen.getByLabelText(/^tag$/i), 'cors');
    expect(screen.queryByText('React state stale closure')).not.toBeInTheDocument();
    expect(screen.getByText('CORS policy error on login API')).toBeInTheDocument();
    expect(screen.getByText('MongoDB staging timeout')).toBeInTheDocument();

    // Combine with severity 'high' -> only fix-1
    await user.selectOptions(screen.getByLabelText(/^severity$/i), 'high');
    expect(screen.queryByText('MongoDB staging timeout')).not.toBeInTheDocument();
    expect(screen.getByText('CORS policy error on login API')).toBeInTheDocument();

    // Combine with environment 'dev' -> 0 matches ("No fixes match your filters")
    await user.selectOptions(screen.getByLabelText(/^environment$/i), 'dev');
    expect(await screen.findByText('No fixes match your filters')).toBeInTheDocument();

    // Reset filters restores all 3 fixes
    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(await screen.findByText('React state stale closure')).toBeInTheDocument();
    expect(screen.getByText('MongoDB staging timeout')).toBeInTheDocument();
  });

  it('ignores stale responses when a newer search completes before an older browse request', async () => {
    const user = userEvent.setup();
    let resolveSlowBrowse;
    fixesApi.fetchFixes.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSlowBrowse = resolve;
        }),
    );
    fixesApi.searchFixes.mockResolvedValueOnce([sampleFixes[1]]);

    renderExplore(['/fixes']);
    expect(screen.getByText('Loading fixes...')).toBeInTheDocument();

    const input = screen.getByRole('searchbox', { name: /search fixes/i });
    await user.type(input, 'react');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(await screen.findByText('React state stale closure')).toBeInTheDocument();

    // Resolve the stale browse response now; it must NOT overwrite the search result
    resolveSlowBrowse([sampleFixes[0], sampleFixes[2]]);
    await waitFor(() => {
      expect(screen.queryByText('CORS policy error on login API')).not.toBeInTheDocument();
    });
    expect(screen.getByText('React state stale closure')).toBeInTheDocument();
  });

  it('displays error state on API failure and recovers on retry', async () => {
    const user = userEvent.setup();
    fixesApi.fetchFixes
      .mockRejectedValueOnce({ status: 500, message: 'Database unavailable.' })
      .mockResolvedValueOnce([sampleFixes[0]]);

    renderExplore(['/fixes']);
    expect(await screen.findByText('Unable to load fixes')).toBeInTheDocument();
    expect(screen.getByText('Database unavailable.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('CORS policy error on login API')).toBeInTheDocument();
  });
});
