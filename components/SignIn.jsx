'use client';
// Email capture. One field, one button. Supabase emails a sign-in link; when the
// runner opens it they land back on this page, signed in, and any pending follow
// is completed by the SessionProvider.
import { useEffect, useRef, useState } from 'react';
import { useSession } from './Session';
import Icon from './Icon';
import useHoneypot from './useHoneypot';

export function Sheet({ open, onClose, title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, button.primary')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmailForm({ intro, pendingFollow, cta = 'Email me a sign-in link' }) {
  const { sendLink, enabled } = useSession();
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');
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
        <EmailForm intro="No password. We email you a link." />
      </Sheet>
    </>
  );
}
