'use client';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// What this page was opened with. The auth client clears a sign-in out of the
// address as soon as it has read it, so anything that needs to know how the
// visit began reads it here, taken before the client starts.
export const arrival = typeof window === 'undefined' ? '' : window.location.hash;

// null when the site is built without a database: the calendar still works,
// and the account features show as unavailable instead of failing.
// A session in the address is never taken: anyone could send a link that signs
// this browser into their account. Sign-in goes through verifyOtp only.
export const supabase = url && key
  ? createClient(url, key, { auth: { flowType: 'implicit', detectSessionInUrl: false, persistSession: true } })
  : null;

// One save for a runner's Strava settings row. No row changed (Strava
// disconnected in another tab) is a failure too. Returns what to tell them, or null.
export async function saveConn(userId, change) {
  const { data, error } = await supabase.from('strava_connections').update(change).eq('user_id', userId).select('user_id');
  return error ? 'Could not save that. Try again.' : data?.length ? null : 'Strava is no longer connected. Reload the page.';
}
