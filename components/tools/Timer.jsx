'use client';
// Run-walk intervals. The time comes from the clock, not from counting ticks, so a slow phone does not drift.
import { useEffect, useRef, useState } from 'react';
import Clock from './Clock';
import { phaseAt } from '@/lib/tools';
import { showTime } from '@/lib/time';

const WORD = { run: 'Run', walk: 'Walk', done: 'Done' };

export default function Timer() {
  const [run, setRun] = useState(120);
  const [walk, setWalk] = useState(60);
  const [rounds, setRounds] = useState(8);
  const [since, setSince] = useState(null); // when it was last started; null while paused
  const [before, setBefore] = useState(0); // ms already run before that
  const [now, setNow] = useState(0);
  const sound = useRef(null);
  const last = useRef(null);

  const plan = { run, walk, rounds };
  const ms = before + (since ? Math.max(0, now - since) : 0);
  const p = phaseAt(ms / 1000, plan);
  const fresh = !since && !before;

  const beep = (kind) => {
    navigator.vibrate?.(kind === 'run' ? [200, 100, 200] : 400);
    const a = sound.current;
    if (!a) return;
    (kind === 'run' ? [0, 0.22] : kind === 'walk' ? [0] : [0, 0.22, 0.44]).forEach((at) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = kind === 'walk' ? 520 : 880;
      g.gain.value = 0.35;
      o.connect(g).connect(a.destination);
      o.start(a.currentTime + at); o.stop(a.currentTime + at + 0.16);
    });
  };

  useEffect(() => {
    if (!since) return;
    const tick = setInterval(() => setNow(Date.now()), 200);
    // The screen stays on while it runs; the lock is lost whenever the page is hidden.
    let lock = null;
    const hold = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}); };
  }, [since]);

  const mark = `${p.kind}${p.round}`;
  useEffect(() => {
    if (!since) return;
    if (last.current !== mark) { last.current = mark; beep(p.kind); }
    if (p.kind === 'done') { setBefore(p.whole * 1000); setSince(null); }
  }, [since, mark, p.kind, p.whole]);

  const start = () => {
    try { sound.current ??= new (window.AudioContext || window.webkitAudioContext)(); sound.current.resume(); } catch {}
    const t = Date.now();
    setNow(t); setSince(t);
  };
  const reset = () => { setSince(null); setBefore(0); last.current = null; };

  return (
    <div className="tool">
      <section className={`timer-face ${fresh ? '' : p.kind}`}>
        <span aria-live="assertive">{fresh ? 'Ready' : WORD[p.kind]}</span>
        <b role="timer">{showTime(Math.ceil(fresh ? run : p.left))}</b>
        <small>Round {p.round} of {rounds} · {showTime(Math.max(0, Math.ceil(p.whole - ms / 1000)))} left</small>
      </section>
      <div className="btn-row" style={{ justifyContent: 'center' }}>
        {since ? <button type="button" className="btn dark" onClick={() => { setBefore(ms); setSince(null); }}>Pause</button>
          : p.kind !== 'done' && <button type="button" className="btn dark" disabled={!run} onClick={start}>{fresh ? 'Start' : 'Go on'}</button>}
        {!fresh && <button type="button" className="btn" onClick={reset}>Start over</button>}
      </div>
      {fresh && (
        <section className="card card-pad tool-row">
          <div><h2>Run</h2><Clock label="Run" value={run} hours={false} onChange={setRun} /></div>
          <div><h2>Walk</h2><Clock label="Walk" value={walk} hours={false} onChange={setWalk} /></div>
          <div><h2>Rounds</h2><span className="clock"><input inputMode="numeric" aria-label="Rounds" value={rounds} onFocus={(e) => e.target.select()} onChange={(e) => setRounds(Math.max(1, Number(e.target.value.replace(/\D/g, '').slice(-2))))} /></span></div>
        </section>
      )}
      <p className="src">Two beeps to run, one to walk. Keep this page open: the screen stays on, but a locked phone stops the beeps.</p>
    </div>
  );
}
