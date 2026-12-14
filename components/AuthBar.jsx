'use client';

import { useState } from 'react';
import { useApp } from '@/components/AppState';

export default function AuthBar() {
  const { backendEnabled, session, profile, signIn, signInWithGoogle, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (!backendEnabled) return null;

  if (session) {
    const label = profile?.display_name?.split(' ')[0] || 'You';
    return (
      <button type="button" className="authchip" onClick={() => signOut()} title="Sign out">
        {label}
        <span className="authdot" aria-hidden="true" />
      </button>
    );
  }

  return (
    <>
      <button type="button" className="authchip" onClick={() => setOpen(true)}>Sign in</button>
      {open ? (
        <div className="sheet" role="dialog" aria-label="Sign in">
          <div className="sheet-inner">
            {sent ? (
              <p className="inline-note"><strong>Check your inbox.</strong> The link signs you in on this device.</p>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-google"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const { error } = await signInWithGoogle();
                    setBusy(false);
                    if (error) setNote(error);
                  }}
                >
                  Continue with Google
                </button>

                <form
                  className="inline-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const { error } = await signIn(email.trim());
                    if (error) setNote(error);
                    else setSent(true);
                  }}
                >
                  <label className="micro" htmlFor="auth-email">Or get a sign-in link by email</label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                  <div className="inline-actions">
                    <button type="submit" className="btn btn-ghost">Send link</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>
                  </div>
                </form>
                {note ? <p className="inline-error">{note}</p> : null}
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
