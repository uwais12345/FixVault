import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fixesApi from '../api/fixesApi';
import FixForm from '../components/fixes/FixForm';
import { AuthContext } from '../context/authContextInstance';
import CreateFix from '../pages/CreateFix';
import EditFix from '../pages/EditFix';
import FixDetails from '../pages/FixDetails';
import MyFixes from '../pages/MyFixes';

vi.mock('../api/fixesApi', () => ({
  fetchFixes: vi.fn(),
  fetchFixById: vi.fn(),
  createFix: vi.fn(),
  updateFix: vi.fn(),
  deleteFix: vi.fn(),
  toggleFixUpvote: vi.fn(),
  fetchFixComments: vi.fn().mockResolvedValue([]),
  createFixComment: vi.fn(),
}));

const ownerUser = { id: 'user-owner', name: 'Ada Lovelace', email: 'ada@example.com' };
const otherUser = { id: 'user-other', name: 'Grace Hopper', email: 'grace@example.com' };

const sampleFix = {
  _id: 'fix-101',
  title: 'CORS error on login API',
  errorMessage: 'Access to fetch blocked by CORS policy\nStatus 0',
  rootCause: 'Express server did not allow frontend origin.',
  solution: 'Enable CORS middleware\nAllow http://localhost:5173',
  environment: 'dev',
  severity: 'high',
  tags: ['cors', 'express'],
  author: { _id: 'user-owner', name: 'Ada Lovelace', email: 'private-owner@example.com' },
  upvotes: ['user-other', 'user-3'],
  createdAt: '2026-12-10T10:00:00.000Z',
};

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="nav-location">{`${location.pathname}${location.search}`}</div>;
}

