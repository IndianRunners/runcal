'use client';
// Races as bibs pinned up beside a headline: the city, and the days left.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { daysBetween } from '@/lib/dates';
import { ROOM, paper } from '@/lib/paper';
import { useToday } from './RegBadge';

const BANDS = ['#17694c', '#22262f'];
const W = 336, H = 420;

// The same bib as the page's own, drawn for the paper to carry.
function print(el, [city, n, foot], band) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = W; cv.height = H;
  const fam = (q) => getComputedStyle(el.querySelector(q)).fontFamily;
  const put = (t, y, size, weight, q, color, room = W - 48) => { let s = size; do { x.font = `${weight} ${s}px ${fam(q)}`; s -= 2; } while (x.measureText(t).width > room && s > 16); x.fillStyle = color; x.fillText(t, W / 2, y); };
  x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, 10); x.clip(); // clear at the very edge, so it stays smooth when it tilts
  x.fillStyle = '#fdfcf9'; x.fillRect(0, 0, W, H);
  x.fillStyle = band; x.fillRect(0, 0, W, 96);
  x.textAlign = 'center';
  put(city, 66, 46, 700, 'span', '#fff', W - 100); // clear of the pins
  put(n, 296, n.length > 3 ? 110 : 196, 750, 'b', '#161a22');
  put(foot, 366, 38, 600, 'small', '#434a57');
  x.fillStyle = 'rgba(22,26,34,.16)';
  for (const px of [26, W - 26]) { x.beginPath(); x.arc(px, H - 26, 7, 0, 7); x.fill(); }
  for (const px of [26, W - 26]) {
    const g = x.createRadialGradient(px - 4, 20, 1, px, 24, 13);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#d9dce2'); g.addColorStop(1, '#8d939e');
    x.fillStyle = g; x.beginPath(); x.arc(px, 24, 12, 0, 7); x.fill();
  }
  return cv;
}

function Bib({ race, days, i, here }) {
  const link = useRef(null), canvas = useRef(null), touch = useRef(0);
  const [live, setLive] = useState(false);
  const words = [race.city, days ? String(days) : 'Today', days ? (days === 1 ? 'day to go' : 'days to go') : 'race day'], key = words.join('|');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !link.current.offsetWidth) return undefined; // still, or not shown on this screen
    let raf = 0, gone = false, sheet = null, seen = false, wind = 0;
    const cv = canvas.current;
    const tick = (ms) => {
      raf = 0;
      if (!seen || gone) return;
      const t = ms / 1000 + i * 4.2;
      // Mostly still air, a breath of wind now and then, and a small one when touched.
      const want = Math.max(0, Math.sin(t * 0.55)) ** 3 * 0.8 + (ms < touch.current ? 0.75 : 0);
      wind += (want - wind) * 0.045;
      sheet.frame(t, wind);
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(tick); });
    document.fonts.ready.then(() => {
      if (gone) return;
      const scale = Math.min(2, window.devicePixelRatio || 1) * (1 + 2 * ROOM);
      cv.width = link.current.offsetWidth * scale; cv.height = link.current.offsetHeight * scale;
      sheet = paper(cv, print(link.current, key.split('|'), BANDS[i]));
      if (sheet) { sheet.frame(i * 4.2, 0); setLive(true); io.observe(cv); }
    });
    return () => { gone = true; cancelAnimationFrame(raf); io.disconnect(); };
  }, [key, i]);

  const blow = (e) => { touch.current = e.timeStamp + 900; };
  const Tag = here ? 'div' : Link;
  return (
    <Tag ref={link} {...(here ? { role: 'img' } : { href: `/race/${race.slug}/` })} className={`bib${live ? ' live' : ''}`} style={{ '--band': BANDS[i], '--fit': Math.min(1, 7.5 / race.city.length) }} title={race.name}
      aria-label={`${race.name}, ${days ? `${words[1]} ${words[2]}` : 'today'}`} onPointerEnter={blow} onPointerDown={blow}>
      <span>{words[0]}</span><b className={!days ? 'word' : days > 99 ? 'long' : ''}>{words[1]}</b><small>{words[2]}</small>
      <canvas ref={canvas} aria-hidden="true" />
    </Tag>
  );
}

// races: [{ slug, name, city, date }] in date order. here: on that race's own page, so it leads nowhere.
export default function Bibs({ races, buildDay, here = false }) {
  const today = useToday(buildDay);
  const next = races.filter((r) => r.date >= today).slice(0, 2);
  return next.length > 0 && <div className="bibs">{next.map((r, i) => <Bib key={r.slug} race={r} days={daysBetween(today, r.date)} i={i} here={here} />)}</div>;
}
