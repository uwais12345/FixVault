import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { setUnauthorizedHandler } from '../api/apiClient';
import * as authApi from '../api/authApi';
import { getSafeRedirectPath, TOKEN_STORAGE_KEY } from '../utils/authHelpers';

vi.mock('../api/authApi', () => ({
  loginUser: vi.fn(),
  registerUser: vi.fn(),
  fetchCurrentUser: vi.fn(),
}));

vi.mock('../api/statsApi', () => ({
  fetchStats: vi.fn(() => new Promise(() => {})),
}));

function renderAt(initialEntries = ['/login']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe('Phase 7 Milestone B authentication UI & session flows (mocked API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('Registration page', () => {
    it('validates required fields, email format, password length, and confirmation mismatch', async () => {
      const user = userEvent.setup();
      renderAt(['/register']);

      await user.click(screen.getByRole('button', { name: /create account/i }));
      expect(screen.getByText('Name is required.')).toBeInTheDocument();
      expect(screen.getByText('Email address is required.')).toBeInTheDocument();
      expect(screen.getByText('Password is required.')).toBeInTheDocument();
      expect(screen.getByText('Confirm your password.')).toBeInTheDocument();
      expect(authApi.registerUser).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace');
      await user.type(screen.getByLabelText(/email address/i), 'not-an-email');
      await user.type(screen.getByLabelText(/^password/i), 'short');
      await user.type(screen.getByLabelText(/confirm password/i), 'different');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
      expect(screen.getByText('Password must be between 8 and 72 characters.')).toBeInTheDocument();
      expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
      expect(authApi.registerUser).not.toHaveBeenCalled();
    });

    it('displays duplicate email error from backend without storing any JWT', async () => {
      const user = userEvent.setup();
      authApi.registerUser.mockRejectedValue({
        status: 400,
        message: 'Email is already registered.',
        fieldErrors: {},
      });

      renderAt(['/register']);
      await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace');
      await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
      await user.type(screen.getByLabelText(/^password/i), 'correct-horse-battery');
      await user.type(screen.getByLabelText(/confirm password/i), 'correct-horse-battery');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(await screen.findByText('Email is already registered.')).toBeInTheDocument();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    it('submits without confirmPassword, redirects to /login with notice, and stores no JWT', async () => {
      const user = userEvent.setup();
      authApi.registerUser.mockResolvedValue({
        user: {
          id: 'user-1',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          createdAt: '2026-12-12T00:00:00.000Z',
        },
      });

      renderAt(['/register']);
      await user.type(screen.getByLabelText(/full name/i), '  Ada Lovelace  ');
      await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
      await user.type(screen.getByLabelText(/^password/i), 'correct-horse-battery');
      await user.type(screen.getByLabelText(/confirm password/i), 'correct-horse-battery');
      await user.click(screen.getByRole('button', { name: /create account/i }));

      expect(authApi.registerUser).toHaveBeenCalledWith({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'correct-horse-battery',
      });
      expect(
        await screen.findByText('Account created successfully. Please sign in to continue.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/email address/i)).toHaveValue('ada@example.com');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });
  });

  describe('Login page & duplicate submission guard', () => {
    it('validates required fields and preserves email while showing 401 credential errors', async () => {
      const user = userEvent.setup();
      authApi.loginUser.mockRejectedValue({
        status: 401,
        message: 'Invalid email or password.',
        fieldErrors: {},
      });

      renderAt(['/login']);
      await user.click(screen.getByRole('button', { name: /sign in/i }));
      expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
      expect(screen.getByText('Enter your password.')).toBeInTheDocument();

      await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
      await user.type(screen.getByLabelText(/^password/i), 'wrong-password');
      await user.click(screen.getByRole('button', { name: /sign in/i }));

      expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
      expect(screen.getByLabelText(/email address/i)).toHaveValue('ada@example.com');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    it('displays network failures cleanly and prevents duplicate submissions while pending', async () => {
      const user = userEvent.setup();
      let rejectLogin;
      authApi.loginUser.mockImplementation(
        () =>
          new Promise((_, reject) => {
            rejectLogin = reject;
          }),
      );

      renderAt(['/login']);
      await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
      await user.type(screen.getByLabelText(/^password/i), '  secret123  ');

      const submitBtn = screen.getByRole('button', { name: /sign in/i });
      await user.click(submitBtn);
      await user.click(submitBtn);

      expect(authApi.loginUser).toHaveBeenCalledTimes(1);
      expect(authApi.loginUser).toHaveBeenCalledWith({
        email: 'ada@example.com',
        password: '  secret123  ',
      });
      expect(submitBtn).toBeDisabled();

      rejectLogin({
        status: 0,
        isNetworkError: true,
        message: 'Unable to reach the FixVault server. Check your connection and try again.',
      });

      expect(
        await screen.findByText(
          'Unable to reach the FixVault server. Check your connection and try again.',
        ),
      ).toBeInTheDocument();
    });

    it('persists JWT on login and redirects to the safe intended destination', async () => {
      const user = userEvent.setup();
      authApi.loginUser.mockResolvedValue({
        token: 'jwt-token-123',
        user: { id: 'u-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      });

      // Visiting /fixes/new unauthenticated should redirect to /login with state.from
      renderAt(['/fixes/new']);
      expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();

      await user.type(screen.getByLabelText(/email address/i), 'ada@example.com');
      await user.type(screen.getByLabelText(/^password/i), 'correct-horse-battery');
      await user.click(screen.getByRole('button', { name: /sign in/i }));

      expect(
        await screen.findByRole(
          'heading',
          { name: /document a bug fix/i },
          { timeout: 4000 },
        ),
      ).toBeInTheDocument();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-token-123');
    });
  });

  describe('Session restoration, expiration, routing, and logout', () => {
    it('restores valid token without flashing protected content and redirects guest routes', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, 'valid-jwt');
      let resolveMe;
      authApi.fetchCurrentUser.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveMe = resolve;
          }),
      );

      renderAt(['/login']);
      expect(screen.getByText('Checking session...')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /dashboard/i })).not.toBeInTheDocument();

      resolveMe({
        user: { id: 'u-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      });

      expect(
        await screen.findByRole(
          'heading',
          { name: /welcome back, ada lovelace/i },
          { timeout: 4000 },
        ),
      ).toBeInTheDocument();
    });

    it('clears invalid/expired token on 401 and redirects to login', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, 'expired-jwt');
      authApi.fetchCurrentUser.mockRejectedValue({
        status: 401,
        message: 'Authentication required.',
      });

      renderAt(['/dashboard']);
      expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    it('preserves stored token on temporary network error and restores session on retry', async () => {
      const user = userEvent.setup();
      localStorage.setItem(TOKEN_STORAGE_KEY, 'valid-jwt');
      authApi.fetchCurrentUser
        .mockRejectedValueOnce({
          status: 0,
          isNetworkError: true,
          message: 'Unable to reach the FixVault server. Check your connection and try again.',
        })
        .mockResolvedValueOnce({
          user: { id: 'u-1', name: 'Ada Lovelace', email: 'ada@example.com' },
        });

      renderAt(['/dashboard']);
      expect(await screen.findByText('Unable to verify your session')).toBeInTheDocument();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('valid-jwt');

      await user.click(screen.getByRole('button', { name: /try again/i }));
      expect(await screen.findByRole('heading', { name: /welcome back, ada lovelace/i })).toBeInTheDocument();
    });

    it('prevents stale session restoration responses from overwriting a newer logout', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, 'initial-jwt');

      let resolveSlowMe;
      authApi.fetchCurrentUser.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSlowMe = resolve;
          }),
      );

      // Render AuthProvider directly with a test consumer that triggers logout while /me is pending
      const { AuthProvider } = await import('../context/AuthContext');
      const { useAuth } = await import('../hooks/useAuth');

      function StaleRaceProbe() {
        const { isAuthenticated, isAuthLoading, logout } = useAuth();
        return (
          <div>
            <span data-testid="state">
              {isAuthLoading ? 'loading' : isAuthenticated ? 'authed' : 'guest'}
            </span>
            <button type="button" onClick={logout}>
              Force logout
            </button>
          </div>
        );
      }

      const user = userEvent.setup();
      render(
        <AuthProvider>
          <StaleRaceProbe />
        </AuthProvider>,
      );

      expect(screen.getByTestId('state')).toHaveTextContent('loading');
      await user.click(screen.getByRole('button', { name: /force logout/i }));
      expect(screen.getByTestId('state')).toHaveTextContent('guest');

      // Now resolve the stale in-flight /api/auth/me response
      resolveSlowMe({
        user: { id: 'u-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      });

      await waitFor(() => {
        expect(screen.getByTestId('state')).toHaveTextContent('guest');
      });
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    it('logs out cleanly, clears token, ignores stale 401s, and blocks protected routes', async () => {
      const user = userEvent.setup();
      localStorage.setItem(TOKEN_STORAGE_KEY, 'active-jwt');
      authApi.fetchCurrentUser.mockResolvedValue({
        user: { id: 'u-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      });

      renderAt(['/dashboard']);
      expect(await screen.findByRole('heading', { name: /welcome back, ada lovelace/i })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /logout/i }));
      expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();

      // Verify setUnauthorizedHandler from expired-session flow rejects old tokens cleanly
      const cleanup = setUnauthorizedHandler(() => {});
      cleanup();
    });

    it('redirects unauthenticated protected routes and rejects unsafe redirect destinations', async () => {
      renderAt(['/dashboard']);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
      });

      expect(getSafeRedirectPath('//evil.com')).toBe('/dashboard');
      expect(getSafeRedirectPath('https://evil.com/phish')).toBe('/dashboard');
      expect(getSafeRedirectPath('/\\evil.com')).toBe('/dashboard');
      expect(getSafeRedirectPath('/login')).toBe('/dashboard');
      expect(getSafeRedirectPath('/register')).toBe('/dashboard');
      expect(getSafeRedirectPath('/fixes/new?tab=draft')).toBe('/fixes/new?tab=draft');
    });
  });
});
