'use client';

import { useState } from 'react';
import { useApp } from '@/components/AppState';

export default function GoingButton({ slug, onCounted }) {
  const { city, session, profile, going, toggleGoing, signIn, signInWithGoogle, saveProfile, backendEnabled } = useApp();
  const [step, setStep] = useState('idle');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const isGoing = going.includes(slug);

  async function handlePrimary() {
    if (!backendEnabled) return;
    if (!session) { setStep('email'); return; }
    if (!profile) { setStep('name'); return; }
    setBusy(true);
    const { error } = await toggleGoing(slug);
    setBusy(false);
    if (error) setNote(error);
    else { setNote(''); onCounted?.(); if (typeof window !== 'undefined') window.dispatchEvent(new Event('runcal:rsvp')); }
  }

  async function sendLink(event) {
    event.preventDefault();
    setBusy(true);
    const { error } = await signIn(email.trim());
    setBusy(false);
    if (error) setNote(error);
    else { setStep('sent'); setNote(''); }
  }

  async function saveName(event) {
    event.preventDefault();
    setBusy(true);
    const { error } = await saveProfile(name.trim() || email.split('@')[0], city);
    setBusy(false);
    if (error) { setNote(error); return; }
    setStep('idle');
    const result = await toggleGoing(slug);
    if (result.error) setNote(result.error);
    else { onCounted?.(); if (typeof window !== 'undefined') window.dispatchEvent(new Event('runcal:rsvp')); }
  }

  return (
    <div className="going-box">
      {step === 'email' ? (
        <div className="inline-form">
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
        <form className="inline-form" onSubmit={sendLink}>
          <label className="micro" htmlFor="going-email">Or get a sign-in link by email</label>
          <input
            id="going-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
          <div className="inline-actions">
            <button type="submit" className="btn btn-ghost" disabled={busy}>
              {busy ? 'Sending…' : 'Send me a link'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setStep('idle')}>Cancel</button>
          </div>
        </form>
        </div>
      ) : step === 'sent' ? (
        <div className="inline-note">
          <strong>Check your inbox.</strong> The link signs you in on this device. Then tap
          &ldquo;I&rsquo;m going&rdquo; again.
        </div>
      ) : step === 'name' ? (
        <form className="inline-form" onSubmit={saveName}>
          <label className="micro" htmlFor="going-name">Name shown to other runners</label>
          <input
            id="going-name"
            type="text"
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
          <div className="inline-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : `Save and say I'm going`}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          data-on={isGoing ? 'true' : 'false'}
          aria-pressed={isGoing}
          onClick={handlePrimary}
          disabled={busy}
        >
          {isGoing ? (
            <>
              <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
                <path d="M3.5 9l3.4 3.4L13.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              You&rsquo;re going
            </>
          ) : (
            <>
              <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
                <path d="M8.5 3.5v10M3.5 8.5h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              I&rsquo;m going
            </>
          )}
        </button>
      )}
      {note ? <p className="inline-error">{note}</p> : null}
    </div>
  );
}
