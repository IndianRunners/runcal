'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { myActivities } from '@/components/account/Goals';
import { recap, recapText } from '@/lib/recap';
import { recapCard, receiptCard, shareCard } from '@/lib/card';

const UNITS = [['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year']];
const SIZES = [['story', 'Story', 'Instagram story, WhatsApp status'], ['square', 'Insta · WhatsApp', 'Instagram post, WhatsApp channel'], ['wide', 'X post', 'X, Reddit, links']];

// Their week, month or quarter as a picture and as text. Drawn here, never uploaded.
export default function Recap() {
  const { user, profile, say } = useSession();
  const [acts, setActs] = useState(null);
  const [unit, setUnit] = useState('week');
  const [last, setLast] = useState(false);
  const [size, setSize] = useState('square');
  const [look, setLook] = useState('card');
  const [img, setImg] = useState(null);
  const first = (profile?.display_name || '').trim().split(/\s+/)[0];

  useEffect(() => { if (supabase && user) myActivities(user.id).then(setActs).catch(() => setActs([])); }, [user]);
  const r = acts ? recap(acts, unit, last && unit !== 'year') : null;

  useEffect(() => {
    if (!r?.count) { setImg(null); return; }
    let url, gone = false;
    (look === 'receipt' ? receiptCard : recapCard)(r, first, size).then((b) => { if (!gone) { url = URL.createObjectURL(b); setImg({ url, blob: b }); } });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [acts, unit, last, size, look, first]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!acts?.length) return null;
  const copy = async (style) => {
    try { await navigator.clipboard.writeText(recapText(r, first, style)); say(style === 'markdown' ? 'Copied as Markdown.' : 'Copied.'); } catch { say('Could not copy.'); }
  };
  const share = async () => {
    const how = await shareCard(img.blob, `runcal-${unit}`, recapText(r, first));
    if (how === 'saved') say('Saved. Share it from your photos.');
  };
  // One tap to WhatsApp or X. A phone hands the picture to its share sheet;
  // a computer opens the app with the text ready and saves the picture to attach.
  // No await before window.open, so it still counts as the tap and is not blocked.
  const to = (where) => {
    let files = false;
    try { files = navigator.canShare?.({ files: [new File([img.blob], 'runcal.png', { type: 'image/png' })] }); } catch {}
    if (files) { share(); return; }
    const lines = recapText(r, first).replace(/\*/g, '').split('\n');
    const text = where === 'x' ? [lines[0], lines[1], ...lines.filter((l) => l.startsWith('✨')).slice(0, 1), 'runcal.link'].join('\n') : recapText(r, first);
    const a = document.createElement('a'); a.href = img.url; a.download = `runcal-${unit}.png`; a.click();
    window.open(where === 'x' ? `https://x.com/intent/post?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    say('Picture saved. Attach it to your post.');
  };

  return (
    <section className="card card-pad recap" style={{ marginBottom: 16 }} aria-labelledby="recap-title">
      <h2 id="recap-title">Share your {unit}</h2>
      <div className="recap-pick">
        <div className="seg" role="radiogroup" aria-label="Period">
          {UNITS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={unit === v} className={unit === v ? 'on' : ''} onClick={() => setUnit(v)}>{l}</button>)}
        </div>
        {/* This year only: the page reads the last 366 days, so last year would be cut short. */}
        {unit !== 'year' && <div className="seg" role="radiogroup" aria-label="Which one">
          <button type="button" role="radio" aria-checked={!last} className={!last ? 'on' : ''} onClick={() => setLast(false)}>This {unit}</button>
          <button type="button" role="radio" aria-checked={last} className={last ? 'on' : ''} onClick={() => setLast(true)}>Last {unit}</button>
        </div>}
        <div className="seg" role="radiogroup" aria-label="Size">
          {SIZES.map(([v, l, h]) => <button key={v} type="button" role="radio" aria-checked={size === v} title={h} className={size === v ? 'on' : ''} onClick={() => setSize(v)}>{l}</button>)}
        </div>
        <div className="seg" role="radiogroup" aria-label="Look">
          {[['card', 'Card'], ['receipt', 'Receipt']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={look === v} className={look === v ? 'on' : ''} onClick={() => setLook(v)}>{l}</button>)}
        </div>
      </div>
      {r.count ? <>
        <figure className={`recap-img recap-${size}`}>
          {img ? <img src={img.url} alt={recapText(r, first).split('\n').join('. ')} /> : <span />}
          <figcaption className="muted">{SIZES.find(([v]) => v === size)[2]}</figcaption>
        </figure>
        <div className="recap-acts">
          <button className="btn primary" type="button" onClick={() => to('whatsapp')} disabled={!img}>WhatsApp</button>
          <button className="btn dark" type="button" onClick={() => to('x')} disabled={!img}>Post on X</button>
          <button className="btn" type="button" onClick={share} disabled={!img}>Share</button>
        </div>
        <p className="recap-copy"><button className="linkish" type="button" onClick={() => copy('whatsapp')}>Copy text</button> · <button className="linkish" type="button" onClick={() => copy('markdown')}>Copy Markdown</button> · <a href={`/stravawrap2026/${unit === 'week' || unit === 'month' ? `#${unit}` : ''}`}>Your {unit === 'week' || unit === 'month' ? unit : '2026'} as a wrap →</a></p>
      </> : <p className="muted" style={{ marginTop: 12 }}>Nothing on Strava for {last ? 'last' : 'this'} {unit} yet.</p>}
    </section>
  );
}
