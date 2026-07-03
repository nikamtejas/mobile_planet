'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthTokens, UserDto } from '@mobile-planet/types';
import {
  authApi,
  cartApi,
  clearTokens,
  getRefreshToken,
  getToken,
  setTokens,
  SESSION_EXPIRED_EVENT,
} from '@/lib/client-api';

interface RegisterInput {
  name: string;
  email: string;
  mobile: string;
  password: string;
}

interface AuthState {
  user: UserDto | null;
  hydrated: boolean;
  isAuthed: boolean;
  requestOtp: (mobile: string) => Promise<{ devCode?: string }>;
  login: (mobile: string, code: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<{ devEmailCode?: string; devMobileCode?: string }>;
  loginWithPassword: (identifier: string, password: string) => Promise<void>;
  sendEmailCode: () => Promise<{ devCode?: string }>;
  verifyEmail: (code: string) => Promise<void>;
  sendMobileCode: () => Promise<{ devCode?: string }>;
  verifyMobile: (code: string) => Promise<void>;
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
          // The access token (3d) has likely expired. Rotate with the refresh
          // token (30d) before giving up, so a reload doesn't silently log the
          // user out — otherwise staff lose the admin console mid-session.
          const rt = getRefreshToken();
          if (rt) {
            try {
              const tokens = await authApi.refresh(rt);
              setTokens(tokens.accessToken, tokens.refreshToken);
              setUser(tokens.user);
            } catch {
              clearTokens();
            }
          } else {
            clearTokens();
          }
        }
      }
      setHydrated(true);
    })();
  }, []);

  // The API client clears tokens when the refresh token is dead; mirror that
  // here so the header/profile drop the stale user instead of pretending the
  // session is still alive.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // Persist tokens, fold the guest cart into the user cart, and set the session.
  const applyTokens = useCallback(async (tokens: AuthTokens) => {
    setTokens(tokens.accessToken, tokens.refreshToken);
    try {
      await cartApi.merge();
    } catch {
      /* non-fatal */
    }
    setUser(tokens.user);
  }, []);

  const requestOtp = useCallback((mobile: string) => authApi.requestOtp(mobile), []);

  const login = useCallback(
    async (mobile: string, code: string) => {
      await applyTokens(await authApi.verifyOtp(mobile, code));
    },
    [applyTokens],
  );

  const loginWithPassword = useCallback(
    async (identifier: string, password: string) => {
      await applyTokens(await authApi.login(identifier, password));
    },
    [applyTokens],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const tokens = await authApi.register(input);
      await applyTokens(tokens);
      // Build conditionally: exactOptionalPropertyTypes forbids explicit `undefined`.
      const devCodes: { devEmailCode?: string; devMobileCode?: string } = {};
      if (tokens.devEmailCode) devCodes.devEmailCode = tokens.devEmailCode;
      if (tokens.devMobileCode) devCodes.devMobileCode = tokens.devMobileCode;
      return devCodes;
    },
    [applyTokens],
  );

  const sendEmailCode = useCallback(() => authApi.sendEmailCode(), []);
  const verifyEmail = useCallback(async (code: string) => {
    const { user: u } = await authApi.verifyEmail(code);
    setUser(u);
  }, []);

  const sendMobileCode = useCallback(() => authApi.sendMobileCode(), []);
  const verifyMobile = useCallback(async (code: string) => {
    const { user: u } = await authApi.verifyMobile(code);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        hydrated,
        isAuthed: Boolean(user),
        requestOtp,
        login,
        register,
        loginWithPassword,
        sendEmailCode,
        verifyEmail,
        sendMobileCode,
        verifyMobile,
        logout,
      }}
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
