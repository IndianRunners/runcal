'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'runcal:v1';
const AppContext = createContext(null);

const initial = { city: 'Pune', going: [], joined: [] };

export function AppProvider({ children }) {
  const [state, setState] = useState(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        setState({
          city: typeof saved.city === 'string' ? saved.city : initial.city,
          going: Array.isArray(saved.going) ? saved.going : [],
          joined: Array.isArray(saved.joined) ? saved.joined : [],
        });
      }
    } catch (err) {
      /* first visit or storage blocked: keep the defaults */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      /* storage full or blocked: the session still works */
    }
  }, [state, ready]);

  const toggle = useCallback((field, slug) => {
    setState((prev) => {
      const list = prev[field];
      const next = list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug];
      return { ...prev, [field]: next };
    });
  }, []);

  const value = useMemo(
    () => ({
      city: state.city,
      going: state.going,
      joined: state.joined,
      setCity: (city) => setState((prev) => ({ ...prev, city })),
      toggleGoing: (slug) => toggle('going', slug),
      toggleJoin: (slug) => toggle('joined', slug),
    }),
    [state, toggle],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
