import assert from 'node:assert/strict';
import { spansIn, wrapText, parseCSV, exportDate, fromExport, wrapOf, cards, crewFile, readCrew, zipOf, fromZip } from '../lib/wrap.js';

// Strava's activities.csv: "Elapsed Time" and "Distance" twice (own units, then metres).
const csv = '\uFEFFActivity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Activity Gear,Elapsed Time,Moving Time,Distance,Elevation Gain\n'
  + '1,"Jan 4, 2026, 1:00:00 AM","Sunday long, easy",Run,4000,21.10,Pegasus,4000,3900,21100.5,120\n'
  + '2,"Jan 5, 2026, 12:30:00 PM",Lunch ride,Ride,3700,30.00,,3700,3600,30000,450\n'
  + '3,"Jan 6, 2026, 1:00:00 AM",Pool,Swim,1900,1500,,1900,1800,1500,0\n'
  + '4,"Mar 1, 2025, 1:00:00 AM",Old run,Run,1800,5,Pegasus,1800,1800,5000,10\n'
  + '5,"Jan 7, 2026, 1:00:00 AM","Yoga ""flow""",Yoga,1800,0,,1800,1800,0,0\n';
assert.deepEqual(parseCSV('a,"b,c","d""e"\n1,2,3'), [['a', 'b,c', 'd"e'], ['1', '2', '3']]);
assert.equal(new Date(exportDate('Jan 5, 2026, 12:30:00 PM')).toISOString(), '2026-01-05T12:30:00.000Z');
assert.equal(new Date(exportDate('Jan 5, 2026, 12:30:00 AM')).toISOString(), '2026-01-05T00:30:00.000Z');
assert.equal(new Date(exportDate('5 Jan 2026, 13:30:00')).toISOString(), '2026-01-05T13:30:00.000Z');
assert.equal(exportDate('yesterday'), null);
const acts = fromExport(csv);
assert.equal(acts.length, 5);
assert.equal(acts[0].name, 'Sunday long, easy');
assert.equal(acts[0].distance_m, 21100.5);
assert.equal(acts[0].moving_time_s, 3900);
assert.equal(acts[0].gear, 'Pegasus');
assert.equal(acts[4].name, 'Yoga "flow"');
assert.throws(() => fromExport('a,b\n1,2'), /activities\.csv/);

const Y = wrapOf(acts, 2026);
assert.equal(Y.n, 4);
assert.equal(Math.round(Y.km * 10) / 10, 52.6);
assert.equal(Y.up, 570);
assert.equal(Y.days, 4);
assert.equal(Y.streak, 4);
assert.equal(Y.best, 0); // January
assert.ok(Y.badges.find((b) => b.name === 'Half marathon').got);
assert.ok(!Y.badges.find((b) => b.name === 'Marathon').got);
assert.equal(Y.prev.n, 1);
assert.equal(wrapOf(acts, 2026, 'ride').n, 1);
assert.equal(wrapOf(acts, 2024), null);
const deck = cards(Y, 'Tara');
assert.equal(deck[0].kicker, 'Tara’s 2026');
assert.ok(deck.some((c) => c.id === 'yoy') && deck.some((c) => c.id === 'gear'));
// Nothing estimated: no card says calories, a persona or a pace-derived time.
assert.ok(!JSON.stringify(deck).match(/calorie|samosa|estimated|athlete type/i));
assert.deepEqual(readCrew(crewFile(Y, 'Tara')), { name: 'Tara', year: 2026, kind: 'all', span: '', km: 52.6, sec: 11100, n: 4, up: 570, days: 4 });
// A month and a week: India-time edges, and a live one set against the same days of the one before.
const run = (at, km, type = 'Run') => ({ sport_type: type, name: 'x', started_at: at, distance_m: km * 1000, moving_time_s: 3600, elevation_m: 0, gear: '' });
const some = [run('2026-11-02T01:00:00Z', 10), run('2026-11-28T01:00:00Z', 30), run('2026-11-30T18:29:00Z', 1), run('2026-11-30T18:31:00Z', 5), run('2026-12-03T01:00:00Z', 7), run('2026-12-03T12:00:00Z', 40, 'Ride')];
const [dec, nov] = spansIn(some, 'month'), noon = Date.parse('2026-12-04T06:30:00Z');
assert.deepEqual([dec.label, nov.label], ['Dec 2026', 'Nov 2026']);
const D = wrapOf(some, 2026, 'all', dec, noon), N = wrapOf(some, 2026, 'all', nov, noon);
assert.deepEqual([D.n, D.km, D.live, D.prev.km], [3, 52, true, 10]);
assert.deepEqual([N.n, N.km, N.live, N.prev], [3, 41, false, null]);
const bars = (id) => cards(D, '').find((c) => c.id === id).bars;
assert.deepEqual(bars('mileage').slice(0, 4), [5, 0, 7, 0]); // runs only: the ride is not run mileage
assert.deepEqual(bars('tracker').slice(0, 5), [5, 5, 12, 12, 0]);
assert.equal(wrapOf(some, 2026, 'all', dec, Date.parse('2027-01-05T00:00:00Z')).prev.km, 41); // finished: all of November
const wk = spansIn(some, 'week');
assert.deepEqual(wk.map((w) => w.label), ['30 Nov–6 Dec 2026', '23–29 Nov 2026', '2–8 Nov 2026']);
assert.equal(cards(wrapOf(some, 2026, 'all', wk[0], noon), '').find((c) => c.id === 'log').rows.length, 4);
assert.match(wrapText(D, 'Tara'), /Tara’s month in motion: Dec 2026\n52 km/);
assert.equal(readCrew(crewFile(D, 'Tara')).span, 'Dec 2026');
assert.equal(readCrew({ v: 1, name: 'x', km: -1 }), null);
// A ZIP we write is one our own reader (and so any unzip tool's central directory walk) can open.
const zipped = zipOf([{ name: 'a.png', bytes: new Uint8Array([1, 2, 3]) }, { name: 'activities.csv', bytes: new TextEncoder().encode('Activity ID,x\n1,é') }]);
assert.equal(await fromZip(zipped), 'Activity ID,x\n1,é');
console.log('wrap: all passed');