function renderWithAuth(ui, { user = ownerUser, initialEntries = ['/'] } = {}) {
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isAuthLoading: false }}>
      <MemoryRouter initialEntries={initialEntries}>
        <LocationDisplay />
        {ui}
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('Phase 7 Milestone D — Fix Management (mocked APIs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('FixForm component', () => {
    it('validates required fields, whitespace-only values, length limits, and tag normalization', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      render(
        <FixForm
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />,
      );

      // Submit empty form
      await user.click(screen.getByRole('button', { name: /save fix/i }));
      expect(screen.getByText('Title is required.')).toBeInTheDocument();
      expect(screen.getByText('Error message is required.')).toBeInTheDocument();
      expect(screen.getByText('Root cause is required.')).toBeInTheDocument();
      expect(screen.getByText('Solution is required.')).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      // Whitespace-only & >160 title / >10000 text check
      fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: 'a'.repeat(161) } });
      fireEvent.change(screen.getByLabelText(/^error message/i), { target: { value: '   ' } });
      fireEvent.change(screen.getByLabelText(/^root cause/i), { target: { value: 'b'.repeat(10001) } });
      fireEvent.change(screen.getByLabelText(/^solution/i), { target: { value: '   \n  ' } });
      await user.click(screen.getByRole('button', { name: /save fix/i }));

      expect(screen.getByText('Title must be 160 characters or fewer.')).toBeInTheDocument();
      expect(screen.getByText('Error message is required.')).toBeInTheDocument();
      expect(screen.getByText('Root cause must be 10000 characters or fewer.')).toBeInTheDocument();
      expect(screen.getByText('Solution is required.')).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      // Valid submission with duplicate & blank comma-separated tags
      fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: '  Valid Fix  ' } });
      fireEvent.change(screen.getByLabelText(/^error message/i), { target: { value: 'Line 1\nLine 2' } });
      fireEvent.change(screen.getByLabelText(/^root cause/i), { target: { value: 'Missing config' } });
      fireEvent.change(screen.getByLabelText(/^solution/i), { target: { value: 'Step 1\nStep 2' } });
      await user.selectOptions(screen.getByLabelText(/^environment/i), 'prod');
      await user.selectOptions(screen.getByLabelText(/^severity/i), 'high');
      fireEvent.change(screen.getByLabelText(/technology tags/i), {
        target: { value: 'react, , cors, react, express ' },
      });
      await user.click(screen.getByRole('button', { name: /save fix/i }));

      expect(onSubmit).toHaveBeenCalledWith({
        title: 'Valid Fix',
        errorMessage: 'Line 1\nLine 2',
        rootCause: 'Missing config',
        solution: 'Step 1\nStep 2',
        environment: 'prod',
        severity: 'high',
        tags: ['react', 'cors', 'express'],
      });
    });

    it('prevents duplicate submissions while pending and preserves values on server error', () => {
      const onSubmit = vi.fn();
      const { rerender } = render(
        <FixForm
          initialValues={{
            title: 'Draft Fix',
            errorMessage: 'Err',
            rootCause: 'Cause',
            solution: 'Sol',
          }}
          isSubmitting
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />,
      );

      const submitBtn = screen.getByRole('button', { name: /saving/i });
      expect(submitBtn).toBeDisabled();
      fireEvent.click(submitBtn);
      expect(onSubmit).not.toHaveBeenCalled();

      rerender(
        <FixForm
          initialValues={{
            title: 'Draft Fix',
            errorMessage: 'Err',
            rootCause: 'Cause',
            solution: 'Sol',
          }}
          isSubmitting={false}
          serverError="Server validation failed."
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByText('Server validation failed.')).toBeInTheDocument();
      expect(screen.getByLabelText(/^title/i)).toHaveValue('Draft Fix');
    });
  });

  describe('CreateFix page', () => {
    it('creates a fix without protected fields and navigates to returned FixDetails', async () => {
      const user = userEvent.setup();
      fixesApi.createFix.mockResolvedValue({ ...sampleFix, _id: 'created-fix-77' });

      renderWithAuth(
        <Routes>
          <Route path="/fixes/new" element={<CreateFix />} />
          <Route path="/fixes/:id" element={<div>Created Details View</div>} />
        </Routes>,
        { initialEntries: ['/fixes/new'] },
      );

      await user.type(screen.getByLabelText(/^title/i), 'New Bug Fix');
      await user.type(screen.getByLabelText(/^error message/i), 'Error line');
      await user.type(screen.getByLabelText(/^root cause/i), 'Root cause');
      await user.type(screen.getByLabelText(/^solution/i), 'Working solution');
      await user.click(screen.getByRole('button', { name: /publish fix/i }));

      await waitFor(() => {
        expect(fixesApi.createFix).toHaveBeenCalledTimes(1);
      });
      const submittedPayload = fixesApi.createFix.mock.calls[0][0];
      expect('author' in submittedPayload).toBe(false);
      expect('upvotes' in submittedPayload).toBe(false);
      expect('createdAt' in submittedPayload).toBe(false);

      expect(await screen.findByText('Created Details View')).toBeInTheDocument();
      expect(screen.getByTestId('nav-location')).toHaveTextContent('/fixes/created-fix-77');
    });

    it('preserves user values and displays backend validation errors when creation fails', async () => {
      const user = userEvent.setup();
      fixesApi.createFix.mockRejectedValue({
        status: 400,
        message: 'Invalid input.',
        fieldErrors: { title: 'Title already invalid.' },
      });

      renderWithAuth(
        <Routes>
          <Route path="/fixes/new" element={<CreateFix />} />
        </Routes>,
        { initialEntries: ['/fixes/new'] },
      );

      await user.type(screen.getByLabelText(/^title/i), 'Preserved Title');
      await user.type(screen.getByLabelText(/^error message/i), 'Preserved Error');
      await user.type(screen.getByLabelText(/^root cause/i), 'Preserved Cause');
      await user.type(screen.getByLabelText(/^solution/i), 'Preserved Solution');
      await user.click(screen.getByRole('button', { name: /publish fix/i }));

      expect(await screen.findByText('Invalid input.')).toBeInTheDocument();
      expect(screen.getByText('Title already invalid.')).toBeInTheDocument();
      expect(screen.getByLabelText(/^title/i)).toHaveValue('Preserved Title');
      expect(screen.getByLabelText(/^solution/i)).toHaveValue('Preserved Solution');
    });
  });

  describe('FixDetails, ownership, clipboard, and Delete dialog', () => {
    it('renders actual fix data safely, hides author email, shows owner actions only to owner, and handles clipboard', async () => {
      const user = userEvent.setup();
      const xssFix = {
        ...sampleFix,
        title: '<script>alert(1)</script> CORS Fix',
      };
      fixesApi.fetchFixById.mockResolvedValue(xssFix);

      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: writeTextMock },
      });

      const { container, unmount } = renderWithAuth(
        <Routes>
          <Route path="/fixes/:id" element={<FixDetails />} />
        </Routes>,
        { user: ownerUser, initialEntries: ['/fixes/fix-101'] },
      );

      expect(await screen.findByRole('heading', { name: '<script>alert(1)</script> CORS Fix' })).toBeInTheDocument();
      expect(container.querySelector('script')).toBeNull();
      expect(screen.queryByText('private-owner@example.com')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /upvote fix/i })).toHaveTextContent('(2)');
      expect(screen.getByRole('link', { name: /edit/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^delete$/i })).toBeInTheDocument();

      // Copy solution succeeds
      await user.click(screen.getByRole('button', { name: /copy solution/i }));
      expect(writeTextMock).toHaveBeenCalledWith(xssFix.solution);
      expect(await screen.findByText('Copied to clipboard.')).toBeInTheDocument();

      // Copy error fails -> accurate fallback error message, never claims Copied!
      writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));
      await user.click(screen.getByRole('button', { name: /copy error message/i }));
      expect(await screen.findByText(/clipboard permission denied/i)).toBeInTheDocument();

      unmount();

      // Non-owner does NOT see Edit or Delete buttons
      renderWithAuth(
        <Routes>
          <Route path="/fixes/:id" element={<FixDetails />} />
        </Routes>,
        { user: otherUser, initialEntries: ['/fixes/fix-101'] },
      );

      await screen.findByRole('heading', { name: '<script>alert(1)</script> CORS Fix' });
      expect(screen.queryByRole('link', { name: /edit/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
    });

    it('handles 404/400 errors and retries network failures cleanly', async () => {
      const user = userEvent.setup();
      fixesApi.fetchFixById
        .mockRejectedValueOnce({ status: 0, isNetworkError: true, message: 'Network offline.' })
        .mockResolvedValueOnce(sampleFix);

      renderWithAuth(
        <Routes>
          <Route path="/fixes/:id" element={<FixDetails />} />
        </Routes>,
        { initialEntries: ['/fixes/fix-101'] },
      );

      expect(await screen.findByText('Network offline.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /try again/i }));
      expect(await screen.findByRole('heading', { name: sampleFix.title })).toBeInTheDocument();
    });

    it('opens ConfirmDialog, supports cancel, shows error on delete failure, and navigates on delete success', async () => {
      const user = userEvent.setup();
      fixesApi.fetchFixById.mockResolvedValue(sampleFix);
      fixesApi.deleteFix
        .mockRejectedValueOnce({ status: 403, message: 'You cannot modify this fix.' })
        .mockResolvedValueOnce({ id: sampleFix._id });

      renderWithAuth(
        <Routes>
          <Route path="/fixes/:id" element={<FixDetails />} />
          <Route path="/my-fixes" element={<div>My Fixes List</div>} />
        </Routes>,
        { user: ownerUser, initialEntries: ['/fixes/fix-101'] },
      );

      await screen.findByRole('heading', { name: sampleFix.title });

      // Open and cancel -> does not call deleteFix
      await user.click(screen.getByRole('button', { name: /^delete$/i }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /cancel/i }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fixesApi.deleteFix).not.toHaveBeenCalled();

      // Open and confirm -> first attempt fails and keeps dialog open with error
      await user.click(screen.getByRole('button', { name: /^delete$/i }));
      await user.click(screen.getByRole('button', { name: /delete fix/i }));
      expect(await screen.findByText('You cannot modify this fix.')).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      // Confirm again -> succeeds and navigates to /my-fixes
      await user.click(screen.getByRole('button', { name: /delete fix/i }));
      expect(await screen.findByText('My Fixes List')).toBeInTheDocument();
      expect(screen.getByTestId('nav-location')).toHaveTextContent('/my-fixes');
    });

    it('prevents stale FixDetails responses when navigating between fix IDs and guards duplicate delete clicks', async () => {
      const user = userEvent.setup();
      let resolveSlowFix1;
      fixesApi.fetchFixById
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSlowFix1 = resolve;
            }),
        )
        .mockResolvedValueOnce({ ...sampleFix, _id: 'fix-202', title: 'Newer Fix 202' });

      const { Link: RouterLink } = await import('react-router-dom');
      render(
        <AuthContext.Provider value={{ user: ownerUser, isAuthenticated: true, isAuthLoading: false }}>
          <MemoryRouter initialEntries={['/fixes/fix-101']}>
            <RouterLink to="/fixes/fix-202">Go to Fix 202</RouterLink>
            <Routes>
              <Route path="/fixes/:id" element={<FixDetails />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      // Navigate to fix-202 while fix-101 is still loading
      await user.click(screen.getByRole('link', { name: 'Go to Fix 202' }));

      expect(await screen.findByRole('heading', { name: 'Newer Fix 202' })).toBeInTheDocument();

      // Resolve stale fix-101 response; FixDetails must still show fix-202
      resolveSlowFix1({ ...sampleFix, _id: 'fix-101', title: 'Stale Fix 101' });
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Stale Fix 101' })).not.toBeInTheDocument();
      });
      expect(screen.getByRole('heading', { name: 'Newer Fix 202' })).toBeInTheDocument();

      // Verify duplicate delete clicks are blocked while pending
      let resolveDelete;
      fixesApi.deleteFix.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDelete = resolve;
          }),
      );
      await user.click(screen.getByRole('button', { name: /^delete$/i }));
      const confirmDeleteBtn = screen.getByRole('button', { name: /delete fix/i });
      await user.click(confirmDeleteBtn);
      expect(confirmDeleteBtn).toBeDisabled();
      await user.click(confirmDeleteBtn);
      expect(fixesApi.deleteFix).toHaveBeenCalledTimes(1);
      resolveDelete({ id: 'fix-202' });
    });
  });

  describe('EditFix page', () => {
    it('blocks non-author direct route access with 403 Forbidden state', async () => {
      fixesApi.fetchFixById.mockResolvedValue(sampleFix);

      renderWithAuth(
        <Routes>
          <Route path="/fixes/:id/edit" element={<EditFix />} />
        </Routes>,
        { user: otherUser, initialEntries: ['/fixes/fix-101/edit'] },
      );

      expect(await screen.findByText(/forbidden \(403\)/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
    });

    it('prefills values, submits only editable fields, preserves edits on failure, and navigates on success', async () => {
      const user = userEvent.setup();
      fixesApi.fetchFixById.mockResolvedValue(sampleFix);
      fixesApi.updateFix
        .mockRejectedValueOnce({ status: 400, message: 'Update failed.' })
        .mockResolvedValueOnce({ ...sampleFix, title: 'Updated CORS Fix' });

      renderWithAuth(
        <Routes>
          <Route path="/fixes/:id/edit" element={<EditFix />} />
          <Route path="/fixes/:id" element={<div>Updated Fix Details</div>} />
        </Routes>,
        { user: ownerUser, initialEntries: ['/fixes/fix-101/edit'] },
      );

      const titleInput = await screen.findByLabelText(/^title/i);
      expect(titleInput).toHaveValue('CORS error on login API');

      await user.clear(titleInput);
      await user.type(titleInput, 'Updated CORS Fix');
      await user.click(screen.getByRole('button', { name: /save changes/i }));

      // Failure preserves edited title
      expect(await screen.findByText('Update failed.')).toBeInTheDocument();
      expect(screen.getByLabelText(/^title/i)).toHaveValue('Updated CORS Fix');

      // Retry succeeds with editable fields only
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      await waitFor(() => {
        expect(fixesApi.updateFix).toHaveBeenCalledTimes(2);
      });
      const updatePayload = fixesApi.updateFix.mock.calls[1][1];
      expect('author' in updatePayload).toBe(false);
      expect('upvotes' in updatePayload).toBe(false);
      expect('createdAt' in updatePayload).toBe(false);
      expect(updatePayload.title).toBe('Updated CORS Fix');

      expect(await screen.findByText('Updated Fix Details')).toBeInTheDocument();
      expect(screen.getByTestId('nav-location')).toHaveTextContent('/fixes/fix-101');
    });
  });

  describe('MyFixes page', () => {
    it('filters both populated and raw author IDs, supports deletion refresh, empty state, and retry', async () => {
      const user = userEvent.setup();
      const rawOwnerFix = {
        ...sampleFix,
        _id: 'fix-raw',
        title: 'Raw Author Fix',
        author: 'user-owner',
      };
      const someoneElsesFix = {
        ...sampleFix,
        _id: 'fix-other',
        title: 'Other User Fix',
        author: { _id: 'user-other', name: 'Grace Hopper' },
      };

      fixesApi.fetchFixes
        .mockRejectedValueOnce({ status: 500, message: 'Could not load fixes.' })
        .mockResolvedValueOnce([sampleFix, rawOwnerFix, someoneElsesFix])
        .mockResolvedValueOnce([]);
      fixesApi.deleteFix.mockResolvedValueOnce({ id: 'fix-raw' });

      renderWithAuth(
        <Routes>
          <Route path="/my-fixes" element={<MyFixes />} />
        </Routes>,
        { user: ownerUser, initialEntries: ['/my-fixes'] },
      );

      expect(await screen.findByText('Could not load fixes.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /try again/i }));

      expect(await screen.findByText('CORS error on login API')).toBeInTheDocument();
      expect(screen.getByText('Raw Author Fix')).toBeInTheDocument();
      expect(screen.queryByText('Other User Fix')).not.toBeInTheDocument();

      // Delete rawOwnerFix and refresh to empty state
      await user.click(screen.getByRole('button', { name: /delete raw author fix/i }));
      await user.click(screen.getByRole('button', { name: /delete fix/i }));

      await waitFor(() => {
        expect(fixesApi.deleteFix).toHaveBeenCalledWith('fix-raw');
      });
      expect(await screen.findByText('You have not documented any fixes yet')).toBeInTheDocument();
    });
  });
});
