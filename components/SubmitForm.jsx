'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useSession } from './Session';
import { EmailForm } from './SignIn';
import useHoneypot from './useHoneypot';

// "21.1K: 1500, 10K 1200" -> {"21.1K": 1500, "10K": 1200}
function parseFees(text) {
  const out = {};
  for (const part of text.split(/[,;\n]/)) {
    const m = /^\s*([\d.]+\s*K|[\w .]+?)\s*[:=-]?\s*₹?\s*([\d,]+)\s*$/i.exec(part);
    if (m) out[m[1].replace(/\s+/g, '').toUpperCase()] = Number(m[2].replace(/,/g, ''));
  }
  return out;
}

const STATUS = { pending: 'In review', approved: 'Approved', rejected: 'Not approved' };

export default function SubmitForm({ races }) {
  const { user, enabled, say } = useSession();
  const params = useSearchParams();
  const pre = params.get('race');
  const [tab, setTab] = useState(pre ? 'claim' : 'new');
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState([]);
  const [f, setF] = useState({ race: pre || '', is_organiser: true });
  const hp = useHoneypot();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const load = async () => {
    if (!user) return;
    const { data } = await supabase.from('submissions').select('id, kind, payload, race_id, status, review_note, created_at').order('created_at', { ascending: false });
    setMine(data || []);
  };
  useEffect(() => { load(); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled) return <p className="muted">Submissions open once accounts are switched on for this build.</p>;
  if (!user) {
    return (
      <section className="card card-pad" style={{ maxWidth: 440 }}>
        <h2>Sign in first</h2>
        <EmailForm intro="We email you a link, and tell you when your race is reviewed." />
      </section>
    );
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    if (hp.isBot()) { setTimeout(() => { setBusy(false); say('Sent for review. We will email you.'); }, 700); return; }
    let row;
    const race = races.find((r) => r.slug === f.race);
    if (tab === 'new') {
      row = { kind: 'new', payload: {
        name: f.name, city: f.city, state: f.state, organiser: f.organiser || null, official_url: f.official_url,
        date: f.date, distances: (f.distances || '').split(/[,\s]+/).filter(Boolean).map((d) => (/^\d+(\.\d+)?$/.test(d) ? `${d}K` : d.toUpperCase())),
        entry_price: parseFees(f.fees || ''), registration_opens: f.opens || null, registration_closes: f.closes || null,
        venue: f.venue || null, is_organiser: !!f.is_organiser, contact: f.contact || null } };
    } else {
      if (!race?.id) { say('Pick a race from the list.'); setBusy(false); return; }
      row = { kind: tab, race_id: race.id, payload: tab === 'claim'
        ? { role: f.role, contact: f.contact, proof_url: f.proof_url || null }
        : { date: f.edition_date, registration_opens: f.opens || null, registration_closes: f.closes || null,
            entry_price: parseFees(f.fees || ''), results_url: f.results_url || null, note: f.note || null } };
    }
    const { error } = await supabase.from('submissions').insert(row);
    setBusy(false);
    if (error) { say(error.message.includes('too many') ? 'That is the limit for today. Try again tomorrow.' : 'Could not send. Check the fields and try again.'); return; }
    say('Sent for review. We will email you.');
    setF({ race: '', is_organiser: true });
    load();
  }

  return (
    <>
      <div className="tabs" role="tablist">
        {[['new', 'Add a race'], ['claim', 'Claim a race'], ['update', 'Correct details']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <form className="card card-pad form" onSubmit={submit}>
        {hp.field}
        {tab === 'new' ? (
          <>
            <label className="field"><span>Race name</span><input required value={f.name || ''} onChange={set('name')} /></label>
            <div className="form-grid">
              <label className="field"><span>City</span><input required value={f.city || ''} onChange={set('city')} /></label>
              <label className="field"><span>State</span><input required value={f.state || ''} onChange={set('state')} /></label>
              <label className="field"><span>Race date</span><input type="date" required value={f.date || ''} onChange={set('date')} /></label>
              <label className="field"><span>Distances <small>e.g. 42.2, 21.1, 10</small></span><input required value={f.distances || ''} onChange={set('distances')} /></label>
              <label className="field"><span>Registration opens</span><input type="date" value={f.opens || ''} onChange={set('opens')} /></label>
              <label className="field"><span>Registration closes</span><input type="date" value={f.closes || ''} onChange={set('closes')} /></label>
            </div>
            <label className="field"><span>Official page or registration link</span><input type="url" required placeholder="https://" value={f.official_url || ''} onChange={set('official_url')} /></label>
            <div className="form-grid">
              <label className="field"><span>Entry fees <small>e.g. 21.1K: 1500, 10K: 1200</small></span><input value={f.fees || ''} onChange={set('fees')} /></label>
              <label className="field"><span>Start venue</span><input value={f.venue || ''} onChange={set('venue')} /></label>
              <label className="field"><span>Organiser</span><input value={f.organiser || ''} onChange={set('organiser')} /></label>
              <label className="field"><span>Contact phone or email</span><input value={f.contact || ''} onChange={set('contact')} /></label>
            </div>
            <label className="check"><input type="checkbox" checked={!!f.is_organiser} onChange={set('is_organiser')} /><span>I organise this race. Approved listings from organisers get the verified badge.</span></label>
          </>
        ) : (
          <>
            <label className="field"><span>Race</span>
              <select required value={f.race} onChange={set('race')}>
                <option value="">Choose a race</option>
                {races.map((r) => <option key={r.slug} value={r.slug}>{r.name} · {r.city}</option>)}
              </select>
            </label>
            {tab === 'claim' ? (
              <div className="form-grid">
                <label className="field"><span>Your role</span><input required placeholder="Race director" value={f.role || ''} onChange={set('role')} /></label>
                <label className="field"><span>Contact phone or email</span><input required value={f.contact || ''} onChange={set('contact')} /></label>
                <label className="field" style={{ gridColumn: '1 / -1' }}><span>Proof <small>a page on the official site that names you or this email</small></span><input type="url" placeholder="https://" value={f.proof_url || ''} onChange={set('proof_url')} /></label>
              </div>
            ) : (
              <div className="form-grid">
                <label className="field"><span>Edition date</span><input type="date" required value={f.edition_date || ''} onChange={set('edition_date')} /></label>
                <label className="field"><span>Entry fees</span><input placeholder="21.1K: 1500" value={f.fees || ''} onChange={set('fees')} /></label>
                <label className="field"><span>Registration opens</span><input type="date" value={f.opens || ''} onChange={set('opens')} /></label>
                <label className="field"><span>Registration closes</span><input type="date" value={f.closes || ''} onChange={set('closes')} /></label>
                <label className="field" style={{ gridColumn: '1 / -1' }}><span>Results link</span><input type="url" placeholder="https://" value={f.results_url || ''} onChange={set('results_url')} /></label>
                <label className="field" style={{ gridColumn: '1 / -1' }}><span>Anything else, with a source</span><textarea value={f.note || ''} onChange={set('note')} /></label>
              </div>
            )}
          </>
        )}
        <div><button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send for review'}</button></div>
      </form>

      {mine.length > 0 && (
        <>
          <h2 className="sec" style={{ marginTop: 20 }}>Your submissions</h2>
          <section className="card">
            <table className="tbl dl-table">
              <tbody>
                {mine.map((s) => (
                  <tr key={s.id}>
                    <td>{s.payload?.name || races.find((r) => r.id === s.race_id)?.name || 'Race'}<small>{{ new: 'New race', claim: 'Claim', update: 'Correction' }[s.kind]} · {s.created_at.slice(0, 10)}</small></td>
                    <td className="act"><span className={`reg reg-${s.status === 'approved' ? 'open' : s.status === 'rejected' ? 'closed' : 'opens'}`}>{STATUS[s.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
