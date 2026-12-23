'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { takePage } from '@/components/account/Session';
import { NONCE_KEY, callFn, ownNonce, readable, startStrava, startWatch, stravaUrl, why } from '@/lib/strava';

// The page Strava sends the runner back to. Sign-up and connect arrive on the
// same path, so the state decides which exchange to run: a signed state carries
// a dot, a stored one is a plain uuid.
export default function StravaReturn() {
  const [note, setNote] = useState(null);
  // Set when a sign-in came back to a browser that did not start it: the provider
  // to start again from here, so the runner always has something to tap.
  const [again, setAgain] = useState(null);

  useEffect(() => {
    if (!supabase) return;
    const q = new URLSearchParams(window.location.search);
    // Sign-in tokens come in the fragment, which never reaches a server log.
    for (const [k, v] of new URLSearchParams(window.location.hash.slice(1))) q.set(k, v);
    const code = q.get('code');
    const state = q.get('state') || '';
    const done = q.get('strava');
    const t = q.get('t');
    const n = q.get('n');
    const refused = q.get('error');

    // Take the credential out of the address bar first, before anything else
    // runs: the code and state are one-shot secrets and the t is a live
    // sign-in token, so neither belongs on screen or in history. The values are
    // already in memory above.
    if (code || state || t || done) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const connected = () => {
      setNote('Strava is connected.');
      callFn('sync').then((r) => { if (r?.pulled) setNote(`Strava is connected. ${r.pulled} run${r.pulled === 1 ? '' : 's'} pulled in.`); })
        .catch(() => {});
    };

    // Cancel on Strava's screen comes back here with an error and no code.
    // Nothing was connected, so nothing may say that it was.
    if (refused && !code) {
      if (done) setNote(done === 'signup' ? 'Strava sign-up was cancelled. Nothing was created.' : 'Strava was not connected. Nothing changed.');
      return;
    }
    // The function could not finish a sign-up and sent the runner back to say so.
    if (done === 'failed') {
      setNote(why({ message: q.get('why') || '' }, 'Strava sign-up did not finish. Try again from Sign in.'));
      return;
    }
    // A sign-up this browser did not start, or started too long ago: someone
    // else's link. Following it would sign this browser into their account.
    const via = done === 'signed' ? 'Strava' : q.get('coros') === 'signed' ? 'COROS' : q.get('garmin') === 'signed' ? 'Garmin' : null;
    const foreign = (browser) => {
      if (browser && browser === ownNonce()) return false;
      const who = via || 'Strava';
      setNote(`${who} came back to a different browser, so this one is not signed in. Start again here and it finishes here.`);
      setAgain(who);
      return true;
    };
    if (code && state.includes('.')) {
      // Sign-up: nobody is signed in yet, so the function finishes it and sends
      // the browser back with a one-time sign-in token.
      if (foreign(state.split('.')[2])) return;
      window.location.replace(stravaUrl('signup_callback', { code, state }));
      return;
    }
    if (code && state) {
      // Connect: sent as the signed-in runner, so the function can check that
      // the Strava account is being linked by the runner who asked for it.
      setNote('Connecting Strava…');
      (async () => {
        try {
          await callFn('callback', null, { code, state });
          connected();
        } catch (e) {
          // No answer at all (a redirect the browser would not follow, a dropped
          // line) is not a refusal: the connection row says what happened.
          const { data } = e instanceof TypeError
            ? await supabase.from('strava_connections').select('revoked').maybeSingle() : { data: null };
          if (data && !data.revoked) connected();
          else setNote(why(e, 'Strava could not be connected. Try again from your account page.'));
        }
      })();
      return;
    }
    if (via && t) {
      if (foreign(n)) return;
      try { localStorage.removeItem(NONCE_KEY); } catch {}
      supabase.auth.verifyOtp({ token_hash: t, type: 'magiclink' }).then(({ error }) => {
        if (error) { setNote(`${via} said yes, but the sign-in did not start. Try Sign in again.`); return; }
        // Back to the page the runner was on when they chose Strava.
        const back = takePage();
        window.location.replace(back && back !== '/runs/' ? back : via === 'Strava' ? '/runs/?strava=connected' : '/runs/');
      });
      return;
    }
    if (done === 'connected') connected();
  }, []);

  // A sign-in that landed in the wrong browser used to end in a sentence and no
  // way on. This starts the same provider again from this browser, which is where
  // the callback will now come back to.
  const restart = async (who) => {
    setAgain(null);
    setNote(`Opening ${who}...`);
    try {
      if (who === 'Strava') {
        const r = await startStrava('signup');
        window.location.href = r.mobile && r.web ? r.web : r.url;
        return;
      }
      await startWatch(who);
    } catch (e) {
      setNote(readable(e));
      setAgain(who);
    }
  };

  if (!note) return null;
  return (
    <div className="card card-pad" style={{ marginBottom: 16 }} role="status">
      <p style={{ margin: 0 }}>{note}</p>
      {again && (
        <button type="button" className="btn primary" style={{ marginTop: 12 }} onClick={() => restart(again)}>
          Continue with {again} here
        </button>
      )}
    </div>
  );
}
