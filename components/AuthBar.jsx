'use client';

import { useState } from 'react';
import { useApp } from '@/components/AppState';

export default function AuthBar() {
  const { backendEnabled, session, profile, signIn, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState('');

  if (!backendEnabled) return null;

  if (session && profile) {
    return (
      <button type="button" className="authchip" onClick={() => signOut()} title="Sign out">
        {profile.display_name.split(' ')[0]}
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
              <form
                className="inline-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const { error } = await signIn(email.trim());
                  if (error) setNote(error);
                  else setSent(true);
                }}
              >
                <label className="micro" htmlFor="auth-email">Email for a sign-in link</label>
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
                  <button type="submit" className="btn btn-primary">Send link</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>
                </div>
                {note ? <p className="inline-error">{note}</p> : null}
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
