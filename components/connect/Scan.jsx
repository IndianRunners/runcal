'use client';
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { useSession } from '@/components/account/Session';
import Icon from '@/components/ui/Icon';
import { readCard, addPerson, vcard } from '@/lib/contact';
import { shareFile } from '@/lib/share';

const KEY = 'runcal:met', SIDE = 720;
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const WHY = { NotAllowedError: 'Allow the camera for this site in your browser’s settings, then try again.', NotFoundError: 'No camera found.', NotReadableError: 'Another app is using the camera.' };

// The camera, reading one code after another. Each person is kept the moment they are read, on this device only.
export default function Scan() {
  const { say } = useSession();
  const [people, setPeople] = useState([]);
  const [on, setOn] = useState(true); // opened by a tap on Scan, so the camera starts at once
  const [note, setNote] = useState('');
  const video = useRef(null);
  useEffect(() => { setPeople(load()); }, []);

  useEffect(() => {
    if (!on) return undefined;
    let stream, timer, gone = false, last = '';
    const c = document.createElement('canvas'); c.width = SIDE; c.height = SIDE;
    const x = c.getContext('2d', { willReadFrequently: true });
    const look = () => {
      const v = video.current, side = v ? Math.min(v.videoWidth, v.videoHeight) : 0;
      if (side) {
        // The middle square, which is what the screen shows.
        x.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
        const text = jsQR(x.getImageData(0, 0, SIDE, SIDE).data, SIDE, SIDE, { inversionAttempts: 'dontInvert' })?.data;
        if (text && text !== last) {
          last = text;
          const p = readCard(text);
          if (!p) setNote('That is not a contact code.');
          else {
            const next = addPerson(load(), p);
            try { localStorage.setItem(KEY, JSON.stringify(next)); setPeople(next); setNote(`${p.name} saved`); navigator.vibrate?.(60); }
            catch { setNote(`Could not save ${p.name}: this browser is not keeping anything.`); }
          }
        }
      }
      timer = setTimeout(look, 120);
    };
    const start = async () => {
      setNote('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (gone) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        if (!gone) look();
      } catch (e) { if (!gone) { setNote(WHY[e?.name] || 'The camera does not open here. Try Safari or Chrome.'); setOn(false); } }
    };
    const away = () => { if (document.hidden) setOn(false); };
    document.addEventListener('visibilitychange', away);
    start();
    return () => { gone = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); document.removeEventListener('visibilitychange', away); };
  }, [on]);

  const remove = (p) => { const next = load().filter((q) => q.at !== p.at); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {} setPeople(next); };
  const all = async () => {
    const how = await shareFile(new File([people.map(vcard).join('')], 'runners-i-met.vcf', { type: 'text/vcard' }));
    if (how === 'saved') say('Saved. Open the file to add them to your contacts.');
  };
  return (
    <section className="card card-pad connect" aria-label="Scan a code">
      {on ? <video ref={video} className="connect-code" playsInline muted aria-label="Camera" />
        : <div className="connect-none"><button className="btn primary" type="button" onClick={() => setOn(true)}>Start the camera</button></div>}
      <p className="connect-note" role="status">{note || (on ? 'Point at a runner’s Connect code. It saves by itself.' : '')}</p>
      {people.length > 0 && <>
        <h2>People you met</h2>
        <ul className="met">
          {people.map((p) => (
            <li key={p.at}>
              <div>
                <b>{p.name}</b>
                {p.met && <span className="muted small">{p.met}</span>}
                <span className="met-ways">
                  {p.strava && <a href={`https://${p.strava}`} target="_blank" rel="noopener noreferrer">Strava</a>}
                  {p.insta && <a href={`https://instagram.com/${p.insta}`} target="_blank" rel="noopener noreferrer">Instagram</a>}
                  {p.phone && <a href={`tel:${p.phone}`}>{p.phone}</a>}
                </span>
              </div>
              <button className="btn ghost" type="button" aria-label={`Remove ${p.name}`} onClick={() => remove(p)}><Icon name="x" /></button>
            </li>
          ))}
        </ul>
        <button className="btn primary" type="button" onClick={all}>Add {people.length === 1 ? 'them' : `all ${people.length}`} to my contacts</button>
        <p className="muted small">Kept on this phone only, and an iPhone may clear it after a week away from this site. Your contacts keep them for good.</p>
      </>}
    </section>
  );
}
