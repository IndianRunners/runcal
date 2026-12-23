'use client';
// Session, the runner's follows and RSVPs, and their home city.
// Signing in is through Strava. Old emailed sign-in links still land here and are handled below.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, arrival } from '@/lib/supabase';

const Ctx = createContext(null);
const CITY_KEY = 'runcal:city';
export const PENDING_KEY = 'runcal:pending-follow';
const RETURN_KEY = 'runcal:return-to';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A sign-up through Strava, COROS or Garmin has no email address: the account gets a made-up one
// that nothing can be delivered to. Those runners are never promised an email.
const hasNoMail = (u) => /\.runcal\.link$/i.test(u?.email || '');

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

  const known = useRef(null); // the runner whose profile has been read: saving over one that was not would wipe it
  const read = useCallback(async (u, linked) => {
    if (known.current !== u?.id) { known.current = null; setFollows(new Set()); setRsvps(new Map()); setProfile(null); }
    if (!u) return;
    const [f, r, p] = await Promise.all([
      supabase.from('follows').select('race_id'),
      supabase.from('rsvps').select('edition_id, distance'),
      supabase.from('profiles').select('*').eq('user_id', u.id).maybeSingle(),
    ]);
    // A read that failed (the client has tried it four times by now) is not an empty answer.
    if (f.error || r.error || p.error) {
      say('Could not load your account. Check your connection and reload.');
      return;
    }
    known.current = u.id;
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
    if (!pending?.raceId && linked) pending = { raceId: linked };
    if (!pending?.raceId || !UUID.test(pending.raceId) || fs.has(pending.raceId)) { try { localStorage.removeItem(PENDING_KEY); } catch {} }
    if (pending?.raceId && UUID.test(pending.raceId) && !fs.has(pending.raceId)) {
      const { error } = await supabase.from('follows').insert({ user_id: u.id, race_id: pending.raceId });
      // Cleared only once the database answers (an error with a code): a page that
      // navigates away mid-request, as the Strava return does, leaves it for the next page.
      if (!error || error.code) { try { localStorage.removeItem(PENDING_KEY); } catch {} }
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
    // A phone just woken often has no network for a moment, and the expired
    // session cannot be refreshed yet. That is not signed out: try again a few
    // times before showing Sign in.
    let alive = true;
    const start = (tries) => supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (!data.session && error?.name === 'AuthRetryableFetchError' && tries < 4) { setTimeout(() => start(tries + 1), 1500); return; }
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
      if (failed && !data.session) say('That sign-in link has expired or was already used. Sign in with Strava instead.');
    });
    start(0);
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // TOKEN_REFRESHED too: a refresh that failed on load and succeeds later signs him back in.
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'TOKEN_REFRESHED') return;
      // The client repeats SIGNED_IN each time the tab comes back into view.
      // The same runner is not news: keep the same object so nothing reloads.
      const next = session?.user || null;
      if ((seen.current || null) === (next?.id || null)) return;
      seen.current = next?.id || null;
      setUser(next);
      load(next);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load, say]);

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
    if (known.current !== user.id) return { error: { message: 'not loaded' } };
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
    deleteAccount, toggleFollow, saveProfile, setRsvp, signOut, say,
  }), [ready, user, follows, rsvps, profile, city, setCity, deleteAccount, toggleFollow, saveProfile, setRsvp, signOut, say]);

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
