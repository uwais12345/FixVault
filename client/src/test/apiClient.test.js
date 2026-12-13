import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient, { setUnauthorizedHandler } from '../api/apiClient';
import { TOKEN_STORAGE_KEY } from '../utils/authHelpers';

describe('apiClient interceptors (mocked Axios adapter)', () => {
  const originalAdapter = apiClient.defaults.adapter;

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    localStorage.clear();
  });

  it('attaches Bearer token for protected endpoints but omits it for login and register', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'stored-jwt-token');
    const seenHeaders = [];

    apiClient.defaults.adapter = async (config) => {
      seenHeaders.push({ url: config.url, auth: config.headers?.Authorization });
      return {
        data: { success: true, data: {} },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await apiClient.post('/auth/login', { email: 'a@b.com', password: 'secret' });
    await apiClient.post('/auth/register', { name: 'A', email: 'a@b.com', password: 'secret' });
    await apiClient.get('/auth/me');

    expect(seenHeaders[0].auth).toBeUndefined();
    expect(seenHeaders[1].auth).toBeUndefined();
    expect(seenHeaders[2].auth).toBe('Bearer stored-jwt-token');
  });

  it('does not trigger unauthorizedHandler on login 401 credential failure', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'active-token');
    const onUnauthorized = vi.fn();
    const cleanup = setUnauthorizedHandler(onUnauthorized);

    apiClient.defaults.adapter = async (config) => {
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        status: 401,
        data: { success: false, message: 'Invalid email or password.' },
      };
      throw error;
    };

    await expect(
      apiClient.post('/auth/login', { email: 'a@b.com', password: 'wrong' }),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password.',
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
    cleanup();
  });

  it('triggers unauthorizedHandler only when failing 401 token matches current stored token', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'old-token');
    const onUnauthorized = vi.fn();
    const cleanup = setUnauthorizedHandler(onUnauthorized);

    apiClient.defaults.adapter = async (config) => {
      // Simulate user switching to a newer session before the old request's 401 returns
      localStorage.setItem(TOKEN_STORAGE_KEY, 'newer-token');
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        status: 401,
        data: { success: false, message: 'Authentication required.' },
      };
      throw error;
    };

    await expect(apiClient.get('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();

    // Now test matching active token triggers unauthorizedHandler
    apiClient.defaults.adapter = async (config) => {
      const error = new Error('Unauthorized');
      error.config = config;
      error.response = {
        status: 401,
        data: { success: false, message: 'Authentication required.' },
      };
      throw error;
    };

    await expect(apiClient.get('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledWith('newer-token');
    cleanup();
  });

  it('normalizes network failures cleanly without HTTP status', async () => {
    apiClient.defaults.adapter = async (config) => {
      const error = new Error('Network Error');
      error.config = config;
      throw error;
    };

    await expect(apiClient.get('/auth/me')).rejects.toMatchObject({
      status: 0,
      isNetworkError: true,
    });
  });
});
