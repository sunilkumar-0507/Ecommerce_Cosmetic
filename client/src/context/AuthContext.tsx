import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi } from '../api/store';
import type { User } from '../api/types';

interface AuthCtx {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (b: { first_name: string; last_name: string; email: string; phone?: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
  can: (perm: string) => boolean;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
/** Fired so other contexts (e.g. the cart) can refresh after sign-in/out. */
export const AUTH_CHANGED = 'qv:auth-changed';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    authApi.me().then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  const notify = () => window.dispatchEvent(new Event(AUTH_CHANGED));
  const login = useCallback(async (email: string, password: string) => { const r = await authApi.login(email, password); setUser(r.user); notify(); return r.user; }, []);
  const register = useCallback(async (b: Parameters<AuthCtx['register']>[0]) => { const r = await authApi.register(b); setUser(r.user); notify(); return r.user; }, []);
  const logout = useCallback(async () => { await authApi.logout().catch(() => {}); setUser(null); notify(); }, []);
  // UI convenience only — every permission is enforced again on the server.
  const can = useCallback((perm: string) => !!user?.permissions.includes(perm), [user]);

  return <Ctx.Provider value={{ user, ready, login, register, logout, setUser, can }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
