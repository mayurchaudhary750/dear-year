'use client';

import * as React from 'react';
import { ApiClientError, setUnauthenticatedListener } from '@/lib/api-client';
import { authApi, type AuthUser } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
  error: ApiClientError | Error | null;
  refreshUser: (force?: boolean) => Promise<AuthUser | null>;
  clearAuth: () => void;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [status, setStatus] = React.useState<AuthContextValue['status']>('loading');
  const [error, setError] = React.useState<ApiClientError | Error | null>(null);

  const refreshUser = React.useCallback(async (force = false): Promise<AuthUser | null> => {
    setError(null);
    // Avoid unauthenticated /auth/me & /auth/refresh 401 noise on public pages when no session CSRF cookie exists.
    const hasSessionHint =
      typeof document !== 'undefined' && /(?:^|;\s*)lt_csrf=/.test(document.cookie);
    if (!force && !hasSessionHint) {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
    try {
      const me = await authApi.me();
      setUser(me);
      setStatus('authenticated');
      return me;
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setUser(null);
        setStatus('unauthenticated');
        return null;
      }
      setUser(null);
      setError(err instanceof Error ? err : new Error('Unable to verify session.'));
      setStatus('error');
      return null;
    }
  }, []);

  const clearAuth = React.useCallback(() => {
    setUser(null);
    setError(null);
    setStatus('unauthenticated');
  }, []);

  React.useEffect(() => {
    setUnauthenticatedListener(clearAuth);
    return () => setUnauthenticatedListener(null);
  }, [clearAuth]);

  React.useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = React.useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  const value = React.useMemo<AuthContextValue>(
    () => ({ user, status, error, refreshUser, clearAuth, logout }),
    [user, status, error, refreshUser, clearAuth, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
