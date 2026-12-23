// Daily runs: time, pace and calendar helpers shared by the runs screens.
import list from '@/data/run-cities.json';

const WEEK = 7 * 864e5;
const SITE = 'https://runcal.link';

// Open runs are hosted in these cities. A shakeout takes its race's city.
export const RUN_CITIES = list.cities;
export const SHAKEOUT_DAYS = 14;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// Hosting a shakeout opens two weeks before race day and ends on it. Dates are IST days.
export const shakeoutFrom = (raceDate) => addDays(raceDate, -SHAKEOUT_DAYS);
export const shakeoutOpen = (raceDate, today) => !!raceDate && today >= shakeoutFrom(raceDate) && today <= raceDate;
export const dayBefore = (raceDate) => addDays(raceDate, -1);

// A shakeout or breakfast is shared as its race page, so the preview shows the race.
export function runUrl(r) {
  const origin = typeof window === 'undefined' ? SITE : window.location.origin;
  return r.race_slug ? `${origin}/race/${r.race_slug}/?run=${r.id}` : `${origin}/runs/?run=${r.id}`;
}
// The same test the database applies to a map link. The domains are spelled
// out: google.[a-z.]+ let google.evil.io through.
export const MAP_LINK = /^https:\/\/((www\.)?google\.(com|co\.in)\/maps|maps\.google\.(com|co\.in)\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?openstreetmap\.org\/)/i;
// The host's own map link, or a search for the meeting point. A link saved
// before the test was tightened falls back to the search.
export const mapLink = (r) => (MAP_LINK.test(r.map_url || '') ? r.map_url : null) || (r.meeting_point
  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([r.meeting_point, r.city, 'India'].filter(Boolean).join(', '))}` : null);


// Mirrors public.run_next_at: the next time a run happens, or null once it is over.
export function nextAt(run, now = Date.now()) {
  const start = Date.parse(run.starts_at);
  const len = run.duration_min * 6e4;
  let at = start;
  if (run.repeats_weekly && start + len < now) at = start + Math.ceil((now - start - len) / WEEK) * WEEK;
  if (at + len < now) return null;
  if (run.repeat_until && new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) > run.repeat_until) return null;
  return at;
}

export const pace = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const paceRange = (r) => (r.pace_from_s ? `${pace(r.pace_from_s)}${r.pace_to_s && r.pace_to_s !== r.pace_from_s ? `–${pace(r.pace_to_s)}` : ''} /km` : null);
export const km = (v) => (v == null ? null : `${Number(v)} km`);

// A run happens at a place in India, so its day and time are India's, whatever
// clock the visitor's phone is on. A runner looking from abroad sees the time
// the group actually meets, marked as India time.
const IST = 'Asia/Kolkata';
const fmt = (opts) => new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...opts });
export const awayFromIST = () => new Date().getTimezoneOffset() !== -330;
export const timeOf = (t) => fmt({ hour: 'numeric', minute: '2-digit' }).format(t).replace(' ', ' ');
export const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: IST });
// "06:30", for a time input.
export const clockOf = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
// 0 Sunday to 6 Saturday, in India.
export const dowOf = (t) => new Date(t + 330 * 6e4).getUTCDay();
// The instant a day and a wall-clock time in India name.
export const atIST = (day, time) => new Date(`${day}T${String(time).slice(0, 5)}:00+05:30`);
export function dayLabel(t, now = Date.now()) {
  const k = dayKey(t);
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(now + 864e5)) return 'Tomorrow';
  return fmt({ weekday: 'long', day: 'numeric', month: 'short' }).format(t);
}
export const weekday = (t) => fmt({ weekday: 'long' }).format(t);
export const longWhen = (t) => `${fmt({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(t)}${awayFromIST() ? ' IST' : ''}`;
export function duration(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

// One run as an .ics file, for calendars that do not subscribe to feeds.
const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = (t) => new Date(t).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
export function runIcs(run, url) {
  const start = Date.parse(run.starts_at);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RunCal//runcal.link//EN', 'BEGIN:VEVENT',
    `UID:run-${run.id}@runcal.link`, `DTSTAMP:${utc(Date.now())}`,
    `DTSTART:${utc(start)}`, `DTEND:${utc(start + run.duration_min * 6e4)}`,
    `SUMMARY:${esc(run.title)}`,
    run.repeats_weekly && `RRULE:FREQ=WEEKLY${run.repeat_until ? `;UNTIL=${run.repeat_until.replace(/-/g, '')}T235959Z` : ''}`,
    run.meeting_point && `LOCATION:${esc([run.meeting_point, run.city].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${esc([km(run.distance_km), paceRange(run) && `Pace ${paceRange(run)}`, run.notes, url].filter(Boolean).join('\n'))}`,
    url && `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean);
  return lines.join('\r\n') + '\r\n';
}

// The message a runner sends friends. Only what the run itself says.
export function inviteText(r, at, url) {
  return [
    r.kind === 'ride' ? `Ride with me: ${r.title}` : r.kind === 'breakfast' ? `Breakfast with me: ${r.title}` : r.kind === 'birthday' ? `It’s my birthday run: ${r.title}. Run it with me` : `Run with me: ${r.title}`,
    longWhen(at),
    [r.meeting_point, r.city].filter(Boolean).join(', '),
    km(r.distance_km),
    `Join here: ${url}`,
  ].filter(Boolean).join('\n');
}

export const HOST_NEEDS = 'To host an open run, connect Strava and add your Instagram on your account page, so runners know who is hosting.';
export const friendly = (m = '') =>
  /host_needs_strava_instagram/.test(m) ? HOST_NEEDS
    : /full/.test(m) ? 'This run is full.'
    : /cancelled/.test(m) ? 'This run was cancelled.'
      : /over/.test(m) ? 'This run is over.'
        : /too many/.test(m) ? 'That is a lot of runs for one day. Try again tomorrow.'
          : /shakeout: opens/.test(m) ? 'Shakeout runs open two weeks before race day.'
            : /shakeout: flagship/.test(m) ? 'Shakeout runs are for flagship races only.'
            : /breakfast:/.test(m) ? 'Breakfast is on race day.'
            : /shakeout:/.test(m) ? 'A shakeout run happens in the two weeks before race day.'
              : /start time:/.test(m) ? 'That start time has already passed. Pick a later time, or another day.'
              : /open runs:/.test(m) ? 'Pick one of the listed cities for an open run.'
          : /runs_check|check constraint/.test(m) ? 'Check the details: no links in the text, and an open run needs a meeting point.'
            : /map_url/.test(m) ? 'The map link must be a Google Maps or OpenStreetMap link.'
              : 'That did not work. Try again.';
