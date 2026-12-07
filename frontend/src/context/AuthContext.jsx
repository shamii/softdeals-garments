import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [booting, setBooting] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  const loadSettings = useCallback(async () => {
    const res = await api.get('/settings');
    setSettings(res.data.data);
    return res.data.data;
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    Promise.all([api.get('/auth/me'), api.get('/settings')])
      .then(([me, s]) => {
        setUser(me.data.user);
        setSettings(s.data.data);
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setBooting(false));
  }, []);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem(TOKEN_KEY, res.data.token);
      setUser(res.data.user);
      await loadSettings().catch(() => {});
      return res.data.user;
    },
    [loadSettings]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* token may already be invalid */
    }
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  const replaceToken = useCallback((token) => localStorage.setItem(TOKEN_KEY, token), []);

  const value = useMemo(
    () => ({ user, settings, setSettings, booting, login, logout, replaceToken, isAdmin: user?.role === 'admin' }),
    [user, settings, booting, login, logout, replaceToken]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
