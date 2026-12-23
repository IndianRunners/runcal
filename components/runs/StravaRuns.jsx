'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { medDate, istDay } from '@/lib/dates';
import { pace } from '@/lib/runs';
import { callFn } from '@/lib/strava';

// A runner's own recent runs, and the one action that matters: this is the
// race I ran, tick it off. Matches come from the database, never from here.
export default function StravaRuns() {
  const { user, say } = useSession();
  const [recent, setRecent] = useState(null);
  const [matches, setMatches] = useState([]);
  const [tags, setTags] = useState({});
  const [photos, setPhotos] = useState({});
  const [canTag, setCanTag] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const [a, m, c] = await Promise.all([
      supabase.rpc('strava_my_recent', { p_limit: 5 }),
      supabase.rpc('strava_race_matches'),
      supabase.from('strava_connections').select('revoked, scope, description_opt_in').maybeSingle(),
    ]);
    setRecent(a.data || []);
    setMatches(m.data || []);
    // A tag is written into the runner's own Strava activity. That needs the
    // write permission and their switch on; without both the boxes would only
    // ever answer with an error, so they are not shown.
    setCanTag(!!c.data && !c.data.revoked && !!c.data.description_opt_in && /(^|[ ,])activity:write([ ,]|$)/.test(c.data.scope || ''));
    // The tags are his, set one activity at a time; read them from his own rows.
    const ids = (a.data || []).map((r) => r.strava_activity_id);
    if (ids.length) {
      const { data } = await supabase.from('runner_activities').select('strava_activity_id, tags_set, photo_url').in('strava_activity_id', ids);
      setTags(Object.fromEntries((data || []).map((r) => [String(r.strava_activity_id), r.tags_set || []])));
      setPhotos(Object.fromEntries((data || []).filter((r) => r.photo_url).map((r) => [String(r.strava_activity_id), r.photo_url])));
    }
  }, [user]);

  // Nothing is inferred: he ticks the tag he wants on the run he wants.
  const setTag = async (activityId, name, on) => {
    setBusy(true);
    try {
      await callFn('tag', { activity_id: activityId, tags: { [name]: on } });
      await load();
    } catch (e) { say(/Strava said/.test(e.message || '') ? 'Strava did not take that tag. Try again in a minute.' : 'Could not set that tag.'); }
    setBusy(false);
  };

  useEffect(() => { load(); }, [load]);
  if (!user || !recent || recent.length === 0) return null;

  const tick = async (row) => {
    setBusy(true);
    const { data, error } = await supabase.rpc('tick_race_off', { p_edition: row.edition_id, p_activity: row.strava_activity_id });
    setBusy(false);
    if (error || !data) { say('Could not tick that one off.'); return; }
    say(`Ticked off ${row.name}.`);
    load();
  };

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 className="month-head">Your Strava runs</h2>
      <ul className="runner-races">
        {recent.map((a) => {
          const match = matches.find((m) => String(m.strava_activity_id) === String(a.strava_activity_id));
          return (
            <li key={a.strava_activity_id}>
              {photos[String(a.strava_activity_id)] && <img className="act-photo" src={photos[String(a.strava_activity_id)]} alt="" loading="lazy" referrerPolicy="no-referrer" />}
              <span>
                <b>{a.name}</b>
                <small>{medDate(istDay(a.started_at))} · {(a.distance_m / 1000).toFixed(2)} km{a.pace_s_per_km ? ` · ${pace(Math.round(a.pace_s_per_km))} /km` : ''} · <a href={`/finish/?run=${a.strava_activity_id}`}>Receipt</a></small>
              </span>
              <span className="runner-when">
                {match && !match.ticked && (
                  <button type="button" className="btn" disabled={busy} onClick={() => tick(match)}>
                    This is {match.name}, tick it off
                  </button>
                )}
                {match && match.ticked && <span className="muted">Ticked off</span>}
                {canTag && <span className="muted" style={{ display: 'inline-flex', gap: 10, marginLeft: 10 }}>
                  {[['ForACause', 'For a cause'], ['Competition', 'Competition']].map(([name, label]) => (
                    <label key={name} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <input type="checkbox" disabled={busy}
                        checked={(tags[String(a.strava_activity_id)] || []).includes(name)}
                        onChange={(e) => setTag(a.strava_activity_id, name, e.target.checked)} />
                      {label}
                    </label>
                  ))}
                </span>}
              </span>
            </li>
          );
        })}
      </ul>
      {matches.filter((m) => !m.ticked).length === 0 && (
        <p className="muted" style={{ margin: '10px 0 0' }}>Say you are going to a race and a matching run will show up here to tick off.</p>
      )}
    </section>
  );
}
