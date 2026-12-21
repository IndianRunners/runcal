'use client';
// Sign in. Strava is the only way in: one button, no password, no email.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSession, rememberPage, PENDING_KEY } from '@/components/account/Session';
import Icon from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import { startStrava, readable, browserNonce } from '@/components/runs/Strava';

export function Sheet({ open, onClose, title, children }) {
  const ref = useRef(null);
  // The latest onClose without re-running the effect: a parent that re-renders
  // on each keystroke must not pull focus back to the first field.
  const close = useRef(onClose);
  close.current = onClose;
  // True while a press that began on the backdrop is still down. A drag that
  // starts inside the sheet (selecting text) and ends outside must not close it.
  const pressed = useRef(false);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    // With a keyboard, start in the first field a person can see, never the
    // hidden trap field. On a touch screen that would raise the keyboard over
    // half the sheet before anyone has read it, so the sheet itself takes focus.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const first = touch ? null
      : ref.current?.querySelector('input:not([tabindex="-1"]), select, textarea') || ref.current?.querySelector('button.primary');
    (first || ref.current)?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      // Back to the button that opened it, unless that would raise the keyboard.
      if (opener?.isConnected && !/^(INPUT|TEXTAREA|SELECT)$/.test(opener.tagName)) opener.focus?.({ preventScroll: true });
    };
  }, [open]);
  // Phones: the sheet rises from the bottom, and pulling its head down closes it.
  const drag = useRef(null);
  const pull = {
    onTouchStart: (e) => {
      if (window.innerWidth > 720 || e.touches.length !== 1 || e.target.closest('button, a')) return;
      drag.current = { y: e.touches[0].clientY, dy: 0 };
    },
    onTouchMove: (e) => {
      if (!drag.current || !ref.current) return;
      drag.current.dy = Math.max(0, e.touches[0].clientY - drag.current.y);
      ref.current.style.transition = 'none';
      ref.current.style.transform = `translateY(${drag.current.dy}px)`;
    },
    onTouchEnd: () => {
      const d = drag.current;
      drag.current = null;
      if (!d || !ref.current) return;
      ref.current.style.transition = '';
      ref.current.style.transform = '';
      if (d.dy > 80) onClose();
    },
  };
  if (!open) return null;
  // Rendered on the body: inside the blurred header a fixed layer is sized to
  // the header, and the top of the sheet ends up off screen.
  return createPortal(
    <div className="sheet-backdrop"
      onPointerDown={(e) => { pressed.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        e.stopPropagation(); // a sheet is its own surface: nothing behind it hears the click
        if (pressed.current && e.target === e.currentTarget) onClose();
        pressed.current = false;
      }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-head" {...pull} onTouchCancel={pull.onTouchEnd}>
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function SignInForm({ intro, pendingFollow }) {
  const { enabled } = useSession();
  const [corosOn, setCorosOn] = useState(false);
  const [garminOn, setGarminOn] = useState(false);
  const [go, setGo] = useState(null); // { url, web, mobile, at }
  const [fallback, setFallback] = useState(null);
  const [err, setErr] = useState('');
  // The Strava link is made before the tap, so the tap itself opens it. An
  // iPhone only hands a link to the Strava app when a finger followed it, not
  // when a script navigates after waiting on the network.
  const prep = useCallback(() => {
    setErr('');
    return startStrava('signup').then((r) => { const g = { ...r, at: Date.now() }; setGo(g); return g; })
      .catch((e) => { setErr(readable(e)); return null; });
  }, []);
  useEffect(() => { if (enabled) prep(); }, [enabled, prep]);
  // COROS as a way in, for a runner with no Strava account. Hidden until the
  // flag is on, so the sheet is unchanged for everyone else.
  useEffect(() => {
    let live = true;
    // A signed-out visitor cannot read the flags table, and is exactly who needs
    // this: one boolean from a function that answers nothing else.
    supabase.rpc('coros_signin_open')
      .then(({ data }) => { if (live) setCorosOn(data === true); }, () => {});
    supabase.rpc('garmin_signin_open')
      .then(({ data }) => { if (live) setGarminOn(data === true); }, () => {});
    return () => { live = false; };
  }, []);

  if (!enabled) return <p className="muted">Accounts are not switched on for this build.</p>;
  return (
    <div className="email-form">
      {intro && <p className="muted">{intro}</p>}
      {corosOn && (
        <>
          <p className="muted" style={{ margin: '14px 0 6px' }}>No Strava account?</p>
          <button type="button" className="btn block" onClick={async () => {
            rememberPage();
            try {
              const res = await fetch(`/coros/?action=connect&mode=signin&nonce=${browserNonce()}`);
              const body = await res.json().catch(() => ({}));
              if (!res.ok || !body.url) throw new Error(body.error || 'COROS did not answer');
              window.location.href = body.url;
            } catch (e) { setErr(String(e.message || e)); }
          }}>Continue with COROS</button>
        </>
      )}
      {garminOn && (
        <>
          {!corosOn && <p className="muted" style={{ margin: '14px 0 6px' }}>No Strava account?</p>}
          <button type="button" className="btn block" onClick={async () => {
            rememberPage();
            try {
              const res = await fetch(`/garmin/?action=connect&mode=signin&nonce=${browserNonce()}`);
              const body = await res.json().catch(() => ({}));
              if (!res.ok || !body.url) throw new Error(body.error || 'Garmin did not answer');
              window.location.href = body.url;
            } catch (e) { setErr(String(e.message || e)); }
          }}>Continue with Garmin</button>
        </>
      )}
      <a className="btn primary block" href={go?.url || '#'} aria-disabled={!go || undefined} onClick={async (e) => {
        rememberPage();
        // Finished by the SessionProvider once Strava brings the runner back signed in.
        if (pendingFollow) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(pendingFollow)); } catch {} }
        // Not ready yet, or made long enough ago that its state may have run out: a fresh one, on the web.
        if (!go || Date.now() - go.at > 20 * 60000) {
          e.preventDefault();
          const g = await prep();
          if (g) window.location.href = g.web;
          return;
        }
        if (go.mobile) setFallback(go.web);
      }}>
        <Icon name="route" size={16} /> Continue with Strava
      </a>
      <p className="muted" style={{ margin: '6px 0 0' }}><a href="/guide/#strava">What Strava adds to RunCal</a></p>
      {fallback && <p className="muted" style={{ margin: '6px 0 0' }}>Strava app did not open? <a href={fallback}>Continue in the browser</a>.</p>}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
