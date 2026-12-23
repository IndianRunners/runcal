// The Strava function: /connect, /callback and /sync, all inside the Supabase
// project. The client secret is a function secret; the service role key is the
// one Supabase injects. Vercel never sees either.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  authorizeUrl, exchangeCode, refreshTokens, pullActivities, kindOf, SPORTS, rideBlock, walkBlock, toRow,
  canReadActivities, MIN_SYNC_GAP_MS, API_BASE, gearOf, weatherLine, skyLine, atHour, type Weather,
  roadBlock, withRoadBlock, pickQuote, hasOurBlock, isOn, type Prefs, signStateWith, checkStateWith,
  quoteKind, quotesFor, pbLine, limiter,
} from './strava.ts';
// Calls a runner sets off by hand, against the app's shared Strava allowance.
const gearOver = limiter(2, 10 * 60_000);
const tagOver = limiter(6, 60_000);
import { distanceStat, streakStat, daysUnbroken, startOfMonth, goalStat, type Goals, rideMonthStat, rideStreakStat, walkWeekStat, walkStreakStat, weekKmStat, milestoneStat, yearMarks, everestStat, startOfYear } from './stats.ts';
import { squaresOf, cityAt, exploreStat, routeArt, paceBars, decodePolyline } from './art.ts';
import CITIES from './cities.json' with { type: 'json' };
import RACE_FACTS from './race-facts.json' with { type: 'json' };
import { sessionOf, sessionHead, sessionLine } from './workout.ts';
import { raceDayLines, raceReachM, type Facts } from './race.ts';
import { isMilestone, raceOn, raceDayLine, raceTitle, titleDecision, nameFor, firstMoment, firstFloorM, smartTitle, brickLine, feelOf, type Leg, matchRun, groupRunLine, rideMoment, longestMoment, type Going, type GroupRun } from './moments.ts';
import quotesCore from './quotes-core.json' with { type: 'json' };
import quotesOpen from './quotes-open.json' with { type: 'json' };

// The service key, whichever shape this project hands out. Newer projects
// inject SUPABASE_SECRET_KEYS (a JSON dictionary of sb_secret_ keys) and leave
// the legacy SUPABASE_SERVICE_ROLE_KEY empty, which would otherwise make every
// database call here fail silently.
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (legacy) return legacy;
  try {
    const dict = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const first = Object.values(dict).find((v) => typeof v === 'string' && v.length > 0);
    return (first as string) ?? '';
  } catch { return ''; }
}

const admin = () => createClient(
  Deno.env.get('SUPABASE_URL')!,
  serviceKey(),
  { auth: { persistSession: false } },
);

// activity:write is what lets the countdown line be written back into the
// runner's own activity description. Strava only grants it on approval, so a
// token without it simply skips the write instead of failing the flow.
const SCOPE = 'read,activity:read_all,activity:write';
// Shoes and bikes sit on the full athlete record, which needs this one more.
const GEAR_SCOPE = `${SCOPE},profile:read_all`;
const canReadGear = (scope: string | null) => /(^|[ ,])profile:read_all([ ,]|$)/.test(scope ?? '');

// A phone or tablet gets the mobile authorize endpoint so the runner approves
// in the app. The site sends mobile=1 from its own detection (user agent, a
// coarse pointer and touch, and iPadOS reporting itself as a Mac); the user
// agent here is only the fallback for a direct navigation.
const MOBILE_UA = /Android|iPhone|iPod|iPad|Windows Phone|IEMobile|Opera Mini|Mobile/i;
// In-app browsers often swallow the app intent and leave the runner staring at
// nothing, so they skip the attempt and go straight to the web flow.
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|GSA\/|Twitter/i;
const onPhone = (req: Request, url: URL) => {
  // The site says which, from what it can see (iPad, home-screen app); the user agent is only a fallback.
  if (url.searchParams.get('mobile') === '1') return true;
  if (url.searchParams.get('mobile') === '0') return false;
  return MOBILE_UA.test(req.headers.get('user-agent') ?? '');
};
const inApp = (req: Request) => IN_APP.test(req.headers.get('user-agent') ?? '');

const SECRET = () => Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';

// The sign-up round trip starts with nobody signed in, so it cannot leave a row
// keyed to a user. The state is signed with the client secret instead: no
// storage, nothing to guess, and a tampered state is refused.
// The sign-up state is signed with the client secret: see signState in strava.ts.
const signState = (purpose: string, browser: string) => signStateWith(SECRET(), purpose, browser);
const checkState = (state: string) => checkStateWith(SECRET(), state);

const REDIRECT = () => Deno.env.get('STRAVA_REDIRECT_URI') ?? 'https://runcal.link/runs/?strava=connected';
const SITE = () => Deno.env.get('SITE_URL') ?? 'https://runcal.link';
// The site calls connect and sync from the browser, so those responses have to
// carry CORS headers. Only the two origins the site is served from are allowed,
// and the answer still depends on the caller's own token: CORS says who may
// read a response, never who may act.
const ALLOWED = ['https://runcal.link', 'https://www.runcal.link', 'http://localhost:3000'];

const cors = (req: Request): Record<string, string> => {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (ALLOWED.includes(origin)) headers['access-control-allow-origin'] = origin;
  return headers;
};

const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req) },
});

// The database client answers with an error rather than throwing. For writes that must not be lost quietly.
function must<T extends { error: { message: string } | null }>(r: T): T {
  if (r.error) throw new Error(r.error.message);
  return r;
}

// The one line in a runner's activity description that is ours. Everything he
// wrote stays exactly where he put it: we append ours once, and after that we
// only ever refresh our own line in place.
// His own quote bank, reused rather than rewritten. The running-facing
// categories only: a line about wealth under a run would read as noise.
// Of those, only the short ones about effort (marked "m" in the file): one
// quiet line under a run, never a paragraph and never off the subject.
const QUOTE_BANK = (quotesCore as Array<{ t: string; a: string; c?: string; m?: number }>)
  .filter((q) => q?.t && q?.a && q.m === 1)
  .map((q) => ({ t: q.t, a: q.a, k: quoteKind(q) }))
  // Plus short quotes about effort taken from openly licensed collections
  // (see QUOTES.md), so two runners, or two runs, rarely carry the same one.
  .concat((quotesOpen as Array<{ t: string; a: string }>).filter((q) => q?.t && q?.a).map((q) => ({ t: q.t, a: q.a, k: quoteKind(q) })))
  // One line on a phone, two at most: a long quote would take over the post.
  .filter((q) => q.t.length + q.a.length <= 90);

// The quotes this runner has already had, so he is not given one twice.
async function usedQuotes(userId: string): Promise<Set<string>> {
  const { data } = await admin().from('strava_activities').select('road_quote').eq('user_id', userId).not('road_quote', 'is', null).limit(2000);
  return new Set((data ?? []).map((r: any) => String(r.road_quote)));
}

// The race the countdown is about: the next one he has said he is going to.
// A race he only follows for reminders is not his race, so it gets no countdown.
async function nextRace(userId: string): Promise<{ name: string; date: string } | null> {
  const db = admin();
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const { data: mine } = await db.from('rsvps').select('edition_id').eq('user_id', userId);
  const ids = (mine ?? []).map((r: any) => r.edition_id).filter(Boolean);
  if (ids.length) {
    const { data } = await db.from('race_editions').select('date, races(name)').in('id', ids).gte('date', today).order('date', { ascending: true }).limit(1);
    const row: any = (data ?? [])[0];
    if (row?.date) return { name: row.races?.name ?? 'your race', date: row.date };
  }
  return null;
}

// Whole India days from the day this activity started to the race day.
const daysFrom = (startedAt: string, date: string) =>
  Math.round((Date.parse(date) - Date.parse(new Date(Date.parse(startedAt) + 330 * 60000).toISOString().slice(0, 10))) / 86400000);

// "First half marathon" and the like, from the distances of every earlier
// activity of this kind. Only asked once his whole history is here.
async function firstFor(db: ReturnType<typeof admin>, userId: string, act: any, kind: 'run' | 'ride' | 'walk' | 'swim'): Promise<string | null> {
  const distanceM = Number(act.distance || 0);
  if (!firstMoment(kind, distanceM, [])) return null; // too short to be a first of anything
  const { data, error } = await db.from('strava_activities').select('distance_m').eq('user_id', userId).in('sport_type', SPORTS[kind])
    .neq('strava_activity_id', act.id).lt('started_at', act.start_date).gte('distance_m', firstFloorM(kind)).order('distance_m', { ascending: false }).limit(1000);
  if (error) return null;
  return firstMoment(kind, distanceM, (data ?? []).map((r: any) => Number(r.distance_m || 0)));
}

