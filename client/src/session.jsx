import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useSession = () => useContext(Ctx);

// Members do not log in with a form: they open an access link issued by the admin / after checkout.
export function SessionProvider({ children }) {
  const [token, setTokenState] = useState(() => localStorage.getItem('t2c_token'));
  const [me, setMe] = useState(null);
  const [ready, setReady] = useState(!token);

  const setToken = useCallback((t) => {
    if (t) localStorage.setItem('t2c_token', t); else localStorage.removeItem('t2c_token');
    setTokenState(t);
  }, []);

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('t2c_token')) { setMe(null); setReady(true); return; }
    try { setMe((await api.get('/library/me')).data); }
    catch (e) { if (e.response && [401, 403].includes(e.response.status)) { setToken(null); setMe(null); } }
    setReady(true);
  }, [setToken]);

  useEffect(() => { refresh(); }, [token, refresh]);

  return <Ctx.Provider value={{ token, me, ready, setToken, refresh, signOut: () => { setToken(null); setMe(null); } }}>{children}</Ctx.Provider>;
}
