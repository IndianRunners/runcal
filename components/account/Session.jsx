'use client';
// Session, the runner's follows and RSVPs, and their home city.
// Signing in is email only: Supabase sends a one-time link, nothing to remember.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

const Ctx = createContext(null);
const CITY_KEY = 'runcal:city';
const PENDING_KEY = 'runcal:pending-follow';

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [follows, setFollows] = useState(new Set());
  const [rsvps, setRsvps] = useState(new Map()); // edition_id -> distance
  const [profile, setProfile] = useState(null);
  const [city, setCityState] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try { setCityState(localStorage.getItem(CITY_KEY) || ''); } catch {}
  }, []);

  const setCity = useCallback((c) => {
    setCityState(c);
    try { localStorage.setItem(CITY_KEY, c); } catch {}
  }, []);

  const say = useCallback((text) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 4200);
  }, []);

  const load = useCallback(async (u) => {
    if (!u) { setFollows(new Set()); setRsvps(new Map()); setProfile(null); return; }
    const [f, r, p] = await Promise.all([
      supabase.from('follows').select('race_id'),
      supabase.from('rsvps').select('edition_id, distance'),
      supabase.from('profiles').select('*').eq('user_id', u.id).maybeSingle(),
    ]);
    const fs = new Set((f.data || []).map((x) => x.race_id));
    setRsvps(new Map((r.data || []).map((x) => [x.edition_id, x.distance])));
    setProfile(p.data || null);
    if (p.data?.city) setCity(p.data.city);

    // Finish a follow that started before the runner clicked their sign-in link.
    let pending = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch {}
    if (pending?.raceId) {
      localStorage.removeItem(PENDING_KEY);
      if (!fs.has(pending.raceId)) {
        const { error } = await supabase.from('follows').insert({ user_id: u.id, race_id: pending.raceId });
        if (!error) { fs.add(pending.raceId); say(`Following ${pending.name}. We'll email you before entries close.`); }
      }
    }
    setFollows(fs);
  }, [say, setCity]);

  const seen = useRef(null); // the runner id already loaded
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      seen.current = data.session?.user?.id || null;
      setUser(data.session?.user || null);
      load(data.session?.user || null).finally(() => setReady(true));
      // The client has read the session out of the fragment by now, so take the
      // access token out of the address bar instead of leaving it on screen.
      if (window.location.hash.includes('access_token=')) {
        window.history.replaceState({}, '', window.location.pathname + window.location.search);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return;
      // The client repeats SIGNED_IN each time the tab comes back into view.
      // The same runner is not news: keep the same object so nothing reloads.
      const next = session?.user || null;
      if ((seen.current || null) === (next?.id || null)) return;
      seen.current = next?.id || null;
      setUser(next);
      load(next);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const sendLink = useCallback(async (email, pendingFollow) => {
    if (!supabase) return { error: { message: 'Accounts are not switched on for this build.' } };
    if (pendingFollow) localStorage.setItem(PENDING_KEY, JSON.stringify(pendingFollow));
    const redirect = window.location.origin + window.location.pathname + window.location.search;
    return supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
  }, []);

  // Google: no email to deliver, so no rate limit and no inbox round trip.
  // Comes back to the same page, so a pending follow completes the same way.
  const signInWithGoogle = useCallback(async (pendingFollow) => {
    if (!supabase) return { error: { message: 'Accounts are not switched on for this build.' } };
    if (pendingFollow) localStorage.setItem(PENDING_KEY, JSON.stringify(pendingFollow));
    // Straight to Google through our own host. /auth/google/ is a rewrite to
    // Supabase's authorize endpoint, so the address bar never shows supabase.
    const here = window.location.origin + window.location.pathname + window.location.search;
    const u = new URL('/auth/google/', window.location.origin);
    u.searchParams.set('provider', 'google');
    u.searchParams.set('redirect_to', here);
    u.searchParams.set('prompt', 'select_account');
    window.location.href = u.toString();
    return { error: null };
  }, []);

  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (!error) { await supabase.auth.signOut(); say('Your account and everything in it is deleted.'); }
    return { error };
  }, [say]);

  const toggleFollow = useCallback(async (raceId, name) => {
    if (!user) return false;
    if (follows.has(raceId)) {
      await supabase.from('follows').delete().eq('user_id', user.id).eq('race_id', raceId);
      const n = new Set(follows); n.delete(raceId); setFollows(n);
      say(`Stopped following ${name}.`);
    } else {
      const { error } = await supabase.from('follows').insert({ user_id: user.id, race_id: raceId });
      if (error) { say('Could not follow that race. Try again.'); return true; }
      const n = new Set(follows); n.add(raceId); setFollows(n);
      say(`Following ${name}. We'll email you before entries close.`);
    }
    return true;
  }, [user, follows, say]);

  const saveProfile = useCallback(async (fields) => {
    const row = { user_id: user.id, ...fields };
    const { data, error } = await supabase.from('profiles').upsert(row).select().single();
    if (!error) { setProfile(data); if (data.city) setCity(data.city); }
    return { error };
  }, [user, setCity]);

  const setRsvp = useCallback(async (editionId, distance) => {
    if (distance === undefined) {
      await supabase.from('rsvps').delete().eq('user_id', user.id).eq('edition_id', editionId);
      const n = new Map(rsvps); n.delete(editionId); setRsvps(n);
      return { error: null };
    }
    const { error } = await supabase.from('rsvps')
      .upsert({ user_id: user.id, edition_id: editionId, distance }, { onConflict: 'user_id,edition_id' });
    if (!error) { const n = new Map(rsvps); n.set(editionId, distance); setRsvps(n); }
    return { error };
  }, [user, rsvps]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); say('Signed out.'); }, [say]);

  const value = useMemo(() => ({
    enabled: !!supabase, ready, user, follows, rsvps, profile, city, setCity,
    sendLink, signInWithGoogle, deleteAccount, toggleFollow, saveProfile, setRsvp, signOut, say,
  }), [ready, user, follows, rsvps, profile, city, setCity, sendLink, signInWithGoogle, deleteAccount, toggleFollow, saveProfile, setRsvp, signOut, say]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className={`toast${toast ? ' show' : ''}`} role="status" aria-live="polite">{toast}</div>
    </Ctx.Provider>
  );
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
