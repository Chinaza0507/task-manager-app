"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  AuthUser,
  getSessionSnapshot,
  subscribeToSession,
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
} from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isReady: boolean; // true once the stored session has been read
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // The session lives in localStorage (see lib/api.ts); undefined on the server.
  const session = useSyncExternalStore(
    subscribeToSession,
    getSessionSnapshot,
    () => undefined,
  );
  const isReady = session !== undefined;
  const user = useMemo<AuthUser | null>(() => {
    if (!session) return null;
    try {
      return JSON.parse(session) as AuthUser;
    } catch {
      return null;
    }
  }, [session]);

  const login = useCallback(async (email: string, password: string) => {
    await apiLogin(email, password);
  }, []);

  const register = useCallback(
    async (email: string, password: string, name?: string) => {
      await apiRegister(email, password, name);
    },
    [],
  );

  const logout = useCallback(() => {
    apiLogout();
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isReady,
      login,
      register,
      logout,
    }),
    [user, isReady, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
