'use client';
import { useEffect, useState } from 'react';

// A pixel cat on the edge of the tab bar, or of the footer on a wide screen.
// Tap it and it naps, for as long as you like: the browser remembers.
const KEY = 'runcal:cat-nap';
const LEGS = ['...oo........oo...', '...oo........oo...'];
const BODY = ['..............o..o', '.o............oooo', 'o............ooeoe', 'o............oowwn', 'oo...oodoodoooow..', '.ooooooodoodoooo..', '..oooooodoodoooo..', '..oooooooooooooo..', '..owwwwwwwwwwwoo..'];
const POSE = {
  a: [...BODY, ...LEGS],
  b: [...BODY, '..oo.oo.....oo.oo.', '..o...o.....o...o.'],
  sit: ['.........o..o.....', '.........oooo.....', '........ooeoe.....', '........oowwn.....', '.........oow......', '........ooww......', '.......odoww......', '......oodoww......', '......ooooww......', '.o....oooooo......', '..oooooooowwo.....'],
  nap: ['..................', '..................', '..................', '..................', '..................', '............o..o..', '.....oodoodooooo..', '...ooodoodoooooooo', '..oooodoodooodoodo', '..ooooooooooooowwn', '...oooooooooowww..'],
};
const COATS = [['#e8944a', '#c56f2b', '#fbe6cf'], ['#9aa3b2', '#707a8c', '#eef1f6'], ['#4a4754', '#35323e', '#f4f1ea']]; // ginger, grey, tuxedo
const squares = (rows, c) => rows.map((r, y) => [...r].map((k, x) => (k === c ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');

function Frame({ pose, coat, className }) {
  return <g className={className}>{[['o', coat[0]], ['d', coat[1]], ['w', coat[2]], ['e', coat === COATS[2] ? '#ffd76a' : '#23202a'], ['n', '#e87a8b']].map(([c, fill]) => <path key={c} d={squares(POSE[pose], c)} fill={fill} />)}</g>;
}

export default function Cat() {
  const [cat, setCat] = useState(null); // { x: 0 to 1 along the bar, secs, back, mode }
  const [nap, setNap] = useState(false);
  useEffect(() => { try { setNap(localStorage.getItem(KEY) === '1'); } catch {} setCat({ x: 0.7, secs: 0, back: true, mode: 'sit' }); }, []);
  // Mostly it sits. Now and then it strolls a little way along.
  useEffect(() => {
    if (!cat || nap || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setTimeout(() => setCat((c) => {
      if (c.mode === 'walk') return { ...c, mode: 'sit' };
      const x = Math.random() * 0.9 + 0.02;
      return { x, back: x < c.x, secs: Math.max(2, Math.abs(x - c.x) * 22), mode: 'walk' };
    }), cat.mode === 'walk' ? cat.secs * 1000 : 7000 + Math.random() * 7000);
    return () => clearTimeout(t);
  }, [cat, nap]);
  if (!cat) return null;
  const coat = COATS[Math.floor((Date.now() + 198e5) / 864e5) % COATS.length]; // a new one each day in India
  const tap = () => { const n = !nap; setNap(n); setCat((c) => ({ ...c, mode: 'sit' })); try { localStorage.setItem(KEY, n ? '1' : '0'); } catch {} };
  const walking = !nap && cat.mode === 'walk';
  return (
    <div className="cat">
      <div style={{ transform: `translateX(${(cat.x * 100).toFixed(1)}%)`, transitionDuration: `${cat.secs}s` }}>
        <button type="button" onClick={tap} aria-pressed={nap} aria-label="Let the cat nap">
          <svg viewBox="0 0 18 11" shapeRendering="crispEdges" aria-hidden="true" style={cat.back ? { transform: 'scaleX(-1)' } : undefined}>
            {walking ? <><Frame pose="a" coat={coat} className="step-a" /><Frame pose="b" coat={coat} className="step-b" /></> : <Frame pose={nap ? 'nap' : 'sit'} coat={coat} />}
          </svg>
        </button>
      </div>
    </div>
  );
}
