"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiClient, hasAccessToken, restoreSession, setAccessToken } from "@/lib/management/api-client";

export type AuthRole = "CUSTOMER" | "STAFF" | "ADMIN" | "MANAGER";
export type AuthUser = { id: string; name: string; email: string; role: AuthRole };

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      if (!hasAccessToken()) {
        const restored = await restoreSession();
        if (restored) {
          setUser(restored);
          return restored;
        }
      }
      const { data } = await apiClient.get<{ user: AuthUser }>("/auth/me");
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      setAccessToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshUser(); }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await apiClient.post<{ user: AuthUser; accessToken: string }>("/auth/login", { email, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const { data } = await apiClient.post<{ user: AuthUser; accessToken: string }>("/auth/register", { name, email, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try { await apiClient.post("/auth/logout"); } finally { setAccessToken(null); setUser(null); }
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshUser }), [user, loading, login, register, logout, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
