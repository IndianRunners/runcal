'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buzz, celebrate } from '@/lib/fx';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { todayIST } from '@/lib/dates';
import { MOODS, thoughts, quiet, fresh } from '@/lib/feel';
import { RUN_TYPES } from '@/lib/plan';
import { PETS, NEEDS, wake, asker, wants, turnsDown, alone, pastime, together, favourite, sleepy, begs, races, dayKind } from '@/lib/pets';

// Three pixel cats and a golden retriever on the header's bottom line, in the gap before Search.
// Each has its own character and gets on with its own day, or with the others. Now and then one asks
// for something; if nobody comes, it sees to itself.
const KEY = 'runcal:pets', SAID = 'runcal:pets-said', MOOD = 'runcal:mood';
const stored = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const CAT_BODY = ['..............o..o', '.o............oooo', 'o............ooeoe', 'o............oowwn', 'oo...oodoodoooow..', '.ooooooodoodoooo..', '..oooooodoodoooo..', '..oooooooooooooo..', '..owwwwwwwwwwwoo..'];
const DOG_BODY = ['..............oooo....', '.............ooooooo..', 'w............ddooeoo..', 'ww...........ddoooooon', '.ow..........ddoowwwww', '.oooooooooooooooowt...', '..oooooooooooooowww...', '..ooooooooooooowwww...', '..oooooooooooooowww...', '..ooowwwwwwwwooooww...'];
const DOG_SIT = ['.........oooo.........', '........ooooooo.......', '........ddooeoo.......', '........ddoooooon.....', '........ddoowwww......', '........oooowwt.......', '.......oooooww........', '......oooooowww.......', '.....ooooooowww.......'];
// A pose is one frame, or two that take turns.
const POSES = {
  cat: {
    walk: [[...CAT_BODY, '...oo........oo...', '...oo........oo...'], [...CAT_BODY, '..oo.oo.....oo.oo.', '..o...o.....o...o.']],
    sit: [
      ['.........o..o.....', '.........oooo.....', '........ooeoe.....', '........oowwn.....', '.........oow......', '........ooww......', '.......odoww......', '......oodoww......', '......ooooww......', '.o....oooooo......', '..oooooooowwo.....'],
      ['.........o..o.....', '.........oooo.....', '........oodod.....', '........oowwn.....', '.........oow......', '........ooww......', '.......odoww......', '.o....oodoww......', 'o.....ooooww......', 'o.....oooooo......', '.ooooooooowwo.....'],
    ],
    loaf: [
      ['', '', '', '', '............o..o..', '............oooo..', '...ooooooo.ooeoe..', '..oodoodoooooowwn.', '.oodoodooooooooww.', '.oooooooooooooooo.', '..oowwwwwwwwwwoo..'],
      ['', '', '', '', '............o..o..', '............oooo..', '...ooooooo.oodod..', '..oodoodoooooowwn.', '.oodoodooooooooww.', '.oooooooooooooooo.', '..oowwwwwwwwwwoo..'],
    ],
    eat: [['', '.o................', 'o.................', 'o.................', 'oo...oodoodoo.....', '.oooooodoodooo.o.o', '..oooooodoodoooooo', '..ooooooooooooeooe', '..owwwwwwwwoooowwn', '...oo......oo.ooww', '...oo......oo.....']],
    groom: [
      ['.........o..o.....', '.........oooo.....', '........oodod.....', '........oowwno....', '.........ooowo....', '........ooww......', '.......odoww......', '......oodoww......', '......ooooww......', '.o....oooooo......', '..oooooooowwo.....'],
      ['', '.........o..o.....', '.........oooo.....', '........oodod.....', '........oowwno....', '........ooowwo....', '.......odoww......', '......oodoww......', '......ooooww......', 'o.....oooooo......', '.ooooooooowwo.....'],
    ],
    bow: [['..o...............', '.o................', '.o................', '..ooo.............', '..ooooo...........', '..oodooo....o..o..', '..oooodoo...oooo..', '..ooooooooooeooe..', '..oo.ooooooooowwn.', '..oo..ooooooooooo.', '..oo....wwwwwwooo.']],
    nap: [['', '', '', '', '', '............o..o..', '.....oodoodooooo..', '...ooodoodoooooooo', '..oooodoodooodoodo', '..ooooooooooooowwn', '...oooooooooowww..']],
  },
  dog: {
    walk: [[...DOG_BODY, '..ooo........ooo......', '..oo..........oo......', '..ww..........ww......'], [...DOG_BODY, '..ooo........oooo.....', '.oo.oo......oo..oo....', '.w...w......w....w....']],
    sit: [[...DOG_SIT, '....oooooooowww.......', '....ooooooooowo.......', 'ww..oooooooo.oo.......', '.wwooooooooo.www......'], [...DOG_SIT, 'w...oooooooowww.......', 'ww..ooooooooowo.......', '.wwooooooooo.oo.......', '....oooooooo.www......']],
    eat: [['', '', 'w.....................', 'ww....................', '.ow...................', '.ooooooooooooo........', '..ooooooooooooooo.....', '..ooooooooooooddooo...', '..ooooooooooooddoeoo..', '..ooowwwwwwwooddoooon.', '..ooo.......ooo.owww..', '..oo.........oo.......', '..ww.........ww.......']],
    bow: [['..w...................', '.ww...................', '.ow...................', '..oooo................', '..ooooooo.............', '..oooooooo...oooo.....', '..oooooooooooooooo....', '..oooooooooooddooeoo..', '..ooo.oooooooddoooooon', '..ooo..ooooooddoowwww.', '..oo....wwooooowwt....', '..oo.......ooooooo....', '..ww........wwwwwww...']],
    nap: [['', '', '', '', '', '', '', '', '......oooooooo........', '...ooooooooooooooo....', '..oooooooooooooddooo..', '..oooooooooooooddoooon', '.wwoooowwwwwwoooowwww.']],
  },
};
// A trot is a walk on the spot, and a roll is one upside down. A swat is a wash with the eyes open.
// A dog neither loafs nor washes: it sits.
POSES.cat.swat = [POSES.cat.sit[0], POSES.cat.groom[0].map((r) => r.replace('oodod', 'ooeoe'))];
for (const k of Object.values(POSES)) { k.trot = k.walk; k.loaf ||= k.sit; k.groom ||= k.sit; k.swat ||= k.walk; k.roll = k.walk.map((f) => [...f].reverse()); }
const squares = (rows, c) => rows.map((r, y) => [...r].map((k, x) => (k === c ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
const Frame = ({ rows, pet: { coat, eye, kind }, className }) => (
  <g className={className}>{[['o', coat[0]], ['d', coat[1]], ['w', coat[2]], ['e', eye], ['n', kind === 'dog' ? eye : '#e87a8b'], ['t', '#ee6f86']].map(([c, fill]) => <path key={c} d={squares(rows, c)} fill={fill} />)}</g>
);
// What a pet asks for, drawn in its thought bubble.
const ICON = {
  food: <><path d="M3 5h6v2H3z" fill="#a8683a" /><path d="M1 7h10l-1 4H2z" fill="#3b7dd8" /></>,
  water: <path d="M6 1c2 3 4 4.5 4 7a4 4 0 0 1-8 0c0-2.500 2-4 4-7z" fill="#3f9be0" />,
  pet: <path d="M6 11 1.500 6.300a2.600 2.600 0 0 1 4.500-3 2.600 2.600 0 0 1 4.500 3z" fill="#ee4f7b" />,
  play: <><circle cx="6" cy="6" r="4.500" fill="#d9486e" /><path d="M2.500 4.500c3 0 5 2 5.500 5.500M5 2c3 .5 5 2.500 5.500 5" stroke="#f6a5ba" fill="none" /></>,
};
const Ball = (p) => <svg viewBox="0 0 12 12" aria-hidden="true" {...p}>{ICON.play}</svg>;

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const between = ([a, b]) => a + Math.random() * (b - a);
const keepIn = (x) => Math.min(1, Math.max(0, x));

// x runs 0 to 1, from the first to the last place it fits. todo: a list of steps, each a walk
// { to, run, carry, back } or a pose held in place { mode, secs, item, back, hop, heart }.
function Pet({ pet, home, room, where, look, nap, held, want, todo, hearts, onTap }) {
  const [a, setA] = useState({ x: home, secs: 0, back: home > 0.5, mode: pet.rest, next: [] });
  // Free to join in: at rest or dozing, not asked to sleep, not asking, not being looked after.
  where.current[pet.name] = { x: a.x, free: !nap && !held && !want && (a.mode === pet.rest || a.mode === 'nap') && !a.next.length };
  const step = useCallback((p, [s, ...next]) => {
    if (!s) return { ...p, mode: pet.rest, secs: 0, item: null, carry: false, run: false, hop: false, heart: false, next: [] };
    if (s.to === undefined) return { ...p, secs: 0, carry: false, run: false, hop: false, heart: false, item: null, ...s, hold: s.secs, next };
    const x = keepIn(s.to), secs = still() ? 0 : s.secs || Math.max(0.3, (Math.abs(x - p.x) * room) / (pet.speed * (s.run || 1)));
    return { x, back: s.back ?? (x === p.x ? p.back : x < p.x), secs, run: s.run > 1, carry: s.carry, mode: 'walk', hop: false, heart: false, item: null, next };
  }, [pet, room]);
  const lane = useRef(null);
  const here = () => { const el = lane.current; return keepIn((el.firstChild.getBoundingClientRect().left - el.parentNode.getBoundingClientRect().left) / room); };
  // Called away in the middle of a walk, it sets off from where it is.
  useEffect(() => { if (todo) { const x = here(); setA((p) => step(p.mode === 'walk' ? { ...p, x } : p, todo)); } }, [todo]); // eslint-disable-line
  // Left alone, each does what is in its nature.
  useEffect(() => {
    const resting = a.mode === pet.rest && !a.next.length;
    if (resting && (nap || held || want || still())) return undefined;
    const t = setTimeout(() => setA((p) => {
      if (!resting) return step(p, p.next);
      if (Math.random() < sleepy(pet, new Date().getHours(), dayKind(todayIST()))) return step(p, [{ mode: 'nap', secs: between([15, 40]) }]);
      if (Math.random() < (pet.zooms || 0)) return step(p, [{ to: p.x < 0.5 ? 1 : 0, run: 3 }, { to: p.x, run: 3 }]);
      if (Math.random() < 0.5) return step(p, pastime(pet, p.x));
      return step(p, [{ to: p.x + (Math.random() - 0.5) * 0.7 }]);
    }), (resting ? between(pet.idle) : a.mode === 'walk' ? a.secs : a.hold) * 1000);
    return () => clearTimeout(t);
  }, [a, nap, held, want]); // eslint-disable-line
  // Tapped on the move, it stops where it is.
  const tap = () => {
    const x = here();
    setA((p) => (p.mode === 'walk' ? { ...step(p, []), x } : { ...p, next: [] }));
    onTap(a.mode === 'walk' ? x : a.x);
  };
  const pose = nap ? 'nap' : want && a.mode === 'nap' ? pet.rest : a.mode, frames = POSES[pet.kind][pose], rows = POSES[pet.kind].walk[0], happy = want || a.heart || hearts.length > 0;
  // At rest, it turns to face the pointer.
  const back = look !== null && !pet.aloof && a.mode === pet.rest && !a.next.length ? look < a.x : a.back;
  return (
    <div className="cat-lane" ref={lane} style={{ right: pet.w, '--blink': `${4 + pet.w / 20 + pet.speed / 30}s`, '--gait': `${(12 / pet.speed).toFixed(2)}s`, transform: `translateX(${(a.x * 100).toFixed(1)}%)`, transitionDuration: `${a.mode === 'walk' ? a.secs : 0}s` }}>
      <button type="button" style={{ width: pet.w }} onClick={tap} aria-expanded={held} aria-label={`${pet.name}, ${pet.about}${want ? `. ${pet.says[want]}` : ''}`}>
        <span className={`cat-body cat-${pose} is-${pet.kind}${a.run ? ' is-fast' : ''}${happy ? ' is-happy' : ''}${a.hop ? ' is-hop' : ''}`} style={back ? { transform: 'scaleX(-1)' } : undefined}>
          <svg viewBox={`0 0 ${rows[0].length} ${rows.length}`} width={pet.w} height={rows.length * 2} shapeRendering="crispEdges" aria-hidden="true">
            {frames.length > 1 ? <><Frame rows={frames[0]} pet={pet} className="step-a" /><Frame rows={frames[1]} pet={pet} className="step-b" /></> : <Frame rows={frames[0]} pet={pet} />}
          </svg>
          {a.carry && <Ball className="cat-mouth" />}
          {pose === 'eat' && a.item && <svg className="cat-bowl" viewBox="0 0 8 4" shapeRendering="crispEdges" aria-hidden="true"><path className="cat-food" d="M2 0h4v1h1v1H1V1h1z" fill={a.item === 'water' ? '#8fd0f5' : '#a8683a'} /><path d="M0 2h8v1H7v1H1V3H0z" fill="#3b7dd8" /></svg>}
        </span>
        {want && !held && <span className="cat-want" aria-hidden="true"><svg viewBox="0 0 12 12">{ICON[want]}</svg></span>}
        {pose === 'nap' && <span className="cat-z" aria-hidden="true">z</span>}
        {a.heart && <i className="is-slow" style={{ '--x': '0px' }} aria-hidden="true">♥</i>}
        {hearts.map((h) => <i key={h.id} style={{ '--x': `${h.x}px` }} aria-hidden="true">♥</i>)}
      </button>
    </div>
  );
}

export default function Pets() {
  const bar = useRef(null), where = useRef({}), pats = useRef(0);
  const [state, setState] = useState(null); // what each one last had, and whether it naps
  const [width, setWidth] = useState(0);
  const [now, setNow] = useState(0);
  const [menu, setMenu] = useState(null); // { name, x, line }
  const [todo, setTodo] = useState({});
  const [hearts, setHearts] = useState([]);
  const [ball, setBall] = useState(null);
  const [look, setLook] = useState(null); // where along the gap the mouse is, while it is near the header
  const came = useRef(0), greeted = useRef(false);
  const { user, rsvps } = useSession();
  const hush = useRef(0), moodNow = useRef(null), menuNow = useRef(null);
  const [mood, setMood] = useState(null); // how the runner said they feel today
  const [spoken, setSpoken] = useState(null); // { name, x, text, calm }: the one thing said on this visit, and whether it is up

  useEffect(() => {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      // The old single switch: whoever had the cats asleep finds everyone asleep.
      if (!saved && localStorage.getItem('runcal:cat-nap') === '1') saved = Object.fromEntries(PETS.map((p) => [p.name, { nap: true }]));
    } catch {}
    const m = stored(MOOD);
    if (m?.day === todayIST() && MOODS[m.mood]) setMood(m.mood); else if (m) try { localStorage.removeItem(MOOD); } catch {}
    setState(wake(saved, Date.now())); setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 3000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (state) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }, [state]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(bar.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!menu) return undefined;
    const shut = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !bar.current?.contains(e.target)) setMenu(null); };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, [menu]);
  useEffect(() => { if (!hearts.length) return undefined; const t = setTimeout(setHearts, 1500, []); return () => clearTimeout(t); }, [hearts]);
  useEffect(() => { if (!ball) return undefined; const t = setTimeout(setBall, ball.secs * 1000, null); return () => clearTimeout(t); }, [ball]);

  const skip = state && still() ? ['play'] : [];
  // As many as the gap holds: all four, or two on the smallest phones.
  const pets = state && width ? PETS.slice(0, width < 100 ? 2 : width < 130 ? 3 : 4) : [];
  moodNow.current = mood; menuNow.current = menu;
  const calm = MOODS[mood]?.calm || (!mood && spoken?.calm);
  const ask = pets.length && !menu && !spoken?.up ? asker(pets, state, now, skip) : null;
  const asking = ask && `${ask.name} ${ask.need}`;
  useEffect(() => {
    if (!asking) return undefined;
    const [name, need] = asking.split(' '), p = PETS.find((q) => q.name === name);
    const t = setTimeout(() => {
      setState((s) => ({ ...s, [name]: { ...s[name], [need]: Date.now() } }));
      setTodo((q) => ({ ...q, [name]: alone[need](p) }));
    }, 20000);
    return () => clearTimeout(t);
  }, [asking]);
  const free = () => Object.fromEntries(Object.entries(where.current).filter(([n, w]) => w.free && pets.some((p) => p.name === n)).map(([n, w]) => [n, w.x]));
  const touch = 42 / Math.max(60, width - 40);
  // Whoever you look after most runs over when you arrive.
  const best = pets.length ? favourite(pets, state) : null;
  useEffect(() => {
    if (!pets.length || greeted.current) return;
    greeted.current = true;
    if (best && !state[best].nap && !still()) setTodo((q) => ({ ...q, [best]: [{ mode: 'sit', secs: 1 }, { to: 0.5, run: 2 }, { mode: 'sit', secs: 0.6, hop: true, heart: true }, { mode: 'sit', secs: 3, heart: true }] }));
  }, [pets.length]); // eslint-disable-line
  // Good news on the page: everyone who is up jumps for it.
  useEffect(() => {
    const cheer = () => setTodo(Object.fromEntries(pets.map((p) => [p.name, [{ mode: 'sit', secs: 0.5, hop: true, heart: true }, { mode: 'bow', secs: 0.5 }, { mode: 'sit', secs: 0.5, hop: true }, { mode: 'sit', secs: 2, heart: true }]])));
    window.addEventListener('runcal:cheer', cheer);
    return () => window.removeEventListener('runcal:cheer', cheer);
  }, [pets.length]); // eslint-disable-line
  useEffect(() => {
    const move = (e) => {
      if (e.pointerType !== 'mouse') return;
      const box = bar.current.getBoundingClientRect();
      setLook(e.clientY < box.bottom + 90 ? Math.round(((e.clientX - box.left) / box.width) * 20) / 20 : null);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  // The dog comes to a pointer that lingers, now and then.
  useEffect(() => {
    if (look === null || look < 0 || look > 1 || menu || still()) return undefined;
    const t = setTimeout(() => {
      if (Date.now() - came.current < 30000 || free().Laddoo === undefined) return;
      came.current = Date.now();
      setTodo((q) => ({ ...q, Laddoo: [{ to: look, run: 1.5 }, { mode: 'sit', secs: 3, heart: true }] }));
    }, 1200);
    return () => clearTimeout(t);
  }, [look, menu]); // eslint-disable-line
  // Now and then one of them has something to say about the runner's race or their running.
  useEffect(() => {
    if (!user || !pets.length || quiet(stored(SAID))) return undefined;
    let gone = false, t;
    const going = [...rsvps.keys()];
    Promise.all([
      going.length ? supabase.from('race_editions').select('date, races(name)').in('id', going).neq('status', 'provisional').neq('status', 'cancelled')
        .gte('date', todayIST(Date.now() - 864e5)).order('date').limit(5) : { data: [] },
      supabase.from('runner_activities').select('started_at, distance_m').in('sport_type', RUN_TYPES)
        .gte('started_at', new Date(Date.now() - 35 * 864e5).toISOString()).limit(500),
    ]).then(([e, a]) => {
      const said = stored(SAID), races = (e.data || []).filter((r) => r.races?.name).map((r) => ({ name: r.races.name, date: r.date }));
      const one = fresh(thoughts({ races, runs: a.data || [], mood: moodNow.current }), said);
      if (!one) return;
      // Said by the one it suits, or by whoever is awake and free.
      const speak = () => {
        if (gone) return;
        const at = free(), name = at[one.who] !== undefined ? one.who : Object.keys(at)[0];
        if (!name || menuNow.current || document.hidden) { t = setTimeout(speak, 2000); return; }
        const day = todayIST();
        store(SAID, { at: Date.now(), day, texts: [...(said?.day === day ? said.texts || [] : []), one.text] });
        setTodo((q) => ({ ...q, [name]: [{ mode: 'sit', secs: 9, heart: true }] }));
        setSpoken({ name, x: at[name], text: one.text, calm: one.calm, up: true });
        t = setTimeout(() => setSpoken((s) => s && { ...s, up: false }), 9000);
      };
      t = setTimeout(speak, 6000);
    }).catch(() => {});
    return () => { gone = true; clearTimeout(t); setSpoken((s) => s && { ...s, up: false }); };
  }, [user, rsvps, pets.length]); // eslint-disable-line
  // Now and then those who are free do something together, more often on a feisty day.
  const busy = !!menu || !!ball || !!spoken?.up;
  useEffect(() => {
    if (!width || busy || still()) return undefined;
    const day = dayKind(todayIST());
    const t = setInterval(() => {
      if (document.hidden) return;
      const s = together(free(), touch, { calm, day });
      if (!s) return;
      setTodo((q) => ({ ...q, ...s.plans }));
      if (s.ball) setTimeout(() => setBall({ id: Math.random(), rally: true, from: s.ball[0] * (width - 40) + 20, to: s.ball[1] * (width - 40) + 20, secs: 5.4 }), s.ball[2] * 1000);
    }, between(day === 'feisty' ? [10, 18] : [16, 30]) * 1000);
    return () => clearInterval(t);
  }, [width, busy, calm]); // eslint-disable-line

  const pet = menu && PETS.find((p) => p.name === menu.name), mine = pet && state[pet.name];
  const send = (steps) => setTodo((t) => ({ ...t, [pet.name]: steps }));
  const had = (need) => setState((s) => ({ ...s, [pet.name]: { ...s[pet.name], [need]: Date.now(), nap: false, care: s[pet.name].care + 1 } }));
  const bump = (away) => keepIn(menu.x + (menu.x < 0.5 ? away : -away));
  const serve = (item) => {
    if (turnsDown(pet, mine, item, Date.now())) return setMenu({ ...menu, line: pet.says.full });
    had(item); setMenu(null);
    const guest = item === 'food' && !still() && begs(free(), pet.name, menu.x, touch);
    setTodo((t) => ({ ...t, [pet.name]: [{ mode: 'eat', secs: item === 'food' ? 5 : 3.5, item, back: menu.x > 0.5 }], ...(guest && { [guest.name]: guest.plan }) }));
    return undefined;
  };
  const stroke = () => {
    buzz(); pats.current += 1;
    if (pats.current > (pet.patience || Infinity)) { setMenu({ ...menu, line: pet.says.enough }); setTimeout(() => { setMenu(null); send([{ to: bump(0.5) }]); }, 1100); return; }
    had('pet'); setMenu({ ...menu, line: pet.says.petted });
    setHearts((h) => [...h.slice(-7), { id: Math.random(), name: pet.name, x: Math.random() * 40 - 20 }]);
  };
  const play = () => {
    const room = width - pet.w, right = menu.x < 0.5, to = right ? width - 12 : 0, spot = right ? (room - 14) / room : 14 / room;
    had('play'); setMenu(null);
    const secs = Math.max(0.3, (Math.abs(spot - menu.x) * room) / (pet.speed * 2));
    // A dog brings it back. A cat considers the matter closed.
    setBall({ id: Math.random(), from: menu.x * room + pet.w / 2, to, secs: pet.kind === 'dog' ? secs : secs + 3 });
    send(pet.kind === 'dog' ? [{ to: spot, run: 2 }, { to: menu.x, run: 1.5, carry: true }] : [{ to: spot, run: 2 }, { mode: 'eat', secs: 0.8 }, { mode: 'sit', secs: 2 }]);
    const rival = races(free(), pet.name, spot, touch);
    if (rival) setTodo((t) => ({ ...t, [rival.name]: rival.plan }));
  };
  const tap = (p, x) => { pats.current = 0; setMenu(menu?.name === p.name ? null : { name: p.name, x }); };
  // Told how the runner feels, the one who understands comes close. Tapped again, it is taken back.
  const feel = (m) => {
    const next = mood === m ? null : m;
    setMood(next);
    if (!next) { try { localStorage.removeItem(MOOD); } catch {} setMenu({ ...menu, line: '' }); return; }
    store(MOOD, { mood: next, day: todayIST() });
    setMenu(null);
    if (next === 'good') celebrate();
    const { who, line } = MOODS[next], name = pets.some((p) => p.name === who) && !state[who].nap ? who : pet.name;
    if (next !== 'good' && !still()) setTodo((q) => ({ ...q, [name]: [{ to: 0.5, run: 1.3 }, { mode: 'sit', secs: 7, heart: true }, ...(next === 'tired' ? [{ mode: 'nap', secs: 40 }] : [{ mode: 'sit', secs: 20 }])] }));
    setSpoken({ name, x: 0.5, text: line, calm: false, up: true });
    clearTimeout(hush.current); hush.current = setTimeout(() => setSpoken((s) => s && { ...s, up: false }), 7000);
  };
  const need = pet && wants(pet, mine, now, skip);
  // Under its pet, but always wholly on the screen.
  const left = ({ x }) => {
    const box = bar.current.getBoundingClientRect(), half = 150;
    return Math.max(half, Math.min(box.left + x * (width - 40) + 20, document.documentElement.clientWidth - half)) - box.left;
  };
  return (
    <div className="cat" ref={bar}>
      {pets.map((p, i) => (
        <Pet key={p.name} pet={p} home={[0.02, 0.98, 0.34, 0.66][i]} room={width - p.w} where={where} look={look} nap={state[p.name].nap} held={menu?.name === p.name}
          want={ask?.name === p.name ? ask.need : null} todo={todo[p.name]} hearts={hearts.filter((h) => h.name === p.name)} onTap={(x) => tap(p, x)} />
      ))}
      {ball && <Ball key={ball.id} className={`cat-yarn${ball.rally ? ' is-rally' : ''}`} style={{ '--from': `${ball.from}px`, '--to': `${ball.to}px` }} />}
      {spoken?.up && !menu && <p className="cat-menu cat-says" role="status" style={{ left: left(spoken) }}><b>{spoken.name}</b> {spoken.text}</p>}
      {menu && (
        <div className="cat-menu" role="group" aria-label={pet.name} style={{ left: left(menu) }}>
          <p aria-live="polite"><b>{pet.name}</b> {menu.line || (mine.nap ? pet.says.nap : need ? pet.says[need] : pet.name === best ? 'You again. Good.' : pet.says.ok)}</p>
          {NEEDS.filter((n) => !skip.includes(n)).map((n) => (
            <button key={n} type="button" className={need === n ? 'on' : ''} onClick={{ food: () => serve('food'), water: () => serve('water'), pet: stroke, play }[n]}>
              <svg viewBox="0 0 12 12" aria-hidden="true">{ICON[n]}</svg>{{ food: 'Food', water: 'Water', pet: 'Pet', play: 'Play' }[n]}
            </button>
          ))}
          <button type="button" onClick={() => { setState((s) => ({ ...s, [pet.name]: { ...mine, nap: !mine.nap } })); setMenu(null); }}><span aria-hidden="true">{mine.nap ? '☀' : 'z'}</span>{mine.nap ? 'Wake' : 'Nap'}</button>
          <div className="cat-mood" role="group" aria-label="How are you today?"><span>And you?</span>
            {Object.entries(MOODS).map(([k, m]) => <button key={k} type="button" aria-pressed={mood === k} className={mood === k ? 'on' : ''} onClick={() => feel(k)}>{m.label}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
