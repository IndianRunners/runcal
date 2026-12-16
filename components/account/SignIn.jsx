'use client';
// Email capture. One field, one button. Supabase emails a sign-in link; when the
// runner opens it they land back on this page, signed in, and any pending follow
// is completed by the SessionProvider.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSession, rememberPage } from '@/components/account/Session';
import Icon from '@/components/ui/Icon';
import useHoneypot from '@/components/ui/useHoneypot';
import { startStrava } from '@/components/runs/Strava';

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

export function EmailForm({ intro, pendingFollow, cta = 'Email me a sign-in link' }) {
  const { sendLink, signInWithGoogle, enabled } = useSession();
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');
  const [fallback, setFallback] = useState(null);
  const [err, setErr] = useState('');
  const hp = useHoneypot();

  if (!enabled) return <p className="muted">Accounts are not switched on for this build.</p>;
  if (state === 'sent') {
    return (
      <div className="sent">
        <Icon name="mail" size={20} />
        <div>
          <strong>Check {email}</strong>
          <p className="muted">Open the link in that email on this device.{pendingFollow ? ` It signs you in and follows ${pendingFollow.name}.` : ' It signs you in.'}</p>
          <button type="button" className="linkish" onClick={() => setState('idle')}>Wrong address? Use a different email</button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="email-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setState('sending');
        if (hp.isBot()) { setTimeout(() => setState('sent'), 600); return; }
        const { error } = await sendLink(email.trim(), pendingFollow);
        if (error) { setErr(error.message); setState('idle'); } else setState('sent');
      }}
    >
      {intro && <p className="muted">{intro}</p>}
      {hp.field}
      {/* A reminder is an email, and a Strava sign-up has no address to send one
          to, so the reminder sheet offers only the two ways in that have one. */}
      {!pendingFollow && (
        <>
          <button type="button" className="btn primary block" onClick={async () => {
            try {
              const r = await startStrava('signup');
              rememberPage();
              if (r.mobile) {
                setFallback(r.web);
                setTimeout(() => { window.location.href = r.url; }, 400);
              } else {
                window.location.href = r.url;
              }
            } catch (e) { setErr(e.message || 'Could not reach Strava.'); }
          }}>
            <Icon name="route" size={16} /> Sign up with Strava
          </button>
          {fallback && <p className="muted" style={{ margin: '6px 0 0' }}>Nothing happened? <a href={fallback}>Continue in the browser</a>.</p>}
          <div className="or"><span>or</span></div>
        </>
      )}
      <button type="button" className="btn block" onClick={async () => {
        const { error } = await signInWithGoogle(pendingFollow);
        if (error) setErr(error.message);
      }}>
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
        Continue with Google
      </button>
      <div className="or"><span>or by email</span></div>
      <label className="field">
        <span>Email</span>
        <input type="email" required autoComplete="email" inputMode="email" placeholder="you@example.com"
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {err && <p className="error">{err}</p>}
      <button className="btn primary block" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : cta}</button>
    </form>
  );
}

export function SignInButton({ className = 'btn' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>Sign in</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sign in to RunCal">
        <EmailForm intro="No password needed." />
      </Sheet>
    </>
  );
}
