import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as fixesApi from '../api/fixesApi';
import CommentSection from '../components/fixes/CommentSection';
import UpvoteButton from '../components/fixes/UpvoteButton';
import { AuthContext } from '../context/authContextInstance';
import FixDetails from '../pages/FixDetails';
import Profile from '../pages/Profile';
import { hasUserUpvoted } from '../utils/fixHelpers';

vi.mock('../api/fixesApi', () => ({
  fetchFixes: vi.fn(),
  fetchFixById: vi.fn(),
  deleteFix: vi.fn(),
  toggleFixUpvote: vi.fn(),
  fetchFixComments: vi.fn(),
  createFixComment: vi.fn(),
}));

const authUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-12-01T10:00:00.000Z',
};

const baseFix = {
  _id: 'fix-1',
  title: 'CORS policy error on login API',
  errorMessage: 'Access to fetch blocked by CORS policy',
  rootCause: 'Missing CORS header',
  solution: 'Enable CORS for frontend origin',
  environment: 'dev',
  severity: 'medium',
  tags: ['cors', 'express'],
  author: { _id: 'user-2', name: 'Grace Hopper' },
  upvotes: ['user-2'],
  createdAt: '2026-12-05T10:00:00.000Z',
};

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="community-location">{`${location.pathname}${location.search}`}</div>;
}

