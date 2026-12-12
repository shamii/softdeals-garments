import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, initApi, setToken, setUnauthorizedHandler } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [booting, setBooting] = useState(true);

  const loadSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      setSettings(res.data);
    } catch {
      /* settings are optional for rendering */
    }
  }, []);

  const signOutLocal = useCallback(async () => {
    await setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOutLocal();
    });
    (async () => {
      const { token } = await initApi();
      if (token) {
        try {
          const res = await api.get('/auth/me');
          setUser(res.user);
          await loadSettings();
        } catch {
          await setToken(null);
        }
      }
      setBooting(false);
    })();
  }, [loadSettings, signOutLocal]);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post('/auth/login', { email, password });
      await setToken(res.token);
      setUser(res.user);
      await loadSettings();
      return res.user;
    },
    [loadSettings]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* token may already be invalid */
    }
    await signOutLocal();
  }, [signOutLocal]);

  const replaceToken = useCallback(async (t) => setToken(t), []);

  const value = useMemo(
    () => ({ user, settings, setSettings, reloadSettings: loadSettings, booting, login, logout, replaceToken, isAdmin: user?.role === 'admin' }),
    [user, settings, loadSettings, booting, login, logout, replaceToken]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