const daysUntil = (date: string) => {
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
};

// Every race he has said he is going to, with the distance and the day he said so.
async function goingTo(userId: string): Promise<Going[]> {
  const { data } = await admin().from('rsvps').select('distance, created_at, race_editions(date, races(slug, name))').eq('user_id', userId);
  return (data ?? []).map((r: any) => ({
    slug: r.race_editions?.races?.slug ?? null, name: r.race_editions?.races?.name ?? 'your race', date: r.race_editions?.date ?? null,
    distance: r.distance ?? null, since: r.created_at ?? null,
  }));
}

// Open runs he hosts or has joined, with the host's first name for the line.
async function groupRuns(userId: string, rides = false): Promise<Array<GroupRun & { host_id: string }>> {
  const db = admin();
  const { data: joins } = await db.from('run_joins').select('run_id').eq('user_id', userId);
  const ids = (joins ?? []).map((j: any) => j.run_id);
  const cols = 'id, host_id, kind, starts_at, duration_min, repeats_weekly, repeat_until, hosted_by, joined';
  const [mine, theirs] = await Promise.all([
    db.from('runs').select(cols).eq('host_id', userId).eq('visibility', 'open').eq('cancelled', false),
    ids.length ? db.from('runs').select(cols).in('id', ids).eq('cancelled', false) : Promise.resolve({ data: [] as any[] }),
  ]);
  // A run matches the runs, a ride the rides, never the other way round. Breakfast is neither.
  const rows = ([...(mine.data ?? []), ...(theirs.data ?? [])] as any[]).filter((r) => r.kind !== 'breakfast' && (r.kind === 'ride') === rides);
  const hosts = [...new Set(rows.map((r) => r.host_id))];
  const { data: names } = hosts.length ? await db.from('profiles').select('user_id, display_name').in('user_id', hosts) : { data: [] as any[] };
  const first = new Map((names ?? []).map((p: any) => [p.user_id, String(p.display_name ?? '').trim().split(' ')[0] || null]));
  return rows.map((r) => ({ ...r, host_name: first.get(r.host_id) ?? null }));
}


// A connection without a profile row is a half-finished signup: the site has
// nothing to greet the runner with and the calendar has no name to show. The
// row is created here from Strava's own athlete record, never from a guess.
async function ensureProfile(userId: string, access?: string): Promise<void> {
  const db = admin();
  const { data: row } = await db.from('profiles').select('user_id').eq('user_id', userId).maybeSingle();
  if (row) return;
  let name = '';
  let city = '';
  if (access) {
    const res = await fetch(new URL('/api/v3/athlete', API_BASE()), { headers: { authorization: `Bearer ${access}` } });
    if (res.ok) {
      const a: any = await res.json().catch(() => null);
      name = `${a?.firstname ?? ''} ${a?.lastname ?? ''}`.trim();
      city = String(a?.city ?? '').trim();
    }
  }
  const { error } = await db.from('profiles').insert({
    user_id: userId,
    display_name: name.length >= 2 ? name.slice(0, 40) : 'Runner',
    city: city.length >= 2 ? city.slice(0, 40) : 'India',
  });
  if (error && !/duplicate/i.test(error.message)) console.error('profile insert failed', error.message);
}

