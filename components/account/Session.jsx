'use client';
// Session, the runner's follows and RSVPs, and their home city.
// Signing in is email only: Supabase sends a one-time link, nothing to remember.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, arrival } from '@/lib/supabase';

const Ctx = createContext(null);
const CITY_KEY = 'runcal:city';
const PENDING_KEY = 'runcal:pending-follow';
const RETURN_KEY = 'runcal:return-to';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A sign-up through Strava has no email address: the account gets a made-up one
// that nothing can be delivered to. Those runners are never promised an email.
const hasNoMail = (u) => /@strava\.runcal\.link$/i.test(u?.email || '');

// A sign-in that leaves the site (Strava) comes back to the page it started on.
export function rememberPage() {
  try { localStorage.setItem(RETURN_KEY, JSON.stringify({ path: window.location.pathname + window.location.search, at: Date.now() })); } catch {}
}
export function takePage() {
  try {
    const v = JSON.parse(localStorage.getItem(RETURN_KEY) || 'null');
    localStorage.removeItem(RETURN_KEY);
    // Our own pages only, and only while the trip is fresh.
    if (v && Date.now() - v.at < 30 * 60000 && /^\/(?!\/)/.test(v.path) && !/[?&](strava|code|state)=/.test(v.path)) return v.path;
  } catch {}
  return null;
}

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

  const read = useCallback(async (u, linked) => {
    if (!u) { setFollows(new Set()); setRsvps(new Map()); setProfile(null); return; }
    const [f, r, p] = await Promise.all([
      supabase.from('follows').select('race_id'),
      supabase.from('rsvps').select('edition_id, distance'),
      supabase.from('profiles').select('*').eq('user_id', u.id).maybeSingle(),
    ]);
    const fs = new Set((f.data || []).map((x) => x.race_id));
    setRsvps(new Map((r.data || []).map((x) => [x.edition_id, x.distance])));
    setProfile(p.data || null);
    // The profile city fills in a device that has none. A city picked on this
    // device stays picked, and 'India' is only the placeholder a Strava sign-up
    // gets when Strava knows no city.
    if (p.data?.city && p.data.city !== 'India') {
      let here = '';
      try { here = localStorage.getItem(CITY_KEY) || ''; } catch {}
      if (!here) setCity(p.data.city);
    }

    // Finish a follow that started before the runner clicked their sign-in link.
    // The link itself carries the race too, for a link opened in another browser.
    let pending = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch {}
    try { localStorage.removeItem(PENDING_KEY); } catch {}
    if (!pending?.raceId && linked) pending = { raceId: linked };
    if (pending?.raceId && UUID.test(pending.raceId) && !fs.has(pending.raceId)) {
      const { error } = await supabase.from('follows').insert({ user_id: u.id, race_id: pending.raceId });
      if (!error) {
        fs.add(pending.raceId);
        // From the link there is only the id: the name is looked up for the message.
        if (!pending.name) {
          const { data: race } = await supabase.from('races').select('name').eq('id', pending.raceId).maybeSingle();
          if (race?.name) pending.name = race.name;
        }
        say(`Following ${pending.name || 'this race'}.${hasNoMail(u) ? '' : " We'll email you before entries close."}`);
      }
    }
    setFollows(fs);
  }, [say, setCity]);

  // One load at a time. The auth client can announce a sign-in while the first
  // read is still out; the second read then starts after the first has finished
  // its follow, instead of racing it and painting the older answer last.
  const line = useRef(Promise.resolve());
  const load = useCallback((u, linked) => {
    const next = line.current.then(() => read(u, linked));
    line.current = next.catch(() => {});
    return next;
  }, [read]);

  const seen = useRef(null); // the runner id already loaded
  useEffect(() => {
    if (!supabase) return;
    // A sign-in link that has expired or was used already comes back with an
    // error in the fragment and no session; without a word the runner is left
    // wondering why nothing happened.
    const fromLink = arrival.includes('access_token=');
    const failed = /(^#|&)error(_code|_description)?=/.test(arrival);
    const query = new URLSearchParams(window.location.search);
    const linked = query.get('follow');
    supabase.auth.getSession().then(({ data }) => {
      seen.current = data.session?.user?.id || null;
      setUser(data.session?.user || null);
      // The race in the link counts only for the visit that arrived through it.
      load(data.session?.user || null, fromLink ? linked : null).finally(() => setReady(true));
      // Whatever the link put in the address has been read by now: leave a clean one.
      if (fromLink || failed || linked) {
        query.delete('follow');
        const rest = query.toString();
        window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : ''));
      }
      if (failed && !data.session) say('That sign-in link has expired or was already used. Ask for a new one.');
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
  }, [load, say]);

  const sendLink = useCallback(async (email, pendingFollow) => {
    if (!supabase) return { error: { message: 'Accounts are not switched on for this build.' } };
    if (pendingFollow) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(pendingFollow)); } catch {} }
    // Back to this page. The race goes in the link as well, so the follow still
    // happens when the email opens in a different browser from this one.
    const back = new URL(window.location.origin + window.location.pathname + window.location.search);
    if (pendingFollow?.raceId) back.searchParams.set('follow', pendingFollow.raceId);
    return supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: back.toString() } });
  }, []);

  // Google: no email to deliver, so no rate limit and no inbox round trip.
  // Comes back to the same page, so a pending follow completes the same way.
  const signInWithGoogle = useCallback(async (pendingFollow) => {
    if (!supabase) return { error: { message: 'Accounts are not switched on for this build.' } };
    if (pendingFollow) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(pendingFollow)); } catch {} }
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
    // Strava first. Once the account is gone nothing is left that could tell
    // Strava to withdraw the grant, and RunCal would stay on the runner's list
    // of connected apps with nobody able to remove it from this side.
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) await fetch('/strava/?action=disconnect', { headers: { authorization: `Bearer ${token}` } });
    } catch { /* the account is still deleted */ }
    const { error } = await supabase.rpc('delete_my_account');
    if (!error) { await supabase.auth.signOut({ scope: 'local' }); say('Your account and everything in it is deleted.'); }
    return { error };
  }, [say]);

  // Sets are replaced from the latest one, never from the one this render saw:
  // two quick taps on two races must both stick.
  const toggleFollow = useCallback(async (raceId, name) => {
    if (!user) return false;
    if (follows.has(raceId)) {
      const { error } = await supabase.from('follows').delete().eq('user_id', user.id).eq('race_id', raceId);
      if (error) { say('Could not stop following. Try again.'); return true; }
      setFollows((cur) => { const n = new Set(cur); n.delete(raceId); return n; });
      say(`Stopped following ${name}.`);
    } else {
      const { error } = await supabase.from('follows').insert({ user_id: user.id, race_id: raceId });
      // 23505: already followed from another tab, which is what was asked for.
      if (error && error.code !== '23505') { say('Could not follow that race. Try again.'); return true; }
      setFollows((cur) => { const n = new Set(cur); n.add(raceId); return n; });
      say(`Following ${name}.${hasNoMail(user) ? '' : " We'll email you before entries close."}`);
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
      const { error } = await supabase.from('rsvps').delete().eq('user_id', user.id).eq('edition_id', editionId);
      if (!error) setRsvps((cur) => { const n = new Map(cur); n.delete(editionId); return n; });
      return { error };
    }
    const { error } = await supabase.from('rsvps')
      .upsert({ user_id: user.id, edition_id: editionId, distance }, { onConflict: 'user_id,edition_id' });
    if (!error) setRsvps((cur) => { const n = new Map(cur); n.set(editionId, distance); return n; });
    return { error };
  }, [user]);

  // Signing out everywhere needs the network. When that fails, this device is
  // still signed out, which is what the button is for.
  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
    const { data } = await supabase.auth.getSession();
    say(data.session ? 'Could not sign out. Try again.' : 'Signed out.');
  }, [say]);

  const value = useMemo(() => ({
    enabled: !!supabase, ready, user, noMail: hasNoMail(user), follows, rsvps, profile, city, setCity,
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
