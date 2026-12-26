import assert from 'node:assert/strict';
import { strain, hoursAhead, usualHour, longestRun, reach } from '../lib/adapt.js';

const cool = { feels: 18, aqi: 60, rain: 0, light: true };
assert.ok(strain(cool) < strain({ ...cool, feels: 30 }));
assert.ok(strain(cool) < strain({ ...cool, aqi: 180 }));
assert.ok(strain(cool) < strain({ ...cool, light: false }));
assert.equal(strain({ ...cool, aqi: null }), 12); // no air reading: nothing assumed against the hour

const time = Array.from({ length: 48 }, (_, i) => `2026-12-${i < 24 ? 17 : 18}T${String(i % 24).padStart(2, '0')}:00`);
const w = { hourly: { time, apparent_temperature: time.map(() => 20), precipitation_probability: time.map(() => 0), is_day: time.map(() => 1) } };
const h = hoursAhead(w, null, '2026-12-17T21');
assert.deepEqual([h[0].t, h.at(-1).t, h.length], ['2026-12-17T21:00', '2026-12-18T20:00', 17]);
assert.deepEqual([h[0].aqi, hoursAhead(null, null, '')], [null, []]);

const now = Date.parse('2026-12-17T12:00:00+05:30');
const run = (day, clock, km, sport_type = 'Run') => ({ sport_type, started_at: `2026-12-${day}T${clock}:00+05:30`, distance_m: km * 1000 });
const acts = [run('10', '06:10', 8), run('12', '06:40', 5), run('13', '18:00', 12.9), run('15', '06:05', 6), run('16', '07:00', 90, 'Ride')];
assert.deepEqual([usualHour(acts, now), longestRun(acts, now)], [6, 12]);
assert.deepEqual([usualHour(acts.slice(0, 2), now), longestRun([], now), longestRun(undefined, now)], [null, null, null]);

const race = (date, ...buckets) => ({ date, buckets });
assert.deepEqual(reach(race('2027-01-17', 'marathon', 'half-marathon', '10k'), 20, now), { bucket: 'half-marathon', need: 20, weeks: 4, ready: true });
assert.equal(reach(race('2027-01-03', 'half-marathon'), 12, now), null); // two weeks is not enough
assert.equal(reach(race('2027-03-14', 'half-marathon'), 12, now).ready, false);
assert.equal(reach({ ...race('2027-03-14', 'half-marathon'), discipline: 'triathlon' }, 30, now), null);
console.log('adapt: all passed');
