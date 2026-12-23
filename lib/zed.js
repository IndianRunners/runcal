// What Zed answers when asked. Sums over the runner's own runs and races, and plain arithmetic: nothing here is a guess.
import { daysBetween, inDays, istDay, medDate, parts, startOfIST, todayIST } from './dates.js';
import { exactKm, showTime } from './finishcard.js';
import { NEEDS } from './pets.js';

const k1 = (m) => String(Number((m / 1000).toFixed(1))), sum = (l) => l.reduce((n, r) => n + Number(r.distance_m || 0), 0), WEEK = 7 * 864e5;
const runsOf = (n) => `${n} run${n === 1 ? '' : 's'}`;
const ASKS = { food: 'food', water: 'water', pet: 'a cuddle', play: 'a game' };
// races: [{ name, date }] by date. runs: the last five weeks, [{ started_at, distance_m }]. pets: those on show, as they are today. state: when each last had what.
export function answers({ user, races = [], runs = [], mood = null, pets = [], state = {} }, now = Date.now()) {
  const today = todayIST(now), out = [], next = races.find((r) => r.date >= today);
  if (next) out.push(`${next.name} is ${inDays(daysBetween(today, next.date))}, ${medDate(next.date)}.`);
  if (mood !== 'low' && runs.length) {
    const at = (r) => Date.parse(r.started_at), monday = startOfIST('week', now), these = runs.filter((r) => at(r) >= monday && at(r) <= now), before = runs.filter((r) => at(r) >= monday - WEEK && at(r) <= now - WEEK);
    out.push(`This week: ${k1(sum(these))} km in ${runsOf(these.length)}. By this time last week: ${k1(sum(before))} km.`);
    const four = runs.filter((r) => at(r) > now - 4 * WEEK);
    if (four.length > 1) { const top = four.reduce((a, r) => (Number(r.distance_m) > Number(a.distance_m) ? r : a)); out.push(`Last 4 weeks: ${k1(sum(four))} km in ${runsOf(four.length)}. The longest was ${k1(top.distance_m)} km, on ${medDate(istDay(top.started_at))}.`); }
    if (four.length >= 6) {
      const days = {};
      for (const r of four) { const d = parts(istDay(r.started_at)).dowLong; days[d] = (days[d] || 0) + 1; }
      const [[day, n], second] = Object.entries(days).sort((a, b) => b[1] - a[1]);
      if (n >= 3 && n > (second?.[1] || 0)) out.push(`Pattern found: ${day} is your day. ${n} of your last ${four.length} runs.`);
      const early = four.filter((r) => new Date(at(r) + 330 * 6e4).getUTCHours() < 9).length;
      if (early >= four.length * 0.7) out.push(`Pattern found: ${early} of your last ${four.length} runs began before 9 am.`);
    }
  }
  const others = pets.filter((p) => p.name !== 'Zed' && state[p.name] && !state[p.name].nap);
  const due = others.flatMap((p) => NEEDS.map((n) => ({ name: p.name, n, mins: Math.ceil((state[p.name][n] + p.every[n] * 6e4 - now) / 6e4) }))).sort((a, b) => a.mins - b.mins)[0];
  if (due) out.push(due.mins > 0 ? `${due.name} will ask for ${ASKS[due.n]} in ${due.mins} min.` : `${due.name} is waiting for ${ASKS[due.n]}.`);
  const day = Number(today.slice(8)), who = others[day % (others.length || 1)];
  if (who) out.push(`${who.name} is ${who.temper} today, and keeps ${who.habit}.`);
  const pace = 270 + (day * 7 % 13) * 15, [km, race] = day % 2 ? [42.2, 'marathon'] : [21.1, 'half marathon'];
  out.push(`${showTime(pace)} /km all the way is a ${showTime(Math.round(pace * exactKm(km)))} ${race}.`);
  const left = daysBetween(today, `${today.slice(0, 4)}-12-31`);
  out.push(left ? `${left} day${left === 1 ? '' : 's'} left in ${today.slice(0, 4)}.` : `Last day of ${today.slice(0, 4)}.`);
  if (!user) out.push('Sign in and I can read your own weeks too.');
  return out;
}
