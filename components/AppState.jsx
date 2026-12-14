'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { backendEnabled, supabase } from '@/lib/supabase';

const KEY = 'runcal:city';
const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [city, setCityState] = useState('Pune');
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [going, setGoing] = useState([]);
  const [ready, setReady] = useState(false);
  const cityRef = useRef('Pune');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) setCityState(saved);
    } catch (err) {}
    setReady(true);
  }, []);

  const setCity = useCallback((next) => {
    setCityState(next);
    cityRef.current = next;
    try { window.localStorage.setItem(KEY, next); } catch (err) {}
  }, []);

  const loadMine = useCallback(async (user) => {
    if (!supabase || !user?.id) return;
    const [{ data: prof }, { data: rows }] = await Promise.all([
      supabase.from('profiles').select('id, display_name, city').eq('id', user.id).maybeSingle(),
      supabase.from('rsvps').select('race_slug').eq('user_id', user.id),
    ]);
    setGoing((rows || []).map((r) => r.race_slug));

    if (prof) {
      setProfile(prof);
      return;
    }

    // First sign-in: Google gives us a name, so the profile is created here
    // rather than asking for it again. Anyone without one keeps the name step.
    const meta = user.user_metadata || {};
    const raw = (meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : '') || '').trim();
    const name = raw.slice(0, 40);
    if (name.length < 2) {
      setProfile(null);
      return;
    }
    const { data: created } = await supabase
      .from('profiles')
      .insert({ id: user.id, display_name: name, city: cityRef.current })
      .select('id, display_name, city')
      .maybeSingle();
    setProfile(created || null);
  }, []);

  useEffect(() => {
    if (!backendEnabled) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      if (data.session?.user) loadMine(data.session.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next || null);
      if (next?.user) loadMine(next.user);
      else { setProfile(null); setGoing([]); }
    });
    return () => sub?.subscription?.unsubscribe();
  }, [loadMine]);

  const signIn = useCallback(async (email) => {
    if (!supabase) return { error: 'The backend is not configured.' };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: typeof window !== 'undefined' ? window.location.href : undefined },
    });
    return { error: error?.message || null };
  }, []);

  // Google first: no email to deliver, so no rate limit and no inbox round trip.
  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return { error: 'The backend is not configured.' };
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, queryParams: { prompt: 'select_account' } },
    });
    return { error: error?.message || null };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
  }, []);

  const saveProfile = useCallback(async (displayName, nextCity) => {
    if (!supabase || !session?.user) return { error: 'Sign in first.' };
    const { error } = await supabase.from('profiles').upsert({
      id: session.user.id,
      display_name: displayName.slice(0, 40),
      city: nextCity,
    });
    if (!error) await loadMine(session.user.id);
    return { error: error?.message || null };
  }, [session, loadMine]);

  const toggleGoing = useCallback(async (raceSlug) => {
    if (!supabase || !session?.user) return { error: 'signin' };
    const isGoing = going.includes(raceSlug);
    setGoing((prev) => (isGoing ? prev.filter((s) => s !== raceSlug) : [...prev, raceSlug]));
    const { error } = isGoing
      ? await supabase.from('rsvps').delete().eq('user_id', session.user.id).eq('race_slug', raceSlug)
      : await supabase.from('rsvps').insert({ race_slug: raceSlug, user_id: session.user.id });
    if (error) {
      setGoing((prev) => (isGoing ? [...prev, raceSlug] : prev.filter((s) => s !== raceSlug)));
      return { error: error.message };
    }
    return { error: null };
  }, [going, session]);

  const value = useMemo(() => ({
    city, setCity, ready,
    backendEnabled,
    session, profile, going,
    signIn, signInWithGoogle, signOut, saveProfile, toggleGoing,
  }), [city, setCity, ready, session, profile, going, signIn, signInWithGoogle, signOut, saveProfile, toggleGoing]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
