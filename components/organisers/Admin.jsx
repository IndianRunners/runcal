'use client';
// Review queue. RLS shows other people's submissions only to admins, and the
// approve/reject functions check is_admin() again, so this page holds no secrets.
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { SignInForm } from '@/components/account/SignIn';

export default function Admin() {
  const { user, ready, say } = useSession();
  const [rows, setRows] = useState(null);
  const [note, setNote] = useState({});
  const [traps, setTraps] = useState([]);

  const load = async () => {
    const { data } = await supabase.from('submissions').select('*, races(name, slug)').eq('status', 'pending').order('created_at');
    setRows(data || []);
    const t = await supabase.from('bot_traps').select('*').order('hits', { ascending: false }).limit(20);
    setTraps(t.data || []);
  };
  useEffect(() => { if (user) load(); }, [user]);

  if (!supabase) return <p className="muted">Accounts are not switched on for this build.</p>;
  if (!ready) return null;
  if (!user) return <section className="card card-pad" style={{ maxWidth: 440 }}><h2>Sign in</h2><SignInForm /></section>;

  const act = async (fn, id) => {
    const { error } = await supabase.rpc(fn, { p_id: id, p_note: note[id] || null });
    say(error ? error.message : fn === 'approve_submission' ? 'Approved. It appears after the next build.' : 'Rejected.');
    load();
  };

  return (
    <>
      <header className="page-head"><h1>Review queue</h1><p>Pending submissions, oldest first. Only admins see other people’s submissions here.</p></header>
      <section className="card">
        {rows === null ? <p className="muted card-pad">Loading…</p> : rows.length === 0 ? <p className="muted card-pad">Nothing waiting.</p> : rows.map((s) => (
          <div key={s.id} className="queue-item">
            <strong>{{ new: 'New race', claim: 'Claim', update: 'Correction' }[s.kind]}: {s.payload?.name || s.races?.name}</strong>
            <small className="muted">{s.created_at.slice(0, 16).replace('T', ' ')}</small>
            <pre>{JSON.stringify(s.payload, null, 2)}</pre>
            <input className="select" style={{ width: '100%' }} placeholder="Note to the submitter (optional)" value={note[s.id] || ''} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
            <div className="btn-row">
              <button className="btn primary small" onClick={() => act('approve_submission', s.id)}>Approve</button>
              <button className="btn small" onClick={() => act('reject_submission', s.id)}>Reject</button>
            </div>
          </div>
        ))}
      </section>
      {traps.length > 0 && (
        <>
          <h2 className="sec" style={{ marginTop: 20 }}>Bots caught in the trap</h2>
          <section className="card"><table className="tbl dl-table"><tbody>
            {traps.map((t) => <tr key={t.user_agent}><td style={{ fontWeight: 450, wordBreak: 'break-all' }}>{t.user_agent || '(empty)'}<small>last {t.last_seen.slice(0, 10)}</small></td><td className="act">{t.hits}</td></tr>)}
          </tbody></table></section>
        </>
      )}
    </>
  );
}
