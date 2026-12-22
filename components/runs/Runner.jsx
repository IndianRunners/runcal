'use client';
// A runner's public page: the races they are going to and the open runs they
// host. Reached at /@handle. Exists only while the runner keeps a handle.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { medDate, todayIST } from '@/lib/dates';
import { useSession } from '@/components/account/Session';
import { RunList } from '@/components/runs/Runs';
import { band } from '@/lib/band';
import Icon from '@/components/ui/Icon';
import { StravaRuns } from '@/components/runs/Strava';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The next twelve months in one line, with a mark on each month that holds a race.
function Season({ going }) {
  const [y, m] = todayIST().split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const mm = (m - 1 + i) % 12, yy = y + Math.floor((m - 1 + i) / 12);
    const key = `${yy}-${String(mm + 1).padStart(2, '0')}`;
    return { key, label: MON[mm], races: going.filter((g) => g.date && g.date.startsWith(key)) };
  });
  if (!months.some((x) => x.races.length)) return null;
  return (
    <ol className="season" aria-label="Races over the next twelve months">
      {months.map((x) => (
        <li key={x.key} className={x.races.length ? 'has' : ''} title={x.races.map((g) => g.race.name).join(', ') || undefined}>
          <span className="dots">{x.races.map((g) => <i key={g.slug} />)}</span>
          <small>{x.label}</small>
          {x.races.length > 0 && <span className="sr">{x.races.map((g) => g.race.name).join(', ')}</span>}
        </li>
      ))}
    </ol>
  );
}

const handleFromUrl = () => {
  const at = decodeURIComponent(window.location.pathname).match(/^\/@([a-z0-9_]{3,20})\/?$/i);
  return (at ? at[1] : new URLSearchParams(window.location.search).get('h') || '').toLowerCase();
};

export default function Runner({ races }) {
  const { profile, say } = useSession();
  const [page, setPage] = useState(undefined); // undefined loading, null not found, false could not ask
  const [handle, setHandle] = useState('');

  const load = () => {
    const h = handleFromUrl();
    setHandle(h);
    if (!supabase || !h) { setPage(null); return; }
    setPage(undefined);
    // A request that failed says nothing about whether the runner exists.
    supabase.rpc('runner_page', { p_handle: h }).then(({ data, error }) => setPage(error ? false : data), () => setPage(false));
  };
  useEffect(load, []);

  if (page === undefined) return <div className="card card-pad"><p className="muted">Loading…</p></div>;
  if (page === false) {
    return (
      <div className="card card-pad" role="alert">
        <h1>Could not load this page</h1>
        <p className="muted" style={{ margin: '6px 0 14px' }}>Check your connection and try again.</p>
        <button type="button" className="btn primary" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!page) {
    return (
      <div className="card card-pad">
        <h1>No runner here</h1>
        <p className="muted" style={{ margin: '6px 0 14px' }}>{handle ? `Nobody has the page @${handle}.` : 'This link is missing a name.'}</p>
        <Link className="btn primary" href="/account/">Make your own page</Link>
      </div>
    );
  }

  const url = `${window.location.origin}/@${page.handle}`;
  const first = page.name.split(' ')[0];
  const going = page.races.map((g) => ({ ...g, race: races[g.slug] })).filter((g) => g.race);
  // Runs only: rides live in ride mode on the runs page.
  const runs = page.runs.filter((r) => r.kind !== 'ride').map((r) => ({ ...r, visibility: 'open', at: Date.parse(r.next_at) }));
  const mine = profile?.handle === page.handle;
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('Link copied.'); } catch {} };

  return (
    <>
      <header className="page-head runner-head">
        <div>
          <h1>{page.name}</h1>
          <p>{page.city} · @{page.handle}</p>
          {(page.ran_together > 0 || page.hosted > 0) && (
            <p className="runner-tally">
              {[page.ran_together > 0 && `${page.ran_together} group ${page.ran_together === 1 ? 'run' : 'runs'} joined`,
                page.hosted > 0 && `${page.hosted} hosted`].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="btn-row">
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`${mine ? 'My' : `${first}'s`} running calendar\n${url}`)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>
          <button className="btn" onClick={copy}><Icon name="copy" />Copy link</button>
        </div>
      </header>

      <section className="card cal static" style={{ marginBottom: 16 }}>
        <h2 className="month-head">Open runs you can join</h2>
        <div className="list">
          <RunList rows={runs} onOpen={(id) => { window.location.href = `/runs/?run=${id}`; }}
            empty={<p>{first} has no open runs coming up.</p>} />
        </div>
      </section>

      <section className="card cal static">
        <h2 className="month-head">Races {first} is going to</h2>
        <Season going={going} />
        {going.length === 0 ? <div className="empty-state"><p>No races yet.</p></div> : (
          <ul className="runner-races">
            {going.map((g) => (
              <li key={g.slug}>
                <Link href={`/race/${g.slug}/`}>
                  <span><b>{g.race.name}</b><small>{g.race.city}</small></span>
                  <span className="runner-when">{g.distance && <span className="dist" data-band={band(g.distance)}>{g.distance}</span>}{g.date ? medDate(g.date) : 'Date not announced'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mine && <StravaRuns />}

      {!mine && <p className="runner-cta"><Link className="btn" href="/account/">Make your own page</Link></p>}
    </>
  );
}
