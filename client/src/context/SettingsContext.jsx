import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { setCurrencyContext } from '../lib/format.js';

const SettingsContext = createContext(null);

const FALLBACK = {
  contact: { email: '', phone: '', whatsapp: '', address: '', hours: '', facebook: '', instagram: '' },
  payments: { demoMode: false, instructions: '', methods: [] },
  currency: { base: 'PKR', options: [{ code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', rate: 1, enabled: true }] },
};

export function SettingsProvider({ children }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState(FALLBACK);
  const [loaded, setLoaded] = useState(false);
  const [chosen, setChosen] = useState(() => localStorage.getItem('ld_currency') || '');

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/settings/public');
      setSettings(data);
    } catch {
      /* keep the previous/fallback settings: the site still works */
    } finally {
      setLoaded(true);
    }
  }, []);

  // Reload when the user logs in/out (payment account details are only sent to logged-in users).
  useEffect(() => {
    refresh();
  }, [refresh, user?.id]);

  const options = settings.currency.options;
  const base = settings.currency.base;
  const current = options.find((o) => o.code === chosen) || options.find((o) => o.code === base) || options[0];

  // Keep the formatting helpers in sync (module-level, so non-hook code can call money()).
  setCurrencyContext({ base, code: current.code, rate: current.code === base ? 1 : current.rate });

  const setCurrency = useCallback((code) => {
    localStorage.setItem('ld_currency', code);
    setChosen(code);
  }, []);

  const value = useMemo(
    () => ({ settings, loaded, options, base, currency: current.code, setCurrency, refresh }),
    [settings, loaded, options, base, current.code, setCurrency, refresh]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}
