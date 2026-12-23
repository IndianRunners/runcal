'use client';
// Shakeout runs and breakfasts for one race, on its page. Shown only in the two weeks
// before race day, when hosting one is open.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { shakeoutOpen, shakeoutFrom, dayLabel, timeOf, km } from '@/lib/runs';
import { todayIST, medDate } from '@/lib/dates';
import { Sheet } from '@/components/account/SignIn';
import RunDetail from '@/components/runs/RunDetail';
import Icon from '@/components/ui/Icon';

export default function Shakeouts({ slug, name, date }) {
  const [on, setOn] = useState(false);
  const [early, setEarly] = useState(false);
  const [runs, setRuns] = useState(null);
  const [sel, setSel] = useState(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('open_runs').select('*').eq('race_slug', slug).order('next_at');
    if (!error) setRuns(data); // a failed read is not "nothing planned"
  }, [slug]);
  useEffect(() => {
    const open = shakeoutOpen(date, todayIST());
    setOn(open);
    setEarly(todayIST() < shakeoutFrom(date));
    const run = new URLSearchParams(window.location.search).get('run');
    if (run) setSel(run);
    if (open || run) load();
  }, [date, load]);

  const show = (id) => { setSel(id); window.history.replaceState(null, '', id ? `?run=${id}` : window.location.pathname); };
  const known = sel && runs ? runs.find((r) => r.id === sel) : null;
  const sheet = (
    <Sheet open={!!sel} onClose={() => show(null)} title={known?.title || 'Shakeout run'}>
      {sel && <RunDetail key={sel} id={sel} known={known ? { ...known, visibility: 'open', at: Date.parse(known.next_at) } : null}
        raceNames={{ [slug]: name }} onClose={() => show(null)} onChanged={load} />}
    </Sheet>
  );
  if (early) return <p className="src">Shakeout runs and after-race breakfasts for {name} open on {medDate(shakeoutFrom(date))}, two weeks before race day.</p>;
  if (!on || !supabase || runs === null) return sheet;

  return (
    <section className="card shakeouts">
      <header className="rail-head" style={{ flexWrap: 'wrap', gap: 8 }}><h2>Meet runners</h2><span className="btn-row"><Link className="btn small" href={`/runs/?new=1&race=${slug}`}><Icon name="plus" size={14} />Shakeout run</Link><Link className="btn small" href={`/runs/?new=1&race=${slug}&eat=1`}><Icon name="plus" size={14} />Breakfast after</Link></span></header>
      {runs.length === 0
        ? <p className="muted pad">Nothing planned yet. Host an easy run before {name}, or breakfast after it. Pick a spot and the rest is filled in.</p>
        : runs.map((r) => {
          const at = Date.parse(r.next_at);
          return (
            <button key={r.id} className="run" onClick={() => show(r.id)}>
              <span className="run-time">{timeOf(at)}</span>
              <span className="run-main">
                <span className="run-title">{r.title}</span>
                <span className="row-sub">{[dayLabel(at), r.meeting_point, r.distance_km != null && km(r.distance_km)].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="run-side">
                {r.joined > 0 && <small>{r.joined} joined</small>}
                {r.volunteers > 0 && <small>{r.volunteers} helping</small>}
              </span>
            </button>
          );
        })}
      {sheet}
    </section>
  );
}
