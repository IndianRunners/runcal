'use client';
// Quick search: "/" or Ctrl/Cmd+K, or the search button. Jumps to a race,
// a city, a distance or a section without loading anything.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/ui/Icon';

export const openSearch = () => window.dispatchEvent(new Event('runcal:search'));

export default function Palette({ items }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setOpen(true); }
      else if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = () => setOpen(true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('runcal:search', onOpen);
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('runcal:search', onOpen); };
  }, []);
  useEffect(() => { if (open) { setQ(''); setAt(0); input.current?.focus(); } }, [open]);

  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = (it) => words.every((w) => it.k.includes(w));
    return (words.length ? items.filter(hit) : items.filter((it) => it.t !== 'race').concat(items.filter((it) => it.t === 'race').slice(0, 6))).slice(0, 12);
  }, [q, items]);
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [at]);

  if (!open) return null;
  const go = (it) => { if (!it) return; setOpen(false); router.push(it.h); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(found.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(found[at]); }
  };
  const ICON = { race: 'cal', city: 'pin', distance: 'route', page: 'search' };

  return (
    <div className="pal-backdrop" onClick={() => setOpen(false)}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Search RunCal" onClick={(e) => e.stopPropagation()}>
        <label className="pal-in">
          <Icon name="search" size={18} />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={onKey}
            placeholder="Race, city or distance" aria-label="Search" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
          <button className="btn small ghost" onClick={() => setOpen(false)}>Close</button>
        </label>
        <ul className="pal-list" ref={list} role="listbox">
          {found.map((it, i) => (
            <li key={it.h} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseEnter={() => setAt(i)} onClick={() => go(it)}>
              <Icon name={ICON[it.t]} size={15} />
              <span className="pal-name">{it.n}</span>
              {it.s && <small>{it.s}</small>}
            </li>
          ))}
          {found.length === 0 && <li className="pal-none">Nothing matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}
