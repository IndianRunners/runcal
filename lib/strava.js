// Talking to the strava function from the browser: sign-up, connect, and calls as the signed-in runner.
import { supabase } from './supabase';

// Every Strava call goes through our own host. /strava/ is a rewrite to the
// function, so the address bar stays on runcal.link even when the call is a
// navigation rather than a fetch.
const FN = '/strava/';

// A phone or tablet, decided the way the request asked: a mobile user agent, a
// coarse pointer with touch, or iPadOS pretending to be a Mac. Never width alone.
export const isMobileDevice = () => {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const phoneUa = /Android|iPhone|iPod|iPad|Windows Phone|IEMobile|Opera Mini|Mobile/i.test(ua);
  const iPadOnMac = /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touch = (navigator.maxTouchPoints || 0) > 0;
  return phoneUa || iPadOnMac || (coarse && touch);
};

export const stravaUrl = (action, params = {}) => {
  const here = typeof window !== 'undefined' ? window.location.origin : 'https://runcal.link';
  const u = new URL(FN, here);
  u.searchParams.set('action', action);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
};

// A call to the function as the signed-in runner. With a payload it is a POST:
// the actions that change something read what to change from the body.
export async function callFn(action, payload, params) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = await fetch(stravaUrl(action, params), payload
    ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(payload) }
    : { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
  return body;
}

// What the function says when it refuses, in words a runner can act on.
const WHY = [
  [/already linked/i, 'That Strava account is already linked to another RunCal account. Sign in to that one, or disconnect Strava there first.'],
  [/activity:read/i, 'Strava needs the box for viewing your activities ticked. Connect again and leave it on.'],
  [/sign in first|another account|not yours/i, 'Sign in to RunCal in this browser, then connect Strava again.'],
  [/state|expired|code/i, 'That Strava link has expired or was already used. Start again from the button.'],
];
export const why = (e, fallback) => (WHY.find(([re]) => re.test(e?.message || '')) || [])[1] || fallback;

// A status code is not something to show a runner. The function's own words
// are worth keeping; "Strava returned 404" and a bare network error are not.
export function readable(e) {
  const m = String(e?.message || '').trim();
  if (!m) return 'Could not reach Strava. Tap to try again.';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'No connection. Tap to try again.';
  if (/^strava returned \d+$/i.test(m) || /^http \d+/i.test(m) || /^\d{3}$/.test(m)) return 'Could not reach Strava. Tap to try again.';
  return m;
}

// Sign up, or connect from an account that already exists. Both end at the
// same place: a session for a runner whose Strava is linked to them.
export const NONCE_KEY = 'runcal:strava-nonce';
// Set while gear is on for the account last signed in here, so sign-in asks for it too.
export const GEAR_KEY = 'runcal:gear';
// The value this browser kept when it started a Strava sign-up, if it is fresh.
export function ownNonce() {
  try {
    const v = JSON.parse(localStorage.getItem(NONCE_KEY) || 'null');
    return v?.n && Date.now() - v.at < 30 * 60 * 1000 ? v.n : null;
  } catch { return null; }
}

// The Strava app returns the runner to the phone's default browser (Safari on
// an iPhone). From a home-screen RunCal or another iPhone browser that is not
// where sign-in started, so those stay on Strava's web page instead.
const appHop = () => isMobileDevice()
  && !window.matchMedia?.('(display-mode: standalone)').matches && !navigator.standalone
  && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);

// Kept in this browser: a sign-in (Strava, COROS or Garmin) only finishes where
// it started. A fresh one is reused, so two sign-in buttons on a page agree.
export function browserNonce() {
  let nonce = null;
  try { const v = JSON.parse(localStorage.getItem(NONCE_KEY) || 'null'); if (v?.n && Date.now() - v.at < 10 * 60000) nonce = v.n; } catch {}
  if (!nonce) {
    nonce = crypto.randomUUID();
    try { localStorage.setItem(NONCE_KEY, JSON.stringify({ n: nonce, at: Date.now() })); } catch {}
  }
  return nonce;
}

export async function startStrava(action, params) {
  if (action === 'signup') {
    const nonce = browserNonce();
    let gear = null;
    try { gear = localStorage.getItem(GEAR_KEY) === '1' ? '1' : null; } catch {}
    const res = await fetch(stravaUrl('signup', { nonce, gear, mobile: appHop() ? '1' : '0' }));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
    return body; // { url, web, mobile }: the caller decides how to open it
  }
  return await callFn('connect', null, { ...params, mobile: appHop() ? '1' : '0' });
}

// Sign in with a watch account instead: 'COROS' or 'Garmin'. Goes to its page, or throws.
export async function startWatch(who) {
  const res = await fetch(`/${who.toLowerCase()}/?action=connect&mode=signin&nonce=${browserNonce()}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) throw new Error(body.error || `${who} did not answer`);
  window.location.href = body.url;
}