describe('Phase 7 Milestone E — Community Interactions & Profile (mocked APIs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('UpvoteButton component', () => {
    it('derives initial vote state for raw and populated IDs and toggles using server-confirmed response', async () => {
      const user = userEvent.setup();
      expect(hasUserUpvoted({ upvotes: ['user-1'] }, 'user-1')).toBe(true);
      expect(hasUserUpvoted({ upvotes: [{ _id: 'user-1' }] }, 'user-1')).toBe(true);
      expect(hasUserUpvoted({ upvotes: ['user-2'] }, 'user-1')).toBe(false);

      fixesApi.toggleFixUpvote
        .mockResolvedValueOnce({ fixId: 'fix-1', upvoteCount: 5, hasUpvoted: true })
        .mockResolvedValueOnce({ fixId: 'fix-1', upvoteCount: 4, hasUpvoted: false });

      render(
        <UpvoteButton
          fixId="fix-1"
          initialCount={1}
          initialHasUpvoted={false}
          currentUserId="user-1"
        />,
      );

      const btn = screen.getByRole('button', { name: /upvote fix/i });
      expect(btn).toHaveAttribute('aria-pressed', 'false');
      expect(btn).toHaveTextContent('(1)');

      await user.click(btn);
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /remove upvote/i })).toHaveAttribute('aria-pressed', 'true');
      });
      expect(screen.getByRole('button', { name: /remove upvote/i })).toHaveTextContent('(5)');

      await user.click(screen.getByRole('button', { name: /remove upvote/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upvote fix/i })).toHaveAttribute('aria-pressed', 'false');
      });
      expect(screen.getByRole('button', { name: /upvote fix/i })).toHaveTextContent('(4)');
    });

    it('prevents duplicate clicks while pending and preserves state on HTTP error', async () => {
      const user = userEvent.setup();
      let rejectVote;
      fixesApi.toggleFixUpvote.mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectVote = reject;
          }),
      );

      render(
        <UpvoteButton
          fixId="fix-1"
          initialCount={3}
          initialHasUpvoted
          currentUserId="user-1"
        />,
      );

      const btn = screen.getByRole('button', { name: /remove upvote/i });
      await user.click(btn);
      expect(btn).toBeDisabled();
      await user.click(btn);
      expect(fixesApi.toggleFixUpvote).toHaveBeenCalledTimes(1);

      rejectVote({ status: 404, message: 'Fix not found.' });
      expect(await screen.findByText('Fix not found.')).toBeInTheDocument();
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(btn).toHaveTextContent('(3)');
    });

    it('reconciles uncertain network failures via fetchFixById and ignores stale responses after fixId change', async () => {
      const user = userEvent.setup();
      fixesApi.toggleFixUpvote.mockRejectedValueOnce({
        status: 0,
        isNetworkError: true,
        message: 'Network down.',
      });
      fixesApi.fetchFixById
        .mockRejectedValueOnce({ status: 0, isNetworkError: true, message: 'Still offline.' })
        .mockResolvedValueOnce({ ...baseFix, upvotes: ['user-2', 'user-1'] });

      const onFixReconciled = vi.fn();
      const { rerender } = render(
        <UpvoteButton
          fixId="fix-1"
          initialCount={1}
          initialHasUpvoted={false}
          currentUserId="user-1"
          onFixReconciled={onFixReconciled}
        />,
      );

      await user.click(screen.getByRole('button', { name: /upvote fix/i }));
      expect(await screen.findByText('Still offline.')).toBeInTheDocument();
      const refreshBtn = screen.getByRole('button', { name: /refresh vote state/i });
      expect(screen.getByRole('button', { name: /upvote fix/i })).toBeDisabled();

      await user.click(refreshBtn);
      expect(await screen.findByText('Vote state refreshed from server.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /remove upvote/i })).toHaveTextContent('(2)');
      expect(onFixReconciled).toHaveBeenCalledTimes(1);

      // Stale response protection when fixId changes
      let resolveSlowVote;
      fixesApi.toggleFixUpvote.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSlowVote = resolve;
          }),
      );

      await user.click(screen.getByRole('button', { name: /remove upvote/i }));
      rerender(
        <UpvoteButton
          fixId="fix-2"
          initialCount={0}
          initialHasUpvoted={false}
          currentUserId="user-1"
        />,
      );

      resolveSlowVote({ fixId: 'fix-1', upvoteCount: 99, hasUpvoted: true });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /upvote fix/i })).toHaveTextContent('(0)');
      });
    });
  });

  describe('CommentSection & FixDetails resilience', () => {
    it('loads comments chronologically, keeps FixDetails visible when comments fail, and recovers on retry', async () => {
      const user = userEvent.setup();
      fixesApi.fetchFixById.mockResolvedValue(baseFix);
      fixesApi.fetchFixComments
        .mockRejectedValueOnce({ status: 500, message: 'Comments temporarily unavailable.' })
        .mockResolvedValueOnce([
          {
            _id: 'c-1',
            fix: 'fix-1',
            user: { _id: 'u-2', name: 'Grace Hopper' },
            text: 'First comment',
            createdAt: '2026-12-06T10:00:00.000Z',
          },
          {
            _id: 'c-2',
            fix: 'fix-1',
            user: { _id: 'u-3', name: 'Linus Torvalds' },
            text: '<script>alert(1)</script> Second comment',
            createdAt: '2026-12-07T10:00:00.000Z',
          },
        ]);

      const { container } = render(
        <AuthContext.Provider value={{ user: authUser, isAuthenticated: true, isAuthLoading: false }}>
          <MemoryRouter initialEntries={['/fixes/fix-1']}>
            <Routes>
              <Route path="/fixes/:id" element={<FixDetails />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      // Fix details stay visible even while comments failed
      expect(await screen.findByRole('heading', { name: baseFix.title })).toBeInTheDocument();
      expect(await screen.findByText('Comments temporarily unavailable.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /try again/i }));
      expect(await screen.findByText('Comments (2)')).toBeInTheDocument();

      const items = screen.getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('Grace Hopper');
      expect(items[0]).toHaveTextContent('First comment');
      expect(items[1]).toHaveTextContent('Linus Torvalds');
      expect(items[1]).toHaveTextContent('<script>alert(1)</script> Second comment');
      expect(container.querySelector('script')).toBeNull();
    });

    it('validates empty, whitespace, and >1000 char comments, prevents duplicate posts, and preserves text on error', async () => {
      const user = userEvent.setup();
      fixesApi.fetchFixComments.mockResolvedValue([]);

      render(<CommentSection fixId="fix-1" />);
      expect(await screen.findByText('No comments yet')).toBeInTheDocument();

      const textarea = screen.getByLabelText(/add a comment/i);
      const submitBtn = screen.getByRole('button', { name: /post comment/i });

      // Whitespace-only rejected
      await user.type(textarea, '   ');
      await user.click(submitBtn);
      expect(screen.getByText('Comment cannot be empty.')).toBeInTheDocument();
      expect(fixesApi.createFixComment).not.toHaveBeenCalled();

      // >1000 characters rejected
      fireEvent.change(textarea, { target: { value: 'a'.repeat(1001) } });
      expect(screen.getByText('1001 / 1000 characters')).toBeInTheDocument();
      await user.click(submitBtn);
      expect(screen.getByText('Comment must be 1000 characters or fewer.')).toBeInTheDocument();
      expect(fixesApi.createFixComment).not.toHaveBeenCalled();

      // Network failure preserves entered text and offers refresh without auto-retrying POST
      fireEvent.change(textarea, { target: { value: 'Helpful comment' } });
      fixesApi.createFixComment.mockRejectedValueOnce({
        status: 0,
        isNetworkError: true,
        message: 'Network error.',
      });
      await user.click(submitBtn);
      expect(await screen.findByText(/connection lost while posting your comment/i)).toBeInTheDocument();
      expect(textarea).toHaveValue('Helpful comment');
      expect(screen.getByRole('button', { name: /refresh comments/i })).toBeInTheDocument();

      // Successful submit with duplicate-click guard
      let resolvePost;
      fixesApi.createFixComment.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePost = resolve;
          }),
      );
      await user.click(submitBtn);
      expect(submitBtn).toBeDisabled();
      await user.click(submitBtn);
      expect(fixesApi.createFixComment).toHaveBeenCalledTimes(2);
      expect(fixesApi.createFixComment.mock.calls[1]).toEqual(['fix-1', { text: 'Helpful comment' }]);

      resolvePost({
        _id: 'c-new',
        fix: 'fix-1',
        user: { _id: 'user-1', name: 'Ada Lovelace' },
        text: 'Helpful comment',
        createdAt: '2026-12-10T10:00:00.000Z',
      });

      expect(await screen.findByText('Comments (1)')).toBeInTheDocument();
      expect(textarea).toHaveValue('');
    });

    it('ignores stale comments from an older fix when navigating between fixes', async () => {
      let resolveSlowFix1Comments;
      fixesApi.fetchFixComments
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSlowFix1Comments = resolve;
            }),
        )
        .mockResolvedValueOnce([
          {
            _id: 'c-fix2',
            fix: 'fix-2',
            user: { _id: 'u-2', name: 'Grace Hopper' },
            text: 'Comment for fix 2',
            createdAt: '2026-12-10T10:00:00.000Z',
          },
        ]);

      const { rerender } = render(<CommentSection fixId="fix-1" />);
      rerender(<CommentSection fixId="fix-2" />);

      expect(await screen.findByText('Comment for fix 2')).toBeInTheDocument();

      resolveSlowFix1Comments([
        {
          _id: 'c-fix1',
          fix: 'fix-1',
          user: { _id: 'u-1', name: 'Ada' },
          text: 'Stale comment from fix 1',
          createdAt: '2026-12-09T10:00:00.000Z',
        },
      ]);

      await waitFor(() => {
        expect(screen.queryByText('Stale comment from fix 1')).not.toBeInTheDocument();
      });
      expect(screen.getByText('Comment for fix 2')).toBeInTheDocument();
    });
  });

  describe('Profile page', () => {
    it('displays authenticated user info, accurate contribution stats, and handles logout & errors', async () => {
      const user = userEvent.setup();
      const logoutMock = vi.fn();

      fixesApi.fetchFixes
        .mockRejectedValueOnce({ status: 500, message: 'Contribution stats failed.' })
        .mockResolvedValueOnce([
          { ...baseFix, _id: 'f1', author: { _id: 'user-1', name: 'Ada Lovelace' }, upvotes: ['u2', 'u3'] },
          { ...baseFix, _id: 'f2', author: 'user-1', upvotes: ['u2'] },
          { ...baseFix, _id: 'f3', author: { _id: 'user-2', name: 'Grace Hopper' }, upvotes: ['u1', 'u3', 'u4'] },
        ]);

      render(
        <AuthContext.Provider value={{ user: authUser, isAuthenticated: true, isAuthLoading: false, logout: logoutMock }}>
          <MemoryRouter initialEntries={['/profile']}>
            <LocationDisplay />
            <Routes>
              <Route path="/profile" element={<Profile />} />
              <Route path="/my-fixes" element={<div>My Fixes View</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      // Profile identity remains visible even when contribution loading fails
      expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
      expect(screen.getAllByText('ada@example.com').length).toBeGreaterThan(0);
      expect(await screen.findByText('Contribution stats failed.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /try again/i }));

      // Authored count = 2 (user-1 populated + raw), Received upvotes = 3 (not including Grace's 3)
      expect(await screen.findByText('Authored Fixes')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /logout/i }));
      expect(logoutMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('link', { name: /my fixes/i }));
      expect(await screen.findByText('My Fixes View')).toBeInTheDocument();
    });
  });
});
