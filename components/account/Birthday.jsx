'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { BDAY_GOALS, nextBirthday } from '@/lib/birthday';

// Their birthday and what they want to do for it. Strava does not share a
// birthday, so it is asked once. Kept apart from the profile: only they read it.
export default function Birthday() {
  const { user, say } = useSession();
  const [row, setRow] = useState(undefined);
  const [day, setDay] = useState('');
  const [goal, setGoal] = useState(null);
  const was = useRef(null); // the goal as saved
  const line = useRef(Promise.resolve()); // one save after another: leaving the date to tap a goal starts two at once
  useEffect(() => {
    if (!supabase || !user) return;
    supabase.from('profile_private').select('birthday, bday_goal').maybeSingle()
      .then(({ data, error }) => { if (error) return; setRow(data || null); setDay(data?.birthday || ''); setGoal(data?.bday_goal || null); was.current = data?.bday_goal || null; });
  }, [user]);
  if (row === undefined) return null;
  const nb = row?.birthday && row.birthday === day ? nextBirthday(day) : null;

  const save = (next) => { line.current = line.current.then(() => put(next)); };
  const put = async (next) => {
    const { error } = await supabase.from('profile_private').upsert({ user_id: user.id, birthday: next.day || null, bday_goal: next.goal, updated_at: new Date().toISOString() });
    if (error) { say(/check/.test(error.message) ? 'That birthday does not look right.' : 'Could not save. Try again.'); setGoal(was.current); return; }
    was.current = next.goal;
    setRow({ birthday: next.day, bday_goal: next.goal });
    say('Saved.');
  };

  return (
    <section className="card card-pad bday" style={{ marginBottom: 16 }} aria-labelledby="bday-title">
      <h2 id="bday-title">🎂 Birthday</h2>
      {nb && <p className="bday-count"><b>{nb.days === 0 ? 'Today!' : `${nb.days} ${nb.days === 1 ? 'day' : 'days'}`}</b> {nb.days === 0 ? `You turn ${nb.turns}. Happy birthday 🎉` : `until you turn ${nb.turns}`}</p>}
      <p className="muted" style={{ margin: '4px 0 10px' }}>Only you see it. Pick what you want to do, and your dashboard counts it down from two weeks before.</p>
      <label className="field" style={{ maxWidth: 220 }}><span>Your birthday</span>
        <input type="date" min="1920-01-01" max="2021-12-31" value={day} onChange={(e) => setDay(e.target.value)} onBlur={() => day !== (row?.birthday || '') && save({ day, goal })} />
      </label>
      {day && (
        <div className="chips" role="radiogroup" aria-label="Birthday goal" style={{ marginTop: 10 }}>
          {BDAY_GOALS.map(([v, l, h]) => (
            <button key={v} type="button" role="radio" aria-checked={goal === v} title={h} className={goal === v ? 'on' : ''}
              onClick={() => { const g = goal === v ? null : v; setGoal(g); save({ day, goal: g }); }}>{l}</button>
          ))}
        </div>
      )}
      {day && goal && <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>{BDAY_GOALS.find(([v]) => v === goal)[2]}.</p>}
    </section>
  );
}
