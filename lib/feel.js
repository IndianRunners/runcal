// What the pets may say to a runner, only from what is known: a race they said they are going to,
// their own runs, and how they said they feel today. No forecast, no advice, no blame.
import { daysBetween, istDay, todayIST } from './dates.js';
import { dayStreak } from './plan.js';

// Told by the runner, kept for the day. calm: the pets stop romping. who: comes to sit close.
export const MOODS = {
  good: { label: 'Good', who: 'Mirch', line: 'Then we celebrate!' },
  tired: { label: 'Tired', calm: true, who: 'Elaichi', line: 'Rest counts too. Lie down with me.' },
  low: { label: 'Low', calm: true, who: 'Laddoo', line: 'I’m staying right here with you.' },
};

const k1 = (km) => String(Number(km.toFixed(1)));
// races: [{ name, date }] they are going to, by date. runs: their last five weeks, [{ started_at, distance_m }].
// Best first, each { who, text, calm }. A low day hears nothing about training.
export function thoughts({ races = [], runs = [], mood = null }, now = Date.now()) {
  const today = todayIST(now), out = [], add = (who, text, calm = false) => out.push({ who, text, calm });
  const away = races.map((r) => ({ ...r, days: daysBetween(today, r.date) }));
  const next = away.find((r) => r.days >= 0), was = away.find((r) => r.days === -1);
  if (next?.days === 0) add('Laddoo', `It’s race day! Enjoy ${next.name}. We’re all cheering.`);
  if (next?.days === 1) add('Elaichi', `${next.name} is tomorrow. Sleep well tonight.`, true);
  if (was) add('Laddoo', `${was.name} was yesterday. How are the legs?`, true);
  if (mood === 'low') return out;
  if (next?.days > 1 && next.days <= 7) add('Laddoo', `${next.days} days to ${next.name}. We believe in you.`);
  const byDay = {};
  for (const r of runs) { const d = istDay(r.started_at); byDay[d] = (byDay[d] || 0) + Number(r.distance_m || 0) / 1000; }
  const days = Object.keys(byDay).sort(), last = days[days.length - 1], ago = last ? daysBetween(last, today) : null;
  // The biggest day of five weeks, today or yesterday, with enough other days to mean something.
  if (ago !== null && ago <= 1 && days.length >= 4 && days.every((d) => d === last || byDay[d] < byDay[last])) add('Elaichi', `${k1(byDay[last])} km ${ago ? 'yesterday' : 'today'}, your most in weeks. Nap with me?`, true);
  else if (ago === 0 && byDay[last] >= 1) add('Laddoo', `${k1(byDay[last])} km today. Good legs!`);
  const streak = dayStreak(runs.map((r) => Date.parse(r.started_at)), now);
  if (streak >= 3) add('Mirch', `${streak} days in a row. Not bad, human.`);
  if (ago >= 7) add('Adrak', 'The road is still there. No hurry.');
  if (next?.days > 7 && next.days <= 60) add('Adrak', `${next.days} days to ${next.name}. One run at a time. Then a snack.`);
  return out;
}

// Not always: once in four hours, and nothing twice in a day. said: { at, day, texts }.
export const quiet = (said, now = Date.now()) => said?.at <= now && now - said.at < 4 * 36e5;
export const fresh = (list, said, now = Date.now()) => list.find((t) => said?.day !== todayIST(now) || !said.texts?.includes(t.text)) || null;
