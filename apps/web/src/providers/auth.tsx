'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { UserDto } from '@mobile-planet/types';
import { authApi, cartApi, clearTokens, getToken, setTokens } from '@/lib/client-api';

interface AuthState {
  user: UserDto | null;
  hydrated: boolean;
  isAuthed: boolean;
  requestOtp: (mobile: string) => Promise<{ devCode?: string }>;
  login: (mobile: string, code: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    void (async () => {
      if (getToken()) {
        try {
          const { user: me } = await authApi.me();
          setUser(me);
        } catch {
          clearTokens();
        }
      }
      setHydrated(true);
    })();
  }, []);

  const requestOtp = useCallback((mobile: string) => authApi.requestOtp(mobile), []);

  const login = useCallback(async (mobile: string, code: string) => {
    const tokens = await authApi.verifyOtp(mobile, code);
    setTokens(tokens.accessToken, tokens.refreshToken);
    try {
      await cartApi.merge(); // fold the guest cart into the user cart
    } catch {
      /* non-fatal */
    }
    setUser(tokens.user);
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, hydrated, isAuthed: Boolean(user), requestOtp, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
