import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // The signed-in user's shop and its subscription: { name, plan, status, daysLeft, currentPeriodEnd, isDemo }.
  const [shop, setShop] = useState(null);
  const [settings, setSettings] = useState(null);
  const [booting, setBooting] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  const loadSettings = useCallback(async () => {
    const res = await api.get('/settings');
    setSettings(res.data.data);
    return res.data.data;
  }, []);

  /** Store a session returned by login / signup / demo. */
  const startSession = useCallback(
    async (data) => {
      localStorage.setItem(TOKEN_KEY, data.token);
      setUser(data.user);
      setShop(data.shop);
      if (data.user.role !== 'superadmin') await loadSettings().catch(() => {});
      return data;
    },
    [loadSettings]
  );

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    api
      .get('/auth/me')
      .then(async (me) => {
        setUser(me.data.user);
        setShop(me.data.shop);
        if (me.data.user.role !== 'superadmin') await loadSettings().catch(() => {});
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setBooting(false));
  }, [loadSettings]);

  const login = useCallback(async (email, password) => (await startSession((await api.post('/auth/login', { email, password })).data)).user, [startSession]);
  const signup = useCallback(async (form) => startSession((await api.post('/auth/signup', form)).data), [startSession]);
  const demoLogin = useCallback(async (role) => (await startSession((await api.post('/auth/demo', { role })).data)).user, [startSession]);

  /** Re-read the subscription (after a payment). */
  const refreshShop = useCallback(async () => {
    const me = await api.get('/auth/me');
    setShop(me.data.shop);
    return me.data.shop;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* token may already be invalid */
    }
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setShop(null);
    setSettings(null);
  }, []);

  const replaceToken = useCallback((token) => localStorage.setItem(TOKEN_KEY, token), []);

  const value = useMemo(
    () => ({
      user,
      shop,
      setShop,
      settings,
      setSettings,
      booting,
      login,
      signup,
      demoLogin,
      refreshShop,
      logout,
      replaceToken,
      isAdmin: user?.role === 'admin',
      isOwner: user?.role === 'superadmin',
      subscribed: ['active', 'grace'].includes(shop?.status),
    }),
    [user, shop, settings, booting, login, signup, demoLogin, refreshShop, logout, replaceToken]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
