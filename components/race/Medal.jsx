'use client';
// The race as a medal to turn in the hand. Drawn on this device; nothing is uploaded.
import { useEffect, useRef, useState } from 'react';
import { FINISH_SIZES } from '@/lib/finishcard';
import { medalBack, medalFace } from '@/lib/medal';
import { shareCard } from '@/lib/share';
import { film } from '@/lib/wrapcard';

const SPIN = 5200;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export default function Medal({ c, f, size, clear, file }) {
  const under = useRef(null), canvas = useRef(null), scene = useRef(null);
  const hand = useRef({ turn: -2.6, tip: 0, speed: 0, face: 0, held: null, filming: false, wake: () => {} });
  const [state, setState] = useState('loading'); // loading, ready, none (no 3D on this device)
  const [metal, setMetal] = useState('gold');
  const [ribbon, setRibbon] = useState('#17694c');
  const [clip, setClip] = useState(null);
  const [filming, setFilming] = useState(false);
  const [note, setNote] = useState('');
  const [W, H] = FINISH_SIZES[size];

  useEffect(() => {
    let gone = false, raf = 0, last = 0, seen = true;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, h = hand.current;
    if (still) h.turn = 0;
    // Let go, it swings to the nearer face like a thing with weight, then sways a little.
    const tick = (now) => {
      raf = 0;
      const dt = Math.min(0.04, (now - last) / 1000 || 0.016);
      last = now;
      if (h.filming || !seen) return;
      if (!h.held) {
        const goal = h.face * Math.PI + (still ? 0 : Math.sin(now / 1500) * 0.3);
        if (still) h.turn = goal;
        else { h.speed += ((goal - h.turn) * 14 - h.speed * 4.2) * dt; h.turn += h.speed * dt; }
        h.tip *= still ? 0 : 1 - Math.min(1, dt * 4);
      }
      scene.current?.draw(h.turn, h.tip);
      if (!still || h.held) h.wake();
    };
    h.wake = () => { if (!raf && !gone) raf = requestAnimationFrame(tick); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) h.wake(); });
    io.observe(canvas.current);
    import('./medalScene').then(({ medalScene }) => { if (!gone) { scene.current = medalScene(canvas.current); setState('ready'); } }).catch(() => { if (!gone) setState('none'); });
    return () => { gone = true; cancelAnimationFrame(raf); io.disconnect(); scene.current?.stop(); scene.current = null; };
  }, []);

  useEffect(() => { if (state === 'ready') { scene.current.size(W, H); hand.current.wake(); } }, [state, W, H]);
  useEffect(() => { if (state === 'ready') { scene.current.metal([medalFace(c, f), medalFace(c, f, true)], metal); hand.current.wake(); } }, [state, c, f, metal]);
  useEffect(() => { if (state === 'ready') { scene.current.ribbon(ribbon); hand.current.wake(); } }, [state, ribbon]);
  useEffect(() => { medalBack(under.current.getContext('2d'), c, size, clear, f); }, [c, f, size, clear]);
  useEffect(() => { setClip(null); }, [c, f, size, metal, ribbon]);

  const grab = (e) => { e.currentTarget.setPointerCapture(e.pointerId); hand.current.held = [e.clientX, e.clientY, e.timeStamp]; hand.current.speed = 0; };
  const move = (e) => {
    const h = hand.current;
    if (!h.held) return;
    const [x, y, t] = h.held, dx = (e.clientX - x) * 0.012;
    h.turn += dx; h.tip = Math.max(-0.5, Math.min(0.5, h.tip + (e.clientY - y) * 0.006));
    h.speed = h.speed * 0.5 + (dx / Math.max(0.008, (e.timeStamp - t) / 1000)) * 0.5;
    h.held = [e.clientX, e.clientY, e.timeStamp];
    h.wake();
  };
  // A flick carries it on: it settles on the face it would have reached.
  const drop = () => { const h = hand.current; if (!h.held) return; h.held = null; h.face = Math.round((h.turn + h.speed * 0.28) / Math.PI); h.wake(); };

  // One picture out of the two canvases. The 3D one is kept only until the frame ends, so it is drawn here and now.
  const both = (x, turn, tip) => { scene.current.draw(turn, tip); x.drawImage(under.current, 0, 0); x.drawImage(canvas.current, 0, 0); };
  const share = async (blob) => { if (await shareCard(blob, `${file}-medal`) === 'saved') setNote('Saved to your downloads.'); };
  const picture = () => { const cv = document.createElement('canvas'); [cv.width, cv.height] = [W, H]; both(cv.getContext('2d'), hand.current.turn, hand.current.tip); cv.toBlob(share, 'image/png'); };
  const canFilm = typeof window !== 'undefined' && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
  // Recording outlasts the tap that began it, so a phone's share sheet waits for a second one.
  const video = async () => {
    if (clip) { share(clip); return; }
    const h = hand.current;
    setFilming(true); setNote(''); h.filming = true;
    medalBack(under.current.getContext('2d'), c, size, false, f); // a video cannot be see-through
    try { setClip(await film([W, H], SPIN, (x, t) => both(x, ease(Math.min(1, t / (SPIN - 900))) * Math.PI * 2 + Math.sin(t / 700) * 0.12, 0))); } catch (e) { setNote(e.message || 'Could not make the video.'); }
    if (under.current) medalBack(under.current.getContext('2d'), c, size, clear, f);
    h.filming = false; h.face = 0; h.turn = 0; h.speed = 0;
    setFilming(false); h.wake();
  };

  return (
    <div className="medal">
      <div className={`medal-view${clear ? ' see-through' : ''}`} style={{ aspectRatio: `${W} / ${H}` }}>
        <canvas ref={under} width={W} height={H} aria-hidden="true" />
        <canvas ref={canvas} role="img" aria-label={`A medal: ${c.race}, ${c.dist}`} onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />
        {state !== 'ready' && <p role="status">{state === 'loading' ? 'Striking your medal…' : 'This device cannot draw the medal. Choose another look.'}</p>}
      </div>
      {state === 'ready' && <>
        <div className="finish-opts">
          <div className="chips" role="radiogroup" aria-label="Metal">
            {[['gold', 'Gold'], ['silver', 'Silver'], ['black', 'Black']].map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={metal === k} className={metal === k ? 'on' : ''} disabled={filming} onClick={() => setMetal(k)}>{label}</button>)}
          </div>
          <label className="check small"><input type="color" value={ribbon} disabled={filming} onChange={(e) => setRibbon(e.target.value)} /><span>Ribbon</span></label>
        </div>
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={filming} onClick={picture}>Save or share</button>
          {canFilm && <button type="button" className="btn" disabled={filming} onClick={video}>{filming ? 'Recording…' : clip ? 'Share video' : 'Make a video'}</button>}
          <button type="button" className="btn ghost" disabled={filming} onClick={() => { hand.current.face += 1; hand.current.wake(); }}>Turn it over</button>
        </div>
      </>}
      <p className="muted small" role="status">{note}</p>
    </div>
  );
}
