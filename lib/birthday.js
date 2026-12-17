// A runner's birthday goal, from their own birthday and their own activities.
// India dates throughout. Nothing is shown outside the birthday window.
import { todayIST, istDay } from './dates.js';
import { RUN_TYPES } from './plan.js';

export const BDAY_GOALS = [
  ['age', 'Run my age', 'your age in km on your birthday'],
  ['date', 'Run the date', 'the day of the month in km on your birthday'],
  ['streak', 'Birthday-month streak', 'move every day of your birthday month'],
  ['month', 'My age, all month', 'your age in km across your birthday month'],
];

const runKm = (acts, test) => acts.filter((a) => RUN_TYPES.includes(a.sport_type) && test(istDay(a.started_at)))
  .reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;

// Where they stand: null outside the 14 days before the birthday and the birthday month.
export function birthdayGoal(birthday, goal, acts, now = Date.now()) {
  if (!birthday || !goal) return null;
  const today = todayIST(now), y = Number(today.slice(0, 4));
  const [, bm, bd] = birthday.split('-').map(Number);
  // A 29 February birthday falls on the 28th in other years.
  const leap = (yr) => (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
  const day = (yr) => `${yr}-${String(bm).padStart(2, '0')}-${String(bm === 2 && bd === 29 && !leap(yr) ? 28 : bd).padStart(2, '0')}`;
  // This year's birthday, or next year's once this year's month is over.
  let bday = day(y);
  if (today.slice(0, 7) > bday.slice(0, 7)) bday = day(y + 1);
  const month = bday.slice(0, 7);
  const toGo = Math.round((Date.parse(`${bday}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
  const inMonth = today.slice(0, 7) === month;
  if (!inMonth && !(toGo > 0 && toGo <= 14)) return null;
  const age = Number(bday.slice(0, 4)) - Number(birthday.slice(0, 4));
  const isDay = toGo === 0;
  if (goal === 'age' || goal === 'date') {
    const target = goal === 'age' ? age : bd;
    const done = toGo < 0 ? runKm(acts, (d) => d === bday) : isDay ? runKm(acts, (d) => d === today) : 0;
    return { goal, toGo, isDay, age, target, done, unit: 'km', what: goal === 'age' ? `${target} km for ${age}` : `${target} km for the ${ord(bd)}` };
  }
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  if (goal === 'month') {
    const done = inMonth ? runKm(acts, (d) => d.startsWith(month)) : 0;
    return { goal, toGo, isDay, age, target: age, done, unit: 'km', what: `${age} km in ${MONTHS[bm - 1]}` };
  }
  // streak: every day of the month, up to today.
  const active = new Set(acts.map((a) => istDay(a.started_at)).filter((d) => d.startsWith(month) && d <= today));
  const sofar = inMonth ? Number(today.slice(8, 10)) : 0;
  return { goal, toGo, isDay, age, target: days, done: active.size, unit: 'days', alive: active.size >= sofar - (active.has(today) ? 0 : 1), what: `every day of ${MONTHS[bm - 1]}` };
}

// Days to the next birthday (0 on the day) and the age they turn, for the account card.
export function nextBirthday(birthday, now = Date.now()) {
  if (!birthday) return null;
  const today = todayIST(now), y = Number(today.slice(0, 4)), md = birthday.slice(5) === '02-29' ? '02-28' : birthday.slice(5);
  const yr = `${y}-${md}` >= today ? y : y + 1;
  return { days: Math.round((Date.parse(`${yr}-${md}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5), turns: yr - Number(birthday.slice(0, 4)) };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
