'use client';
// What the cards on one page share, each read once: the runner's Strava settings row and their last year of activities.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

// Their activities of the last 366 days: this year, and the 16 weeks of bars.
// Reused for a few seconds only, so moving between pages never shows old runs. Throws when they cannot be read.
let shared = null;
export function myActivities(userId) {
  if (shared?.userId !== userId || Date.now() - shared.at > 10000) {
    const from = new Date(Date.now() - 366 * 864e5).toISOString();
    const read = async () => {
      const all = [];
      // The database answers 1,000 rows at a time.
      for (let i = 0; ; i += 1000) {
        const { data, error } = await supabase.from('runner_activities').select('sport_type, distance_m, moving_time_s, started_at, elevation_m')
          .gte('started_at', from).order('started_at').order('source_id').range(i, i + 999);
        if (error) throw error;
        all.push(...data);
        if (data.length < 1000) return all;
      }
    };
    const mine = { userId, at: Date.now(), p: read() };
    mine.p.catch(() => { if (shared === mine) shared = null; }); // a failed read is not kept
    shared = mine;
  }
  return shared.p;
}

// undefined until read, and when they cannot be.
export function useActivities() {
  const { user } = useSession();
  const [acts, setActs] = useState(undefined);
  useEffect(() => {
    setActs(undefined);
    if (!supabase || !user) return undefined;
    let gone = false;
    myActivities(user.id).then((a) => { if (!gone) setActs(a); }, () => {});
    return () => { gone = true; };
  }, [user]);
  return acts;
}

// The settings row. Every card holds the same one: a card saving its part must not put back an older copy of another's.
const COLS = 'athlete_id, revoked, scope, goals, prefs, gear, gear_limits, description_opt_in, race_title_opt_in';
let store = { userId: null, conn: undefined };
const cards = new Set();
const put = (conn) => { store = { ...store, conn: typeof conn === 'function' ? conn(store.conn) : conn }; for (const f of cards) f(store.conn); };
async function read(userId, say) {
  const { data, error } = await supabase.from('strava_connections').select(COLS).maybeSingle();
  if (store.userId !== userId) return;
  if (error) { say('Could not load your training. Check your connection and reload.'); return; }
  put(data && !data.revoked ? data : null);
}
// [conn, setConn]. conn: undefined until read, and when it cannot be; null when Strava is not connected.
export function useConn() {
  const { user, say } = useSession();
  const [conn, setConn] = useState(undefined);
  useEffect(() => {
    if (!supabase || !user) { setConn(null); return undefined; }
    // The first card on a page reads; the others wait for the same answer.
    if (!cards.size || store.userId !== user.id) { store = { userId: user.id, conn: undefined }; read(user.id, say); }
    cards.add(setConn);
    setConn(store.conn);
    return () => { cards.delete(setConn); };
  }, [user, say]);
  return [conn, useCallback(put, [])];
}
