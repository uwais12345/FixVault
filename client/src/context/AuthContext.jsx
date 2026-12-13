import { useCallback, useEffect, useRef, useState } from 'react';
import { setUnauthorizedHandler } from '../api/apiClient';
import { fetchCurrentUser, loginUser, registerUser } from '../api/authApi';
import { TOKEN_STORAGE_KEY } from '../utils/authHelpers';
import { AuthContext } from './authContextInstance';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)),
  );
  const [sessionError, setSessionError] = useState(null);

  const authEpochRef = useRef(0);
  const tokenRef = useRef(token);
  const restoreAbortRef = useRef(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  const clearSession = useCallback(() => {
    authEpochRef.current += 1;
    restoreAbortRef.current?.abort();
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setSessionError(null);
    setIsAuthLoading(false);
  }, []);

  const restoreSession = useCallback(async (storedToken) => {
    if (!storedToken) {
      setUser(null);
      setSessionError(null);
      setIsAuthLoading(false);
      return;
    }

    const epoch = ++authEpochRef.current;
    restoreAbortRef.current?.abort();
    const controller = new AbortController();
    restoreAbortRef.current = controller;

    setIsAuthLoading(true);
    setSessionError(null);

    try {
      const data = await fetchCurrentUser({ signal: controller.signal });
      if (epoch !== authEpochRef.current) return;
      setUser(data.user);
      setSessionError(null);
      setIsAuthLoading(false);
    } catch (error) {
      if (error?.isCanceled || epoch !== authEpochRef.current) return;

      if (error?.status === 401) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        tokenRef.current = null;
        setToken(null);
        setUser(null);
        setSessionError(null);
      } else {
        setUser(null);
        setSessionError(
          error?.message || 'Unable to verify your session right now.',
        );
      }
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    restoreSession(initialToken);

    return () => {
      restoreAbortRef.current?.abort();
    };
  }, [restoreSession]);

  useEffect(() => {
    const cleanup = setUnauthorizedHandler((failedToken) => {
      if (failedToken && failedToken === tokenRef.current) {
        clearSession();
      }
    });
    return cleanup;
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    authEpochRef.current += 1;
    restoreAbortRef.current?.abort();
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    tokenRef.current = data.token;
    setToken(data.token);
    setUser(data.user);
    setSessionError(null);
    setIsAuthLoading(false);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const retrySessionRestore = useCallback(() => {
    const currentToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    restoreSession(currentToken);
  }, [restoreSession]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user),
    isAuthLoading,
    sessionError,
    login,
    register,
    logout,
    retrySessionRestore,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