// The weather at the start of an outdoor activity, from Open-Meteo (free, no
// key). The position goes rounded to about a kilometre. Any failure: no line.
// With air quality switched off it is not asked for, so no line or name mentions it.
async function weatherAt(act: any, aqi = true): Promise<Weather | null> {
  const [lat, lng] = Array.isArray(act?.start_latlng) ? act.start_latlng : [];
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || act.trainer || /Virtual/.test(act.sport_type ?? '')) return null;
  const q = `latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&past_days=3&forecast_days=1&timezone=UTC`;
  const get = (u: string) => fetch(u, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [w, a] = await Promise.all([
    get(`https://api.open-meteo.com/v1/forecast?${q}&hourly=temperature_2m,relative_humidity_2m`),
    aqi ? get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=us_aqi`) : null,
  ]);
  const c = atHour(w?.hourly?.time, w?.hourly?.temperature_2m, act.start_date);
  if (c == null) return null;
  return { c, rh: atHour(w.hourly.time, w.hourly.relative_humidity_2m, act.start_date), aqi: atHour(a?.hourly?.time, a?.hourly?.us_aqi, act.start_date) };
}

// A new activity: put the countdown into its description. Only ever for the
// athlete the event names, and only for an athlete we hold a live grant for.
// The squares line and the text art, shared by every kind.
async function extrasFor(db: ReturnType<typeof admin>, userId: string, act: any, prefs: Prefs, full: boolean): Promise<{ explore: string | null; art: string | null }> {
  const line = act.map?.summary_polyline ?? null;
  let explore: string | null = null;
  const city = isOn(prefs, 'explore') && full && line && Number(act.distance || 0) >= 1000 ? cityAt(decodePolyline(line)[0], CITIES) : null;
  if (city) {
    const rows: Array<{ summary_polyline: string | null; distance_m: number; sport_type: string }> = [];
    // The database answers 1,000 rows at a time, and a missing page would make old squares look new.
    let whole = false;
    for (let i = 0; !whole; i += 1000) {
      const { data, error } = await db.from('strava_activities').select('summary_polyline, distance_m, sport_type').eq('user_id', userId)
        .in('sport_type', [...SPORTS.run, ...SPORTS.ride, ...SPORTS.walk]).neq('strava_activity_id', act.id).lt('started_at', act.start_date)
        .order('strava_activity_id').range(i, i + 999);
      if (error) break;
      rows.push(...data);
      whole = data.length < 1000;
    }
    // An outdoor activity stored without its line would do the same: then say nothing.
    if (whole && !rows.some((r) => !r.summary_polyline && Number(r.distance_m) >= 1000 && !r.sport_type.startsWith('Virtual'))) {
      const before = new Set<string>();
      for (const r of rows) for (const k of squaresOf(r.summary_polyline)) before.add(k);
      explore = exploreStat(before, squaresOf(line), city, (CITIES as Record<string, { lat: number; lon: number }>)[city]);
    }
  }
  const bars = kindOf(act) === 'run' ? paceBars(act.splits_metric) : null;
  const art = prefs.art === true && Number(act.distance || 0) >= 1000 ? [routeArt(line), bars && `${bars} pace by km`].filter(Boolean).join('\n') || null : null;
  return { explore, art };
}

async function stampActivity(ownerId: number, activityId: number, read?: any): Promise<string> {
  try {
    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('user_id, athlete_id, revoked, description_opt_in, race_title_opt_in, prefs, goals, history_complete').eq('athlete_id', ownerId).maybeSingle();
    if (!conn || conn.revoked) return 'no connection for that athlete';
    const access = await accessFor(conn.user_id);
    if (!access) return 'no tokens';

    await ensureProfile(conn.user_id, access);
    let act: any = read;
    if (!act) {
      const got = await fetch(new URL(`/api/v3/activities/${activityId}`, API_BASE()), { headers: { authorization: `Bearer ${access}` } });
      if (!got.ok) return `strava said ${got.status} on the activity read`;
      act = await got.json();
    }
    if (act?.athlete?.id && Number(act.athlete.id) !== Number(ownerId)) return 'activity belongs to another athlete';
    if (!act?.id) return 'no activity';
    // Store it before counting, so the numbers include it and the line we
    // write has a row to be remembered on. Strength and other sessions are
    // kept for the recaps but get no lines.
    if (!read) must(await db.from('strava_activities').upsert(toRow(conn.user_id, act), { onConflict: 'user_id,strava_activity_id' }));
    // Their switch, not ours: nothing is written until the runner turns it on.
    if (!conn.description_opt_in) return 'stored; runner has not turned the description block on';
    const race = await nextRace(conn.user_id);
    const kind = kindOf(act);
    if (!kind) return 'not a run, ride, walk or swim: stored, no lines';
    // An old activity uploaded today (a watch import, a manual backfill) is counted, never rewritten.
    if (Date.now() - (Date.parse(act.start_date) || 0) > 3 * 86400000) return 'older than three days, counted only';
    const first = conn.history_complete ? await firstFor(db, conn.user_id, act, kind) : null;
    if (kind !== 'run') return await stampOther(db, conn.user_id, act, kind, access, conn.prefs ?? {}, conn.goals?.[kind], first, Boolean(conn.history_complete));

    // The line this one activity earns, if any: race day, a run he hosted or
    // joined.
    const going = await goingTo(conn.user_id);
    let moment: string | null = null;
    if (act?.start_date) {
      const raceDay = raceDayLine(act.start_date, going, Number(act.distance || 0));
      // "First marathon · Tata Mumbai Marathon" beats "Marathon day · ..." when both are true.
      moment = raceDay && first ? `${first} · ${raceDay.split(' · ').slice(1).join(' · ')}` : raceDay ?? first;
      // A brick or a duathlon session, only for those who said they train for one.
      if (!moment && conn.prefs?.multisport === true) {
        const from = new Date(Date.parse(act.start_date) - 8 * 3600000).toISOString();
        const { data: legs } = await db.from('strava_activities').select('sport_type, started_at, moving_time_s, distance_m')
          .eq('user_id', conn.user_id).neq('strava_activity_id', activityId).gte('started_at', from).lt('started_at', act.start_date);
        moment = brickLine({ started_at: act.start_date, distance_m: Number(act.distance || 0) }, (legs ?? []) as Leg[]);
      }
      if (!moment) {
        const run = matchRun(act.start_date, await groupRuns(conn.user_id));
        if (run) moment = groupRunLine(run, (run as any).host_id === conn.user_id);
      }
    }
    // No race and no moment is not a reason to write nothing: the block then
    // carries the quote and the numbers, which is the shape he specified.

    // Only what he actually did. The distance stats cover the calendar month;
    // the streak needs longer history than that to be able to say anything.
    const since = new Date(Date.now() - 400 * 86400000).toISOString();
    const { data: acts } = await db.from('strava_activities').select('started_at, distance_m, moving_time_s').eq('user_id', conn.user_id).in('sport_type', SPORTS.run).gte('started_at', since);
    // Everything is counted as of this run, so a late sync or a refresh never adds later runs.
    const at = Date.parse(act.start_date) || Date.now();
    const rows = ((acts ?? []) as Array<{ started_at: string; distance_m: number; moving_time_s: number | null }>).filter((a) => Date.parse(a.started_at) <= at);
    const cutoff = startOfMonth(at);
    const distances = rows.filter((a) => Date.parse(a.started_at) >= cutoff).map((a) => Number(a.distance_m || 0));
    const dates = rows.map((a) => a.started_at);
    // Nothing better to say: the longest run of the month, from his own runs.
    if (!moment) moment = longestMoment('run', Number(act.distance || 0), rows.filter((a) => { const t = Date.parse(a.started_at); return t >= cutoff && t < at && Number(a.distance_m) >= 1000; }).map((a) => Number(a.distance_m || 0))); // blips are not runs to beat

    // The quote is chosen once per activity and stored, so a later refresh can
    // never re-roll it.
    const { data: row } = await db.from('strava_activities').select('road_quote, road_author, road_line, title_line, title_locked')
      .eq('user_id', conn.user_id).eq('strava_activity_id', activityId).maybeSingle();
    const quote = !isOn(conn.prefs, 'quotes') ? null
      : row?.road_quote && row?.road_author
        ? { t: row.road_quote, a: row.road_author }
        : pickQuote(quotesFor(QUOTE_BANK, conn.prefs?.quote_kind), activityId, await usedQuotes(conn.user_id));

    // The name first: a moment that becomes the name is not repeated below it.
    const name = String(act.name ?? '');
    const raceName = raceTitle(act.start_date ?? '', going, Number(act.distance || 0));
    const prefs: Prefs = conn.prefs ?? {};
    // One weather read serves the line and the name; switched off, neither mentions it.
    const wx = isOn(prefs, 'weather') ? await weatherAt(act, prefs.aqi === true) : null;
    const earlier = rows.filter((a) => Date.parse(a.started_at) < at && Date.parse(a.started_at) >= at - 28 * 86400000);
    const smart = prefs.smart_names === true ? smartTitle({
      kind: 'run', trail: act.sport_type === 'TrailRun', splits: act.splits_metric, distanceM: Number(act.distance || 0), startedAt: act.start_date, elevationM: act.total_elevation_gain,
      streakDays: daysUnbroken(dates, at), race: race ? { name: race.name, days: daysFrom(act.start_date, race.date) } : null,
      feel: feelOf({ distance_m: Number(act.distance || 0), moving_time_s: Number(act.moving_time || 0) }, earlier), wx,
    }, activityId) : null;
    const wanted = nameFor(raceName, moment, name, row?.title_line ?? null,
      { race: Boolean(conn.race_title_opt_in), moments: isOn(prefs, 'moment_names') }, smart);
    const call = titleDecision(name, wanted, row?.title_line ?? null, Boolean(row?.title_locked));
    // The moment is left out of the block only when it became the name.
    const titled = !raceName && wanted !== null && wanted !== smart && (call === 'write' || name === wanted);

    const yearM = rows.filter((a) => Date.parse(a.started_at) >= startOfYear(at)).reduce((s, a) => s + Number(a.distance_m || 0), 0);
    const { explore, art } = await extrasFor(db, conn.user_id, act, prefs, Boolean(conn.history_complete));
    // The race itself: how many times they had gone this far before, asked only once their whole history is in.
    const today = raceOn(act.start_date ?? '', going, Number(act.distance || 0));
    const reach = today ? raceReachM(today.distance) : null;
    const { count: past } = reach && conn.history_complete
      ? await db.from('strava_activities').select('*', { count: 'exact', head: true }).eq('user_id', conn.user_id).in('sport_type', SPORTS.run)
        .neq('strava_activity_id', act.id).lt('started_at', act.start_date).gte('distance_m', reach)
      : { count: null };
    const told = today ? raceDayLines(today, RACE_FACTS as Facts, {
      startedAt: act.start_date, distanceM: Number(act.distance || 0), splits: act.splits_metric, before: past, runs: conn.history_complete ? rows : null,
    }) : null;
    // Named after the race already: under it only a first is news, unless there is nothing else to tell.
    const named = raceName !== null && (call === 'write' || name === wanted);
    // A speed session, next to the last time they ran the same one.
    const session = today ? null : sessionOf(act.laps);
    const { data: last } = session
      ? await db.from('strava_activities').select('road_line, started_at').eq('user_id', conn.user_id).lt('started_at', act.start_date)
        .like('road_line', `%${sessionHead(session)}%`).order('started_at', { ascending: false }).limit(1).maybeSingle()
      : { data: null };
    const block = roadBlock({
      raceDay: told,
      session: session ? sessionLine(session, last ? { line: last.road_line, startedAt: last.started_at } : null) : null,
      explore, art,
      days: race ? daysUntil(race.date) : null,
      raceName: race?.name ?? null,
      moment: titled ? null : named && told?.length ? first : moment,
      countdown: race && isOn(prefs, 'countdown') ? isMilestone(daysUntil(race.date)) : false,
      // Counted up to this run, so a run synced the next morning still counts in its own week.
      goal: isOn(prefs, 'goal_line') ? goalStat(rows, conn.goals?.run, 'run', at) : null,
      weather: isOn(prefs, 'weather') ? weatherLine(wx) : null,
      sky: isOn(prefs, 'sunrise') ? skyLine(act) : null,
      distance: distanceStat(distances),
      week: weekKmStat(rows, at),
      pb: isOn(prefs, 'pb') ? pbLine(act.best_efforts) : null,
      // Only with his whole history in, or the year's total would be short.
      milestone: conn.history_complete && isOn(prefs, 'milestone') ? yearMarks(yearM - Number(act.distance || 0), yearM, new Date(at + 330 * 60000).getUTCFullYear()) : null,
      streak: streakStat(dates, at),
    }, quote);
    // One PUT carries whatever this event is allowed to change: the block, and
    // on a race day the name and the Competition tag.
    const patch: Record<string, unknown> = {};

    const before = String(act.description ?? '');
    let blockSay: string;
    if (!isOn(prefs, 'run')) blockSay = 'his runs switch is off';
    else if (!row?.road_line && hasOurBlock(before)) {
      // Ours is already there and we have no record of writing it: a repeated
      // event must not add a second copy.
      blockSay = 'the block was already there and unrecorded';
    } else {
      const next = withRoadBlock(before, block, row?.road_line ?? null);
      if (next === before) blockSay = 'the block was already right';
      else { patch.description = next; blockSay = 'wrote the block'; }
    }

    let titleSay: string;
    if (!wanted) titleSay = 'no name to give, or its switch is off; left alone';
    else if (call === 'lock') {
      titleSay = 'he renamed ours, locking it for good';
      await db.from('strava_activities').update({ title_locked: true })
        .eq('user_id', conn.user_id).eq('strava_activity_id', activityId);
    } else if (call === 'leave') titleSay = 'the name is already what it should be';
    else {
      patch.name = wanted;
      // Strava has no free tags: a race is its own run type, workout_type 1.
      if (raceName) patch.workout_type = RACE_TYPE.run;
      titleSay = raceName ? `named it ${wanted} and marked it a race` : `named it ${wanted}`;
    }

    if (!Object.keys(patch).length) return `${blockSay}; ${titleSay}`;
    const put = await fetch(new URL(`/api/v3/activities/${activityId}`, API_BASE()), {
      method: 'PUT',
      headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!put.ok) return `strava said ${put.status} on the write`;
    const saved: any = await put.json().catch(() => ({}));
    const remember: Record<string, unknown> = {};
    if (patch.description) {
      remember.road_line = block;
      // Remembered only if it made it into the block; a quote cut for length stays free for later runs.
      const used = quote && block.includes(quote.t) ? quote : null;
      remember.road_quote = used?.t ?? null;
      remember.road_author = used?.a ?? null;
    }
    if (patch.name) remember.title_line = patch.name;
    // Only what Strava's answer shows it kept.
    if (patch.workout_type !== undefined && saved?.workout_type === patch.workout_type) remember.tags_set = ['Competition'];
    await db.from('strava_activities').update(remember)
      .eq('user_id', conn.user_id).eq('strava_activity_id', activityId);
    return `${blockSay}; ${titleSay}`;
  } catch (err) { return `threw: ${String(err).slice(0, 120)}`; }
}

// A ride or a walk: its own block, counted only against its own kind. No race
// name, no countdown and no Competition tag: those belong to runs.
async function stampOther(db: ReturnType<typeof admin>, userId: string, act: any, kind: 'ride' | 'walk' | 'swim', access: string, prefs: Prefs, goal?: Goals, first: string | null = null, full = false): Promise<string> {
  const since = new Date(Date.now() - 400 * 86400000).toISOString();
  const { data: acts } = await db.from('strava_activities').select('strava_activity_id, started_at, distance_m, elevation_m, moving_time_s')
    .eq('user_id', userId).in('sport_type', SPORTS[kind]).gte('started_at', since);
  const at = Date.parse(act.start_date) || Date.now();
  const rows = ((acts ?? []) as Array<{ strava_activity_id: number; started_at: string; distance_m: number; elevation_m: number | null }>)
    .filter((a) => Date.parse(a.started_at) <= at);
  const month = rows.filter((a) => Date.parse(a.started_at) >= startOfMonth(at));
  const dates = rows.map((a) => a.started_at);
  const { data: row } = await db.from('strava_activities').select('road_quote, road_author, road_line, title_line, title_locked')
    .eq('user_id', userId).eq('strava_activity_id', act.id).maybeSingle();

  let block: string;
  const patch: Record<string, unknown> = {};
  // The year's round total, or for a ride Everest climbed again; only with his whole history in.
  const year = rows.filter((a) => Date.parse(a.started_at) >= startOfYear(at)), yr = new Date(at + 330 * 60000).getUTCFullYear();
  const sum = (k: 'distance_m' | 'elevation_m') => year.reduce((s, a) => s + Number(a[k] || 0), 0);
  const milestone = !full || !isOn(prefs, 'milestone') || kind === 'swim' ? null
    : milestoneStat(sum('distance_m') - Number(act.distance || 0), sum('distance_m'), yr, kind === 'ride' ? 'riding' : 'walking')
      ?? (kind === 'ride' ? everestStat(sum('elevation_m') - Math.round(Number(act.total_elevation_gain || 0)), sum('elevation_m'), yr) : null);
  const { explore, art } = kind === 'swim' ? { explore: null, art: null } : await extrasFor(db, userId, act, prefs, full);
  const goalLine = isOn(prefs, 'goal_line') ? goalStat(rows, goal, kind, at) : null;
  let quote: { t: string; a: string } | null = null;
  const name = String(act.name ?? '');
  const wx = isOn(prefs, 'weather') ? await weatherAt(act, prefs.aqi === true) : null;
  const smart = prefs.smart_names === true ? smartTitle({
    kind, hike: act.sport_type === 'Hike', distanceM: Number(act.distance || 0), startedAt: act.start_date,
    elevationM: act.total_elevation_gain, streakDays: daysUnbroken(dates, at), wx,
  }, act.id) : null;
  // One short quote when there is no moment to tell, the same for every sport.
  const quoteFor = async (moment: string | null) => moment || !isOn(prefs, 'quotes') ? null
    : row?.road_quote && row?.road_author ? { t: row.road_quote, a: row.road_author } : pickQuote(quotesFor(QUOTE_BANK, prefs.quote_kind), act.id, await usedQuotes(userId));
  if (kind === 'ride') {
    const ride = matchRun(act.start_date, await groupRuns(userId, true));
    const earlier = month.filter((a) => a.strava_activity_id !== act.id && Date.parse(a.started_at) < Date.parse(act.start_date)).map((a) => Number(a.distance_m || 0));
    const moment = ride ? groupRunLine(ride, (ride as any).host_id === userId) : first ?? rideMoment(Number(act.distance || 0), earlier);
    // A ride's moment becomes its name while the name is still Strava's own.
    const wanted = nameFor(null, moment, name, row?.title_line ?? null, { race: false, moments: isOn(prefs, 'moment_names') }, smart);
    const call = titleDecision(name, wanted, row?.title_line ?? null, Boolean(row?.title_locked));
    if (call === 'write') patch.name = wanted;
    if (call === 'lock') await db.from('strava_activities').update({ title_locked: true }).eq('user_id', userId).eq('strava_activity_id', act.id);
    const titled = wanted !== null && wanted !== smart && (call === 'write' || name === wanted);
    quote = await quoteFor(moment);
    block = rideBlock({ milestone, explore, art, moment: titled ? null : moment, month: rideMonthStat(month), streak: rideStreakStat(dates, at), goal: goalLine, weather: isOn(prefs, 'weather') ? weatherLine(wx) : null, sky: isOn(prefs, 'sunrise') ? skyLine(act) : null }, quote);
  } else {
    // A walk has no moments; a swim can earn a first (1.5K, 1.9K, 3.8K).
    const moment = kind === 'swim' ? first : null;
    const wanted = nameFor(null, moment, name, row?.title_line ?? null, { race: false, moments: isOn(prefs, 'moment_names') }, smart);
    const call = titleDecision(name, wanted, row?.title_line ?? null, Boolean(row?.title_locked));
    if (call === 'write') patch.name = wanted;
    if (call === 'lock') await db.from('strava_activities').update({ title_locked: true }).eq('user_id', userId).eq('strava_activity_id', act.id);
    const titled = wanted !== null && wanted === moment && (call === 'write' || name === wanted);
    const monthM = month.map((a) => Number(a.distance_m || 0));
    const week = kind === 'swim' ? walkWeekStat(dates, monthM, at, 'swim', 'swum') : walkWeekStat(dates, monthM, at);
    quote = await quoteFor(moment);
    block = walkBlock({ milestone, explore, art, week, streak: walkStreakStat(dates, at), goal: goalLine, moment: titled ? null : moment, weather: isOn(prefs, 'weather') && kind === 'walk' ? weatherLine(wx) : null, sky: isOn(prefs, 'sunrise') ? skyLine(act) : null }, kind === 'swim' ? 'swim' : 'walk', quote);
  }

  const before = String(act.description ?? '');
  const unrecorded = !row?.road_line && hasOurBlock(before);
  if (!unrecorded && isOn(prefs, kind)) {
    const next = withRoadBlock(before, block, row?.road_line ?? null);
    if (next !== before) patch.description = next;
  }
  if (!Object.keys(patch).length) return `${kind}: ${unrecorded ? 'the block was already there and unrecorded' : 'the block was already right'}`;
  const put = await fetch(new URL(`/api/v3/activities/${act.id}`, API_BASE()), {
    method: 'PUT',
    headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!put.ok) return `strava said ${put.status} on the ${kind} write`;
  const remember: Record<string, unknown> = {};
  const used = quote && block.includes(quote.t) ? quote : null;
  if (patch.description) Object.assign(remember, { road_line: block, road_quote: used?.t ?? null, road_author: used?.a ?? null });
  if (patch.name) remember.title_line = patch.name;
  await db.from('strava_activities').update(remember).eq('user_id', userId).eq('strava_activity_id', act.id);
  return `${kind}: wrote ${[patch.description && 'the block', patch.name && `the name ${patch.name}`].filter(Boolean).join(' and ')}`;
}

// The signed-in runner, from their own JWT. Never from a parameter.
async function runner(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  // Ask the auth server who this token belongs to. A plain fetch rather than
  // the supabase client: the client's getUser() reads its own session, which a
  // server-side client never has, so it reports every caller as signed out.
  const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const res = await fetch(`${base}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}`, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  return user?.id ? { id: user.id as string } : null;
}

// The scheduled job calls with the service key rather than a runner's token.
// Any of the project's own service keys counts: the legacy one, and each of the
// newer secret keys, since the job may hold either.
function isService(req: Request): boolean {
  const keys = [Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''];
  try {
    for (const v of Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'))) if (typeof v === 'string') keys.push(v);
  } catch { /* the legacy key alone */ }
  const auth = req.headers.get('authorization') ?? '';
  return keys.some((key) => key.length > 20 && auth === `Bearer ${key}`);
}


// One row per webhook event: what arrived, whether we hold a connection for the
// athlete, whether a race was found, and what the handler decided. Written
// before the work starts so an event that dies mid-way still shows up.
async function recordEvent(body: any): Promise<void> {
  const db = admin();
  const ownerId = body?.owner_id ? Number(body.owner_id) : null;
  const activityId = body?.object_id ? Number(body.object_id) : null;
  let connected: boolean | null = null;
  let raced: boolean | null = null;
  let decision = 'no action for this event type';
  const { data: row, error } = await db.from('strava_webhook_log').insert({ body, owner_id: ownerId, activity_id: activityId, decision: 'started' }).select('id').single();
  if (error) console.error('webhook log insert failed', error.message);
  try {
    if (ownerId) {
      const { data: conn } = await db.from('strava_connections').select('user_id, revoked').eq('athlete_id', ownerId).maybeSingle();
      connected = Boolean(conn && !conn.revoked);
      if (conn?.user_id) raced = Boolean(await nextRace(conn.user_id));
    }
    if (body?.object_type === 'activity' && body?.aspect_type === 'create' && activityId && ownerId) {
      decision = await stampActivity(ownerId, activityId);
    } else if (body?.object_type === 'activity' && body?.aspect_type === 'delete' && activityId && ownerId) {
      await forgetActivity(ownerId, activityId);
      decision = 'deleted our record of that activity';
    } else if (body?.object_type === 'activity' && body?.aspect_type === 'update' && activityId && ownerId) {
      decision = await refreshActivity(ownerId, activityId);
    } else if (body?.object_type === 'athlete' && String(body?.updates?.authorized) === 'false' && ownerId) {
      // The event alone is not proof. Strava is asked, and only its own refusal
      // of the runner's token clears his rows.
      if (await grantWithdrawn(ownerId)) {
        await forget(ownerId);
        decision = 'grant withdrawn: forgot the athlete';
      } else decision = 'Strava still honours the grant: nothing forgotten';
    }
  } catch (err) {
    decision = `threw: ${String(err).slice(0, 120)}`;
  }
  console.log('strava webhook', JSON.stringify({ body, owner_id: ownerId, activity_id: activityId, connected, raced, decision }));
  if (row) await db.from('strava_webhook_log').update({ connected, raced, decision }).eq('id', row.id);
}

// Whether Strava itself has stopped honouring this athlete's grant. Anything
// short of a plain refusal (no answer, a fault on their side) is a no.
async function grantWithdrawn(athleteId: number): Promise<boolean> {
  try {
    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('user_id').eq('athlete_id', athleteId).maybeSingle();
    if (!conn) return false;
    try {
      const access = await accessFor(conn.user_id);
      if (!access) return true;
      const res = await fetch(new URL('/api/v3/athlete', API_BASE()), { headers: { authorization: `Bearer ${access}` } });
      return res.status === 401;
    } catch (err) {
      return /refresh failed: 40[01]/.test(String(err));
    }
  } catch { return false; }
}

// Strava told us the athlete withdrew the grant: the same clean-up as Disconnect.
async function forget(athleteId: number): Promise<void> {
  try {
    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('user_id').eq('athlete_id', athleteId).maybeSingle();
    if (!conn) return;
    await db.from('strava_activities').delete().eq('user_id', conn.user_id);
    await db.from('strava_tokens').delete().eq('user_id', conn.user_id);
    await db.from('strava_connections').delete().eq('user_id', conn.user_id);
  } catch { /* a webhook must never throw back at Strava */ }
}

async function forgetActivity(athleteId: number, activityId: number): Promise<void> {
  try {
    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('user_id').eq('athlete_id', athleteId).maybeSingle();
    if (!conn) return;
    // A "delete" can also come when the activity is only hidden from apps; forget it once it is really gone.
    const access = await accessFor(conn.user_id);
    if (access) {
      const got = await fetch(new URL(`/api/v3/activities/${activityId}`, API_BASE()), { headers: { authorization: `Bearer ${access}` } });
      if (got.status !== 404) return;
    }
    await db.from('strava_activities').delete().eq('user_id', conn.user_id).eq('strava_activity_id', activityId);
  } catch { /* a webhook must never throw back at Strava */ }
}

// Strava says an activity changed. Read it again, store what it says now, and
// re-write our block in its description. An update can also mean the runner has
// hidden the activity from apps, which reads as a 404: that is handled the same
// way as a delete, because nothing of theirs should stay here once it is hidden.
async function refreshActivity(athleteId: number, activityId: number): Promise<string> {
  try {
    const db = admin();
    const { data: conn } = await db.from('strava_connections')
      .select('user_id, revoked, description_opt_in').eq('athlete_id', athleteId).maybeSingle();
    if (!conn || conn.revoked) return 'no connection for that athlete';
    const access = await accessFor(conn.user_id);
    if (!access) return 'no tokens';
    const got = await fetch(new URL(`/api/v3/activities/${activityId}`, API_BASE()), {
      headers: { authorization: `Bearer ${access}` },
    });
    if (got.status === 404 || got.status === 403) {
      await forgetActivity(athleteId, activityId);
      return 'not visible to apps any more: forgot it';
    }
    if (!got.ok) return `strava said ${got.status} on the activity read`;
    const act: any = await got.json();
    if (!act?.id) return 'no activity';
    if (act?.athlete?.id && Number(act.athlete.id) !== Number(athleteId)) return 'activity belongs to another athlete';
    // The row is refreshed whether or not the description block is on.
    must(await db.from('strava_activities').upsert(toRow(conn.user_id, act), { onConflict: 'user_id,strava_activity_id' }));
    if (!conn.description_opt_in) return 'row refreshed; description block is off';
    return 'row refreshed; ' + (await stampActivity(athleteId, activityId, act));
  } catch (err) {
    return `threw: ${String(err).slice(0, 120)}`;
  }
}


// The tags a runner may set on one of their own activities, by name. Only these
// two exist for him: nothing is inferred from the run itself.
const RUNNER_TAGS = ['ForACause', 'Competition'] as const;
// Strava's own "Race" type, per sport. It takes no free tags, so this is how a
// race shows there; "For a cause" has no Strava field and stays on RunCal.
const RACE_TYPE = { run: 1, ride: 11 } as const;
const PLAIN_TYPE = { run: 0, ride: 10 } as const;

// His own token, refreshed if it has run out. Never another runner's.
// The one place a token is read and refreshed. Two events for one runner can
// arrive together; the second refresh then fails because the first spent the
// refresh token, and the token the first one stored is the answer.
async function accessFor(userId: string): Promise<string | null> {
  const db = admin();
  const read = async () => (await db.from('strava_tokens').select('access_token, refresh_token, expires_at').eq('user_id', userId).maybeSingle()).data;
  const live = (t: { expires_at: string }) => Date.parse(t.expires_at) - 60_000 >= Date.now();
  const tok = await read();
  if (!tok) return null;
  if (live(tok)) return tok.access_token;
  let fresh;
  try { fresh = await refreshTokens(tok.refresh_token); } catch (err) {
    const again = await read();
    if (again && again.refresh_token !== tok.refresh_token && live(again)) return again.access_token;
    throw err;
  }
  const save = () => db.from('strava_tokens').upsert({
    user_id: userId, access_token: fresh.access_token, refresh_token: fresh.refresh_token,
    expires_at: new Date(fresh.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
  });
  // Strava may have retired the old refresh token already: losing this one would cut the runner off.
  if ((await save()).error) must(await save());
  return fresh.access_token;
}

const SYNC_BATCH = 40;

// shortcut: one page of 200 a sync is about a year of a keen runner; fine at the daily job's pace, raise if Strava limits allow.
const HISTORY_PAGE = 200;

// One read from intervals.icu with his own key (Basic auth, user "API_KEY").
function intervals(athlete: string, key: string, path: string): Promise<Response> {
  return fetch(`https://intervals.icu/api/v1/athlete/${athlete}${path}`, { headers: { authorization: `Basic ${btoa(`API_KEY:${key}`)}` } })
    .catch(() => new Response(null, { status: 599 }));
}

async function syncOne(userId: string): Promise<{ pulled: number; skipped?: string }> {
  const db = admin();
  const { data: conn } = await db.from('strava_connections').select('athlete_id, revoked, last_synced_at, history_before, history_complete, prefs, scope').eq('user_id', userId).maybeSingle();
  if (!conn || conn.revoked) return { pulled: 0, skipped: 'not connected' };
  if (conn.last_synced_at && Date.now() - Date.parse(conn.last_synced_at) < MIN_SYNC_GAP_MS) {
    return { pulled: 0, skipped: 'synced recently' };
  }
  const access = await accessFor(userId);
  if (!access) return { pulled: 0, skipped: 'no tokens' };

  const acts = await pullActivities(access);
  const rows = acts.map((a) => toRow(userId, a));
  if (rows.length) must(await db.from('strava_activities').upsert(rows, { onConflict: 'user_id,strava_activity_id' }));
  const done: Record<string, unknown> = { last_synced_at: new Date().toISOString() };
  // One older page a sync, walking back to his first activity, so a "first
  // half marathon" is only ever said with his whole history here. Old rows
  // keep no route or splits: they are only counted.
  let older = 0;
  if (!conn.history_complete) {
    const from = conn.history_before ? Date.parse(conn.history_before) : Date.now();
    const page = await pullActivities(access, HISTORY_PAGE, from);
    const old = page.map((a) => ({ ...toRow(userId, a), splits: null, summary_polyline: null }));
    // Thrown, so the place in his history moves on only once the page is kept.
    if (old.length) must(await db.from('strava_activities').upsert(old, { onConflict: 'user_id,strava_activity_id', ignoreDuplicates: true }));
    older = old.length;
    const oldest = page.reduce((m, a) => Math.min(m, Date.parse(a.start_date) || m), from);
    if (page.length < HISTORY_PAGE) done.history_complete = true;
    else done.history_before = new Date(oldest).toISOString();
  }
  // His shoes and bikes, only once he has turned gear on and allowed Strava to show it.
  if (conn.prefs?.gear === true && canReadGear(conn.scope)) {
    const me = await fetch(new URL('/api/v3/athlete', API_BASE()), { headers: { authorization: `Bearer ${access}` } });
    if (me.ok) done.gear = gearOf(await me.json());
  }
  await db.from('strava_connections').update(done).eq('user_id', userId);
  return { pulled: rows.length + older };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const url = new URL(req.url);
  const action = url.searchParams.get('action') ?? url.pathname.split('/').pop();

  // Strava first: the athlete id is the account. No email is asked for and none
  // is sent; the address is derived and the session is issued server side.
  // A plain navigation from the sign-in form, so go straight to Strava rather
  // than handing the browser a JSON body to parse.
  if (action === 'signup') {
    // A value the browser made and kept: only that browser can finish this sign-up.
    const browser = (url.searchParams.get('nonce') ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 64);
    if (browser.length < 16) return json(req, { error: 'start sign-in again' }, 400);
    const state = await signState('signup', browser);
    const redirect = `${SITE()}/runs/?strava=signup`;
    // A browser that has seen gear turned on asks for it up front: a second
    // trip to Strava after sign-in would open its website, never the app.
    const scope = url.searchParams.get('gear') === '1' ? GEAR_SCOPE : SCOPE;
    const web = authorizeUrl(redirect, state, scope, false);
    const mobile = onPhone(req, url) && !inApp(req);
    return json(req, { url: mobile ? authorizeUrl(redirect, state, scope, true) : web, web, mobile });
  }

  if (action === 'signup_callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state') ?? '';
    // The runner's browser is on this address, so every way out is a page of
    // the site that can say what happened, never a bare JSON body.
    const back = (why: string) => Response.redirect(`${SITE()}/runs/?strava=failed&why=${encodeURIComponent(why)}`, 302);
    if (!code) return back('missing code');
    const checked = await checkState(state);
    if (checked?.purpose !== 'signup') return back('this sign-in link has expired, start again');

    let t;
    try { t = await exchangeCode(code); } catch { return back('that code has expired'); }
    if (!canReadActivities(t)) return back('activity:read was not granted');

    const db = admin();
    const athleteId = t.athlete_id ?? 0;
    if (!athleteId) return back('no athlete on the token');
    const email = `athlete-${athleteId}@strava.runcal.link`;

    // Match the athlete first, so a runner who connected Strava from an email
    // account keeps that account instead of gaining a second one.
    let userId: string | null = null;
    const { data: existing } = await db.from('strava_connections').select('user_id').eq('athlete_id', athleteId).maybeSingle();
    if (existing?.user_id) userId = existing.user_id;

    if (!userId) {
      const fresh = () => db.auth.admin.createUser({
        email, email_confirm: true,
        user_metadata: { strava_athlete_id: athleteId }, app_metadata: { strava_athlete_id: athleteId },
      });
      const { data: made } = await fresh();
      if (made?.user?.id) userId = made.user.id;
      else {
        // The address exists already: a runner who disconnected and came back.
        const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email });
        const found = link?.user ?? null;
        if (found && Number(found.app_metadata?.strava_athlete_id) !== athleteId) {
          // Not marked as one we made: it may be somebody who registered this
          // address by hand to wait for him. Whoever holds it is signed out and
          // its password replaced before it is handed his runs.
          const { error: outErr } = await db.rpc('strava_reset_sessions', { p_user: found.id });
          if (outErr) return back('could not check the account');
          const { error: markErr } = await db.auth.admin.updateUserById(found.id, {
            password: `${crypto.randomUUID()}${crypto.randomUUID()}`,
            app_metadata: { strava_athlete_id: athleteId },
          });
          if (markErr) return back('could not check the account');
        }
        userId = found?.id ?? null;
      }
    }
    if (!userId) return back('could not create the account');

    const name = (t.athlete_name ?? '').trim();
    const city = (t.athlete_city ?? '').trim();
    // The profile is what makes the account usable, so this must not be a
    // best-effort insert: if it fails, say so and repair it below.
    const { error: profileErr } = await db.from('profiles').upsert({
      user_id: userId,
      display_name: name.length >= 2 ? name.slice(0, 40) : 'Runner',
      city: city.length >= 2 ? city.slice(0, 40) : 'India',
    }, { onConflict: 'user_id', ignoreDuplicates: true });
    if (profileErr) console.error('signup profile insert failed', profileErr.message);
    await ensureProfile(userId, t.access_token);

    await db.from('strava_connections').upsert({ user_id: userId, athlete_id: athleteId, scope: t.scope, revoked: false });
    await db.from('strava_tokens').upsert({
      user_id: userId, access_token: t.access_token, refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });

    try { await syncOne(userId); } catch { /* the six-hourly pull catches up */ }

    // Sign the runner in as whoever owns this athlete, which is not always the
    // derived address: an athlete already linked to an email account must come
    // back as that account, not as a second one created by the link.
    const { data: who } = await db.auth.admin.getUserById(userId);
    const loginEmail = who?.user?.email ?? email;
    const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email: loginEmail });
    const token = link?.properties?.hashed_token;
    if (!token) return back('could not start the session');
    // In the fragment, so the one-time token never reaches a server log.
    return Response.redirect(`${SITE()}/runs/#strava=signed&t=${token}&n=${checked.browser}`, 302);
  }

  if (action === 'connect') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const state = crypto.randomUUID();
    await admin().from('strava_oauth_states').insert({ state, user_id: me.id });
    // Asked for only when he turns gear on; everyone else keeps the smaller grant.
    const scope = url.searchParams.get('gear') === '1' ? GEAR_SCOPE : SCOPE;
    const web = authorizeUrl(REDIRECT(), state, scope, false);
    const mobile = onPhone(req, url) && !inApp(req);
    return json(req, { url: mobile ? authorizeUrl(REDIRECT(), state, scope, true) : web, web, mobile });
  }

  // intervals.icu, if he links it: his fitness and fatigue, read with his own
  // key. The key is checked before it is kept, and never sent back to a browser.
  if (action === 'intervals_link') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const body: any = await req.json().catch(() => null);
    const athlete = String(body?.athlete_id ?? '').trim();
    const key = String(body?.api_key ?? '').trim();
    if (!/^i?\d{1,12}$/.test(athlete) || !/^[A-Za-z0-9]{8,64}$/.test(key)) return json(req, { error: 'check the athlete ID and the API key' }, 400);
    const res = await intervals(athlete, key, '');
    if (!res.ok) return json(req, { error: res.status === 401 || res.status === 403 ? 'intervals.icu did not accept that key' : 'could not reach intervals.icu' }, 400);
    const { error } = await admin().from('intervals_links').upsert({ user_id: me.id, athlete_id: athlete, api_key: key, linked_at: new Date().toISOString() });
    if (error) return json(req, { error: 'could not save the link' }, 500);
    return json(req, { linked: true });
  }

  // His shoes and bikes now, after he has turned gear on and allowed it.
  if (action === 'gear') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    if (gearOver(me.id)) return json(req, { error: 'gear was just checked, try again in a few minutes' }, 429);
    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('revoked, scope, prefs').eq('user_id', me.id).maybeSingle();
    if (!conn || conn.revoked) return json(req, { error: 'Strava is not connected' }, 400);
    if (!canReadGear(conn.scope)) return json(req, { error: 'allow gear on Strava first', needs: 'gear' }, 403);
    const access = await accessFor(me.id);
    if (!access) return json(req, { error: 'no tokens' }, 400);
    const res = await fetch(new URL('/api/v3/athlete', API_BASE()), { headers: { authorization: `Bearer ${access}` } });
    if (!res.ok) return json(req, { error: `strava said ${res.status}` }, 502);
    const gear = gearOf(await res.json());
    await db.from('strava_connections').update({ gear }).eq('user_id', me.id);
    return json(req, { gear });
  }

  if (action === 'intervals') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const { data: link } = await admin().from('intervals_links').select('athlete_id, api_key').eq('user_id', me.id).maybeSingle();
    if (!link) return json(req, { error: 'intervals.icu is not linked' }, 404);
    const day = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 10);
    const res = await intervals(link.athlete_id, link.api_key, `/wellness?oldest=${day(Date.now() - 42 * 86400000)}&newest=${day(Date.now())}`);
    if (!res.ok) return json(req, { error: 'intervals.icu said no; link it again' }, 502);
    const rows: any[] = await res.json().catch(() => []);
    // Fitness and fatigue are intervals.icu's own CTL and ATL; form is the gap between them.
    const days = rows.filter((r) => r?.id && Number.isFinite(r?.ctl) && Number.isFinite(r?.atl))
      .map((r) => ({ date: String(r.id), fitness: Math.round(r.ctl), fatigue: Math.round(r.atl) }));
    return json(req, { days });
  }

  if (action === 'callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return json(req, { error: 'missing code or state' }, 400);
    const db = admin();
    const { data: row } = await db.from('strava_oauth_states').select('user_id, created_at').eq('state', state).maybeSingle();
    if (!row) return json(req, { error: 'unknown state' }, 400);
    // The runner who finishes must be the one who started: a link passed to
    // somebody else would otherwise tie their Strava to this account.
    const caller = await runner(req);
    if (!caller) return json(req, { error: 'sign in first' }, 401);
    if (caller.id !== row.user_id) return json(req, { error: 'this link was started from another account' }, 403);
    await db.from('strava_oauth_states').delete().eq('state', state);
    if (Date.now() - Date.parse(row.created_at) > 30 * 60000) return json(req, { error: 'that state has expired' }, 400);

    let t;
    try { t = await exchangeCode(code); } catch { return json(req, { error: 'that code has expired' }, 400); }
    if (!canReadActivities(t)) return json(req, { error: 'activity:read was not granted' }, 400);
    const me = await db.from('profiles').select('user_id').eq('user_id', row.user_id).maybeSingle();
    if (!me.data) return json(req, { error: 'no profile' }, 400);
    // Say so when nothing was saved: an athlete already linked to another
    // account must not be told it is connected here.
    // A different Strava account: the old one's activities are not this one's numbers.
    const before = await db.from('strava_connections').select('athlete_id').eq('user_id', row.user_id).maybeSingle();
    const linked = await db.from('strava_connections').upsert({ user_id: row.user_id, athlete_id: t.athlete_id ?? 0, scope: t.scope, revoked: false });
    if (!linked.error && before.data && Number(before.data.athlete_id) !== Number(t.athlete_id ?? 0)) {
      await db.from('strava_activities').delete().eq('user_id', row.user_id);
      await db.from('strava_connections').update({ history_before: null, history_complete: false }).eq('user_id', row.user_id);
    }
    if (linked.error) return json(req, { error: 'this Strava account is already linked to another RunCal account' }, 409);
    const kept = await db.from('strava_tokens').upsert({
      user_id: row.user_id, access_token: t.access_token, refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });
    if (kept.error) return json(req, { error: 'could not save the connection' }, 500);
    return json(req, { connected: true });
  }

  // Disconnect clears this runner's own rows and nothing else, and tells Strava
  // to drop the grant so the app list on their side matches.
  if (action === 'disconnect') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const db = admin();
    // A token that has run out is refreshed first: Strava would refuse the stale
    // one, and the grant would stay on its side while ours was gone.
    let dropped = false;
    try {
      const access = await accessFor(me.id);
      if (access) {
        const res = await fetch(new URL('/oauth/deauthorize', API_BASE()), { method: 'POST', headers: { authorization: `Bearer ${access}` } });
        dropped = res.ok || res.status === 401;
      }
    } catch { /* local rows still go */ }
    const { data: conn } = await db.from('strava_connections').select('athlete_id').eq('user_id', me.id).maybeSingle();
    // The connection goes last, so a delete that fails can be asked for again.
    for (const t of ['strava_activities', 'strava_tokens', 'strava_connections']) {
      const { error } = await db.from(t).delete().eq('user_id', me.id);
      if (error) return json(req, { error: 'Could not delete your Strava data. Try again.' }, 500);
    }
    // The event log holds his athlete id and activity ids: that goes too.
    if (conn?.athlete_id) await db.from('strava_webhook_log').delete().eq('owner_id', conn.athlete_id);
    return json(req, { disconnected: true, strava: dropped });
  }

  if (action === 'sync' && isService(req)) {
    // The scheduled catch-up. Webhooks already bring every new activity in, so
    // this only fills gaps: the runners waited on longest first, a batch small
    // enough to leave Strava's 100-calls-in-15-minutes for the webhooks, and a
    // stop at the first rate-limit answer rather than spending the rest.
    const { data: all } = await admin().from('strava_connections').select('user_id').eq('revoked', false)
      .order('last_synced_at', { ascending: true, nullsFirst: true }).limit(SYNC_BATCH);
    let pulled = 0, failed = 0, stopped = false;
    for (const c of all ?? []) {
      let stuck = false;
      try { const r = await syncOne(c.user_id); pulled += r.pulled; stuck = r.skipped === 'no tokens'; } catch (e) {
        failed += 1;
        if (/rate limit/.test(String(e))) { stopped = true; break; }
        stuck = true;
      }
      // To the back of the line, or forty that always fail would keep everyone else waiting.
      if (stuck) await admin().from('strava_connections').update({ last_synced_at: new Date().toISOString() }).eq('user_id', c.user_id);
    }
    return json(req, { runners: (all ?? []).length, pulled, failed, stopped });
  }

  if (action === 'sync') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    try {
      return json(req, await syncOne(me.id));
    } catch (e) {
      return json(req, { error: String((e as Error).message ?? e) }, 429);
    }
  }

  // The Strava push subscription. Strava validates the address with a GET and
  // then posts every activity event here; the ack has to be inside two seconds,
  // so the write happens after it.
  // Strava appends its own query string to the callback address, so the
  // callback is a path (/strava/webhook) rather than ?action=webhook: a second
  // question mark would swallow the hub parameters.
  // Strava does not sign its events, so the address carries a secret:
  // /strava/webhook/<verify token>. Only Strava, which was given it, knows it.
  const hookPath = url.pathname.match(/\/webhook(?:\/([^/]+))?\/?$/);
  if (action === 'webhook' || hookPath) {
    const key = hookPath?.[1] ?? null;
    if (req.method === 'GET') {
      const challenge = url.searchParams.get('hub.challenge') ?? '';
      const mode = url.searchParams.get('hub.mode');
      if (mode !== 'subscribe' || !challenge || !key || url.searchParams.get('hub.verify_token') !== key) return json(req, { error: 'bad verification' }, 400);
      return json(req, { 'hub.challenge': challenge });
    }
    let body: any = {};
    try { body = await req.json(); } catch { /* ack anyway */ }
    // Only our own subscription may speak here: at its secret address once it
    // has one (subscribe&renew=1), by its id until then.
    const { data: hook } = await admin().from('strava_webhook').select('subscription_id, verify_token, callback_url').maybeSingle();
    const keyed = Boolean(hook && hook.callback_url.endsWith(`/webhook/${hook.verify_token}`));
    if (keyed ? key !== hook!.verify_token : hook?.subscription_id && Number(body?.subscription_id) !== Number(hook.subscription_id)) return json(req, { received: true });
    // Every event is logged and handled in one place, so a write that does not
    // happen can be explained afterwards instead of guessed at.
    const work = recordEvent(body);
    // @ts-ignore EdgeRuntime is provided by the Supabase runtime
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(work);
    else work.catch(() => {});
    return json(req, { received: true });
  }


  // B: the two tags he sets himself, one activity at a time. Only the tags he
  // names change; nothing else on the activity is touched.
  if (action === 'tag') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    if (tagOver(me.id)) return json(req, { error: 'too many changes at once, try again in a minute' }, 429);
    const body: any = await req.json().catch(() => null);
    const activityId = Number(body?.activity_id ?? 0);
    const asked = body?.tags ?? {};
    const tags: Record<string, boolean> = {};
    for (const name of RUNNER_TAGS) if (typeof asked[name] === 'boolean') tags[name] = asked[name];
    if (!activityId || !Object.keys(tags).length) return json(req, { error: 'nothing to set' }, 400);

    const db = admin();
    const { data: conn } = await db.from('strava_connections').select('user_id, revoked, description_opt_in').eq('user_id', me.id).maybeSingle();
    if (!conn || conn.revoked) return json(req, { error: 'Strava is not connected' }, 400);
    if (!conn.description_opt_in) return json(req, { error: 'the Strava switches are off' }, 403);
    // Only his own activities, checked in his own rows.
    const { data: row } = await db.from('strava_activities').select('strava_activity_id, tags_set, sport_type')
      .eq('user_id', me.id).eq('strava_activity_id', activityId).maybeSingle();
    if (!row) return json(req, { error: 'that activity is not yours' }, 403);

    // Competition goes to Strava as its Race type, and counts only once Strava's
    // answer shows it took. For a cause is RunCal's own mark.
    const kind = kindOf({ sport_type: row.sport_type }) as 'run' | 'ride' | 'walk' | null;
    if (typeof tags.Competition === 'boolean' && (kind === 'run' || kind === 'ride')) {
      const want = tags.Competition ? RACE_TYPE[kind] : PLAIN_TYPE[kind];
      const access = await accessFor(me.id);
      if (!access) return json(req, { error: 'no Strava token' }, 400);
      const put = await fetch(new URL(`/api/v3/activities/${activityId}`, API_BASE()), {
        method: 'PUT',
        headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
        body: JSON.stringify({ workout_type: want }),
      });
      if (!put.ok) return json(req, { error: `Strava said ${put.status}` }, 502);
      const saved: any = await put.json().catch(() => ({}));
      if (saved?.workout_type !== want) return json(req, { error: 'Strava did not take the race mark' }, 502);
    } else if (typeof tags.Competition === 'boolean') {
      return json(req, { error: 'only a run or a ride can be a race' }, 400);
    }

    const on = new Set((row.tags_set ?? []) as string[]);
    for (const [name, value] of Object.entries(tags)) { if (value) on.add(name); else on.delete(name); }
    await db.from('strava_activities').update({ tags_set: [...on] })
      .eq('user_id', me.id).eq('strava_activity_id', activityId);
    return json(req, { ok: true, tags: Object.fromEntries([...on].map((n) => [n, true])) });
  }

  // One-time: create the push subscription this app is allowed exactly one of,
  // and keep its id and verify token so it can be renewed or deleted.
  if (action === 'subscribe') {
    const db = admin();
    if (!isService(req)) {
      const me = await runner(req);
      if (!me) return json(req, { error: 'sign in first' }, 401);
      const { data: boss } = await db.from('admins').select('user_id').eq('user_id', me.id).maybeSingle();
      if (!boss) return json(req, { error: 'admins only' }, 403);
    }
    const { data: existing } = await db.from('strava_webhook').select('*').maybeSingle();
    const creds = { client_id: Deno.env.get('STRAVA_CLIENT_ID') ?? '', client_secret: SECRET() };
    if (url.searchParams.get('renew') === '1') {
      // Replace whatever subscription the app has (Strava allows one) with one
      // whose address carries its secret. Asked of Strava, not of our row, so a
      // subscription made by hand is found too.
      const list = await fetch(`${new URL('/api/v3/push_subscriptions', API_BASE())}?${new URLSearchParams(creds)}`);
      if (!list.ok) return json(req, { error: `strava said ${list.status}` }, 400);
      const subs = await list.json().catch(() => []);
      for (const sub of Array.isArray(subs) ? subs : []) {
        const del = await fetch(`${new URL(`/api/v3/push_subscriptions/${Number(sub?.id)}`, API_BASE())}?${new URLSearchParams(creds)}`, { method: 'DELETE' });
        if (!del.ok && del.status !== 404) return json(req, { error: `strava said ${del.status}` }, 400);
      }
      await db.from('strava_webhook').delete().not('id', 'is', null);
    } else if (existing) return json(req, { subscription: existing });
    const verify = crypto.randomUUID();
    const callback = `${Deno.env.get('SUPABASE_URL')}/functions/v1/strava/webhook/${verify}`;
    const res = await fetch(new URL('/api/v3/push_subscriptions', API_BASE()), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: Deno.env.get('STRAVA_CLIENT_ID'), client_secret: SECRET(), callback_url: callback, verify_token: verify }),
    });
    const text = await res.text();
    if (!res.ok) return json(req, { error: `strava said ${res.status}`, detail: text.slice(0, 300) }, 400);
    let j: any = {};
    try { j = JSON.parse(text); } catch { /* keep the raw text below */ }
    await db.from('strava_webhook').insert({ subscription_id: j.id ?? null, verify_token: verify, callback_url: callback });
    return json(req, { subscription: { id: j.id ?? null, verify_token: verify, callback_url: callback } });
  }

  return json(req, { error: 'unknown action' }, 404);
});
