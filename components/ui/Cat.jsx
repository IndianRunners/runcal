'use client';
import { useEffect, useRef, useState } from 'react';
import { buzz } from '@/lib/fx';

// Three pixel cats on the header's bottom line, in the gap before Search.
// Tap one to pet, feed or play with it, or to let them all nap: the browser remembers a nap.
const KEY = 'runcal:cat-nap';
const LEGS = ['...oo........oo...', '...oo........oo...'];
const BODY = ['..............o..o', '.o............oooo', 'o............ooeoe', 'o............oowwn', 'oo...oodoodoooow..', '.ooooooodoodoooo..', '..oooooodoodoooo..', '..oooooooooooooo..', '..owwwwwwwwwwwoo..'];
const POSE = {
  a: [...BODY, ...LEGS],
  b: [...BODY, '..oo.oo.....oo.oo.', '..o...o.....o...o.'],
  sit: ['.........o..o.....', '.........oooo.....', '........ooeoe.....', '........oowwn.....', '.........oow......', '........ooww......', '.......odoww......', '......oodoww......', '......ooooww......', '.o....oooooo......', '..oooooooowwo.....'],
  eat: ['..................', '.o................', 'o.................', 'o.................', 'oo...oodoodoo.....', '.oooooodoodooo.o.o', '..oooooodoodoooooo', '..ooooooooooooeooe', '..owwwwwwwwoooowwn', '...oo......oo.ooww', '...oo......oo.....'],
  nap: ['..................', '..................', '..................', '..................', '..................', '............o..o..', '.....oodoodooooo..', '...ooodoodoooooooo', '..oooodoodooodoodo', '..ooooooooooooowwn', '...oooooooooowww..'],
};
// name, coat, eyes, where it starts along the bar
const CATS = [
  { name: 'Adrak', coat: ['#e8944a', '#c56f2b', '#fbe6cf'], eye: '#23202a', home: 0.95 }, // ginger
  { name: 'Elaichi', coat: ['#9aa3b2', '#707a8c', '#eef1f6'], eye: '#23202a', home: 0.05 }, // grey
  { name: 'Mirch', coat: ['#4a4754', '#35323e', '#f4f1ea'], eye: '#ffd76a', home: 0.5 }, // tuxedo
];
const squares = (rows, c) => rows.map((r, y) => [...r].map((k, x) => (k === c ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');

function Frame({ pose, cat: { coat, eye }, className }) {
  return <g className={className}>{[['o', coat[0]], ['d', coat[1]], ['w', coat[2]], ['e', eye], ['n', '#e87a8b']].map(([c, fill]) => <path key={c} d={squares(POSE[pose], c)} fill={fill} />)}</g>;
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 36; // one cat, px, as .cat-lane has it

// call: { x, then, back } sends the cat to x (0 to 1, the first to the last place a cat fits) to eat or play there.
function Kitty({ cat, nap, held, call, hearts, onTap }) {
  const [c, setC] = useState({ x: cat.home, secs: 0, back: cat.home > 0.5, mode: 'sit' });
  useEffect(() => {
    if (!call) return;
    setC((p) => ({ x: call.x, face: call.back, back: call.x < p.x, secs: still() ? 0 : Math.max(0.5, Math.abs(call.x - p.x) * 6), mode: 'walk', then: call.then }));
  }, [call]);
  // Mostly it sits. Now and then it strolls a little way along.
  useEffect(() => {
    const busy = c.mode === 'walk' || c.mode === 'eat';
    if (!busy && (nap || held || still())) return undefined;
    const t = setTimeout(() => setC((p) => {
      if (p.mode === 'walk') return { ...p, mode: p.then || 'sit', back: p.then ? p.face : p.back, then: null };
      if (p.mode === 'eat') return { ...p, mode: 'sit' };
      const x = Math.random();
      return { x, back: x < p.x, secs: Math.max(2, Math.abs(x - p.x) * 22), mode: 'walk' };
    }), c.mode === 'walk' ? c.secs * 1000 : c.mode === 'eat' ? 5000 : 7000 + Math.random() * 7000);
    return () => clearTimeout(t);
  }, [c, nap, held]);
  const pose = nap ? 'nap' : c.mode;
  return (
    <div className="cat-lane" style={{ transform: `translateX(${(c.x * 100).toFixed(1)}%)`, transitionDuration: `${c.secs}s` }}>
      <button type="button" onClick={() => onTap(c.x)} aria-expanded={held} aria-label={`${cat.name} the cat`}>
        <svg viewBox="0 0 18 11" shapeRendering="crispEdges" aria-hidden="true" className={`cat-${pose}`} style={c.back ? { transform: 'scaleX(-1)' } : undefined}>
          {pose === 'walk' ? <><Frame pose="a" cat={cat} className="step-a" /><Frame pose="b" cat={cat} className="step-b" /></> : <Frame pose={pose} cat={cat} />}
        </svg>
        {hearts.map((h) => <i key={h.id} style={{ '--x': `${h.x}px` }} aria-hidden="true">♥</i>)}
      </button>
      {pose === 'eat' && <svg className="cat-bowl" viewBox="0 0 8 4" shapeRendering="crispEdges" aria-hidden="true"><path className="cat-food" d="M2 0h4v1h1v1H1V1h1z" fill="#a8683a" /><path d="M0 2h8v1H7v1H1V3H0z" fill="#3b7dd8" /></svg>}
    </div>
  );
}

export default function Cat() {
  const bar = useRef(null);
  const [ready, setReady] = useState(false);
  const [nap, setNap] = useState(false);
  const [menu, setMenu] = useState(null); // { i, x }: whose menu is open, and where
  const [calls, setCalls] = useState([]);
  const [hearts, setHearts] = useState([]);
  const [yarn, setYarn] = useState(null);
  useEffect(() => { try { setNap(localStorage.getItem(KEY) === '1'); } catch {} setReady(true); }, []);
  useEffect(() => {
    if (!menu) return undefined;
    const shut = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !bar.current?.contains(e.target)) setMenu(null); };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, [menu]);
  useEffect(() => { if (!yarn) return undefined; const t = setTimeout(setYarn, 6000, null); return () => clearTimeout(t); }, [yarn]);
  if (!ready) return null;

  const setNaps = (n) => { setNap(n); try { localStorage.setItem(KEY, n ? '1' : '0'); } catch {} };
  const pet = () => { buzz(); setHearts((h) => [...h.slice(-7), { id: Math.random(), i: menu.i, x: Math.random() * 40 - 20 }]); };
  // Dinner is for everyone: they line up, each at its own bowl, closer together on a phone.
  const feed = () => {
    const w = bar.current.clientWidth - W, room = w - 16, gap = Math.min(56, room / 2); // 16 for the last bowl
    const from = Math.max(0, Math.min(menu.x * w - gap, room - 2 * gap));
    setCalls(CATS.map((_, i) => ({ x: (from + i * gap) / w, then: 'eat', back: false })));
    setNaps(false); setMenu(null);
  };
  // The yarn rolls to the emptier side and the cat runs after it.
  const play = () => {
    const w = bar.current.clientWidth - W, right = menu.x < 0.5;
    const to = right ? w + W - 14 : 0;
    setYarn({ id: Math.random(), from: menu.x * w + W / 2, to });
    setCalls(CATS.map((_, i) => (i === menu.i ? { x: (right ? w - 14 : 14) / w, then: 'sit', back: !right } : null)));
    setNaps(false); setMenu(null);
  };
  const who = menu && CATS[menu.i].name;
  // Under its cat, but always wholly on the screen.
  const menuLeft = () => {
    const { left, width } = bar.current.getBoundingClientRect();
    return Math.max(124, Math.min(left + menu.x * (width - W) + W / 2, document.documentElement.clientWidth - 124)) - left;
  };
  return (
    <div className="cat" ref={bar}>
      {CATS.map((c, i) => <Kitty key={c.name} cat={c} nap={nap} held={menu?.i === i} call={calls[i]} hearts={hearts.filter((h) => h.i === i)} onTap={(x) => setMenu(menu?.i === i ? null : { i, x })} />)}
      {yarn && <svg key={yarn.id} className="cat-yarn" style={{ '--from': `${yarn.from}px`, '--to': `${yarn.to}px` }} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true"><path d="M2 0h3v1h1v1h1v3H6v1H5v1H2V6H1V5H0V2h1V1h1z" fill="#d9486e" /><path d="M2 1h1v1h1v1h1v1h1v1H5V4H4V3H3V2H2zM1 3h1v1h1v1h1v1H3V5H2V4H1z" fill="#f6a5ba" /></svg>}
      {menu && (
        <div className="cat-menu" role="group" aria-label={who} style={{ left: menuLeft() }}>
          <b>{who}</b>
          <button type="button" onClick={pet}>Pet</button>
          <button type="button" onClick={feed}>Feed</button>
          {!still() && <button type="button" onClick={play}>Play</button>}
          <button type="button" onClick={() => { setNaps(!nap); setMenu(null); }}>{nap ? 'Wake' : 'Nap'}</button>
        </div>
      )}
    </div>
  );
}
