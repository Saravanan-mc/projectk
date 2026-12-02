import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  api,
  getStoredSession,
  setOnSessionExpired,
  setStoredSession,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getStoredSession());
  const [loading, setLoading] = useState(() => Boolean(getStoredSession()?.accessToken));
  const [logoutReason, setLogoutReason] = useState('');
  const idleTimerRef = useRef(null);

  const logout = useCallback(async (reason = '') => {
    try {
      if (getStoredSession()?.accessToken) {
        await api.post('/api/auth/logout', {}).catch(() => {});
      }
    } finally {
      setStoredSession(null);
      setSession(null);
      if (reason) setLogoutReason(reason);
    }
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      setSession(null);
      setLogoutReason('Your session expired. Please sign in again.');
    });
  }, []);

  useEffect(() => {
    const current = getStoredSession();
    if (!current?.accessToken) {
      setLoading(false);
      return;
    }
    api
      .get('/api/auth/me')
      .then((data) => {
        const latest = getStoredSession();
        if (!latest?.accessToken) return;
        const next = {
          ...latest,
          user: data.user,
          settings: data.settings,
        };
        setStoredSession(next);
        setSession(next);
      })
      .catch(() => {
        // Handled by api interceptor if refresh fails
      })
      .finally(() => setLoading(false));
  }, []);

  // Inactivity auto-logout timer (FR-1)
  useEffect(() => {
    if (!session?.accessToken) return undefined;
    const timeoutMs = (Number(session.settings?.autoLogoutMinutes) || 30) * 60 * 1000;

    const resetIdleTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        logout('Logged out automatically due to inactivity.');
      }, timeoutMs);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [session?.accessToken, session?.settings?.autoLogoutMinutes, logout]);

  const login = async (username, password) => {
    setLogoutReason('');
    const data = await api.post('/api/auth/login', { username, password });
    const next = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
      settings: data.settings,
    };
    setStoredSession(next);
    setSession(next);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user || null,
        settings: session?.settings || { autoLogoutMinutes: 30, academicYear: '2026-2027' },
        isAuthenticated: Boolean(session?.accessToken && session?.user),
        isSuperAdmin: session?.user?.role === 'super_admin',
        isNormalAdmin: session?.user?.role === 'normal_admin',
        isStudent: session?.user?.role === 'student',
        isAdmin: ['super_admin', 'normal_admin'].includes(session?.user?.role),
        loading,
        logoutReason,
        clearLogoutReason: () => setLogoutReason(''),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
