import { debrief, legs, looksFor } from '../lib/finishcard.js';
import assert from 'node:assert/strict';
import { distIn, distOf, forward, runResult, myRaceResult, readResult, resultLink } from '../lib/result.js';
import { lookUp, timeKeeper } from '../supabase/functions/result/sites.js';
import { receiptLines } from '../lib/receipt.js';

assert.deepEqual(['HALF MARATHON', '21 KM : 36 to 55 Male', 'Full Marathon', '42K', '10K', '5 km', 'Vedanta Delhi Half Marathon', ''].map(distOf), ['21.1K', '21.1K', '42.2K', '42.2K', '10K', '5K', '', '']);
// Links: only the two sites that allow it are ever fetched, and only at their own address.
assert.deepEqual(resultLink('https://www.myraceindia.com/individuals/A%20Run%202026/2026/Some%20One%20-%20123'), { from: 'myrace', event: 'A Run 2026', bib: '123' });
assert.equal(resultLink('http://alpharacingsolution.com/event/res/2caf-1/?bibno=7').url, 'https://alpharacingsolution.com/event/res/2caf-1/?bibno=7');
assert.equal(resultLink('https://alpharacingsolution.com.evil.test/event/res/2caf-1/?bibno=7').from, 'other');
assert.equal(resultLink('https://www.strava.com/activities/99/overview').id, '99');
assert.equal(resultLink(`https://sportstimingsolutions.in/results?q=${btoa('{"e_name":"A Run 2026"}')}`).event, 'A Run 2026');
for (const no of ['javascript:alert(1)', 'Net time 1:52:08', '']) assert.equal(resultLink(no), null);

// A page with its values above the labels (made up, in MyRace's layout).
const above = readResult('Results\n2026\nA CITY RUN 2026\n SOME ONE - 123\nOverall Results\nSplit Time\n204 / 2979\nOverall\nSOME ONE\nMALE\nHALF MARATHON\n123\nAG : OPEN\n26 / 341\nAG RANK\n198 / 2680\nGENDER RANK\n02:05:09\nGUN TIME\n02:04:58\nNET TIME\n05:55\nPACE(MIN/KM)\n2.5KM\t00:11:06\t04:26\t13.4\n9.5KM\t00:54:17\t05:42\n21.097KM\t02:04:58\t05:55\n©2026 X');
assert.deepEqual(above, { event: 'A CITY RUN', dist: '21.1K', net: 7498, gun: 7509, splits: [{ km: 2.5, time: 666 }, { km: 9.5, time: 3257 }], bib: '123', date: '', ranks: { overall: 204, gender: 198, category: 26 } });
// And one with them below (in Alpha's).
const below = readResult('Punekar HM 2026\n01 Feb 26 - Pune\n#2101\nSOME ONE\n21 KM : 36 to 55 Male\nRace Timing\n3:35:39\nSplits\n6 KM\n0:57:24\n11 KM\n1:35:40\nFinish\n3:35:11\nFinish by Gun Time\n3:35:39\nRanks\n162\nCategory\n352\nOverall\n312\nGender');
assert.deepEqual(below, { event: 'Punekar HM', dist: '21.1K', net: 12911, gun: 12939, splits: [{ km: 6, time: 3444 }, { km: 11, time: 5740 }], bib: '2101', date: '2026-02-01', ranks: { overall: 352, gender: 312, category: 162 } });
// On one line; and a page that says nothing gives nothing.
assert.equal(readResult('Bib No: 42\n10K\nChip Time: 52:08\nOverall Rank: 17').net, 3128);
assert.equal(readResult('Bib No: 42\n10K\nChip Time: 52:08\nOverall Rank: 17').ranks.overall, 17);
assert.deepEqual([readResult('hello').net, readResult('hello').event, readResult('hello').splits], [null, '', []]);
// Nothing personal comes along with a MyRace record.
const mine = myRaceResult({ Name: 'Some One', Bib: '9', Event_Name: 'A Run 2026', Contest_Name: 'Half Marathon', Net_Time: '02:04:58', Gun_Time: '02:05:09', OverallRank: '204 / 2979', mobile_number: '98765', Email: 'x' }, { eventdate: '2026-01-08', eventlocation: 'Chennai,Tamil Nadu' });
assert.ok(!/98765|"x"|2979/.test(JSON.stringify(mine)) && mine.city === 'Chennai' && mine.net === 7498);
// Unknown lines are left off, and a place is never shown out of a total.
assert.deepEqual(receiptLines({ dist: '10K', km: 10, time: 3000 }), [[['Distance', '10 km']], [['Pace', '5:00 /km']]]);
// Whole-race links ask for a bib; an unknown address is never fetched.
for (const [u, from, event] of [['https://mysamay.in/race/results/4fbe-1', 'mysamay', '4fbe-1'], ['https://www.mysamay.in/e/a-run-26/results', 'mysamay', 'a-run-26'], ['https://timekeeper.co.in/web/result/search_result/2026/A%2010K%20RUN', 'timekeeper', 'A 10K RUN'], ['https://alpharacingsolution.com/result/display/1407', 'alpha', undefined]]) { const l = resultLink(u); assert.deepEqual([l.from, l.event, l.bib], [from, event, false]); }
assert.deepEqual(['MARATHON ELITES', 'OPEN 10K', 'Timed Half Marathon', 'WALK'].map(distIn), ['42.2K', '10K', '21.1K', '']);
assert.deepEqual(forward([{ km: 27, time: 90 }, { km: 29, time: 40 }, { km: 33, time: 95 }, { km: 42, time: 100 }], 100).map((s) => s.km), [27, 33]);
// Sports Timing Solutions' layout: labels first, gun and chip side by side in the splits.
const sts = readResult('Some One\nBIB No\n77\nHalf Marathon\nTimings\nGun Finish Time\n01:53:00\nFinish Time\n01:52:08\nRank\nGender\n12\nOF 340\nOverall\n15\nOF 500\nA Hill Run 2026\nSeptember 6, 2026\nInterval\tGun Time\tChip Time\tChip Pace\n10 Km\t00:53:52\t00:53:00\t05:18\n');
assert.deepEqual(sts, { event: 'A Hill Run', dist: '21.1K', net: 6728, gun: 6780, splits: [{ km: 10, time: 3180 }], bib: '77', date: '2026-09-06', ranks: { overall: 15, gender: 12, category: null } });

// The function: exact bib only, nothing personal, and only its own two sites.
const row = { bibNumber: '55', fullName: 'Some One', raceCategory: 'MARATHON', gunTime: 7994, chipTime: 7990, status: 'Finished', overallRank: 1, genderRank: 1, overAllCount: 29, mobile: '98765', age: 30, splits: [{ distanceKm: '2.7 km', cumulativeSeconds: 505 }] };
const asked = [], json = (o) => new Response(JSON.stringify(o)), q = (o) => new URLSearchParams(o);
const samay = async (url, init) => { asked.push(url); return json({ data: init ? [{ ...row, bibNumber: '155' }, row] : { _id: 'id-1', name: 'A Run 26', city: 'Pune', eventDate: '2026-02-22T12:00:00.000Z' } }); };
const got = await lookUp(q({ site: 'mysamay', event: 'a-run-26', bib: '55' }), samay);
assert.deepEqual([got.net, got.gun, got.date, got.splits, got.ranks.overall], [7990, 7994, '2026-02-22', [{ km: 2.7, time: 505 }], 1]);
assert.ok(!/98765|"age"|29/.test(JSON.stringify(got)) && asked.every((u) => u.startsWith('https://mysamay.in/events-srv/')));
assert.equal(await lookUp(q({ site: 'mysamay', event: 'a-run-26', bib: '5' }), samay), null);
for (const bad of [{ site: 'mysamay', event: '../x', bib: '5' }, { site: 'https://evil.test', event: 'a-run', bib: '5' }, { site: 'mysamay', event: 'a-run', bib: '5&x=1' }, {}]) assert.equal(await lookUp(q(bad), () => assert.fail('fetched')), null);
const tk = timeKeeper('<h5>December 06, 2026</h5><h2>A 10K RUN</h2><p>Race : 10KM </p><p>GS</p><p>SOME ONE</p><a>Share &amp; Download Certificate</a><p>BIB</p><p>12</p><p>4</p><sup>th</sup><p>of</p><p>171</p><p>Overall</p><p>3</p><sup>rd</sup><p>of</p><p>150</p><p>Gender</p><p>2</p><sup>nd</sup><p>of</p><p>9</p><p>Category</p><p>Rank</p><p>00:35:13</p><p>Finished Time</p><p>2.2KM</p><p>0:06:32</p><p>Full Course</p><p>4KM</p><p>0:09:00</p>', '12');
assert.deepEqual(tk, { event: 'A 10K RUN', city: '', date: '2026-12-06', by: 'Time Keeper', name: 'SOME ONE', bib: '12', category: '10KM', net: 2113, gun: null, splits: [{ km: 2.2, time: 392 }], ranks: { overall: 4, gender: 3, category: 2 } });
assert.equal(timeKeeper('<p class="message">Sorry, no results were found.</p>', '12'), null);
// A synced run: kilometre marks from its own splits, and never called a race unless it is known to be one.
const act = (n, o) => ({ source: 'strava', name: 'Easy for the A Marathon', started_at: '2026-01-17T23:10:00Z', distance_m: n * 1000 + 300, moving_time_s: n * 300 + 90, splits: [...Array(n).fill({ distance: 1000, moving_time: 300 }), { distance: 300, moving_time: 90 }], ...o });
const ran = runResult(act(21)), short = runResult(act(3, { source: 'garmin', splits: null }), 'A Marathon');
assert.deepEqual([ran.plain, ran.date, ran.dist, ran.net, ran.synced, ran.splits.map((s) => [s.km, s.time])], [true, '2026-01-18', '21.3K', 6390, 'Strava', [[5, 1500], [10, 3000], [15, 4500], [20, 6000]]]);
assert.deepEqual([short.event, short.plain, short.splits, short.synced], ['A Marathon', false, [], 'Garmin']);
assert.deepEqual(runResult(act(3)).splits.map((s) => s.km), [1, 2, 3]);
assert.deepEqual([ran.at, runResult(act(3, { elevation_m: '41.6' })).elev, ran.elev], ['4:40 am', 42, null]);
const last = readResult('A Hill Run 2026\nSplits\n15 KM\n1:21:26\n20 KM\n1:48:00\nFinish\n1:53:11');
assert.deepEqual([last.net, last.splits.at(-1)], [6791, { km: 20, time: 6480 }]);
// Pace between splits, and no look offered that the result has nothing for.
assert.deepEqual(legs([{ km: 5, time: 1500 }, { km: 10, time: 2900 }]), [{ km: 5, pace: 300 }, { km: 10, pace: 280 }]);
const keys = (c) => looksFor(c).map(([k]) => k);
assert.ok(!keys({ km: null, pts: [], splits: [] }).some((k) => ['bars', 'route', 'tally'].includes(k)));
assert.ok(['bars', 'route', 'tally'].every((k) => keys({ km: 10, pts: [[1, 1], [2, 2]], splits: [{}, {}] }).includes(k)));
// A debrief: the curve ends at the goal's margin, halves and parts add up, and what the marks cannot tell is left out.
const kmsOf = (...t) => t.map((_, i) => ({ km: i + 1, time: t.slice(0, i + 1).reduce((a, b) => a + b, 0) }));
const ten = { km: 10, time: 2950, kms: kmsOf(300, 300, 300, 300, 300, 290, 290, 290, 290) }, d = debrief({ ...ten, goal: 3000 });
assert.deepEqual([d.curve.at(-1), d.curve[5].up, d.avg, d.halves], [{ km: 10, up: 50 }, 0, 295, -50]);
assert.deepEqual(d.parts, [{ from: 0, to: 3, pace: 300 }, { from: 3, to: 7, pace: 295 }, { from: 7, to: 10, pace: 290 }]);
assert.deepEqual([d.steady, debrief(ten).curve.at(-1).up, debrief({ ...ten, time: 3400 }).steady], [{ near: 10, of: 10, best: 290 }, 0, { near: 0, of: 10, best: 290 }]);
const mats = debrief({ km: 21.1, time: 6300, splits: [5, 10, 15, 20].map((n) => ({ km: n, time: n * 300 })) });
assert.deepEqual([mats.halves, mats.steady, mats.parts.map((p) => p.to)], [null, null, [5, 15, 21.0975]]);
for (const no of [{ km: 10, time: 3000, splits: [{ km: 5, time: 1500 }] }, { km: null, time: 3000, kms: ten.kms }, { km: 5, time: null }]) assert.equal(debrief(no), null);
assert.deepEqual([ran.kms.length, ran.hr], [21, null]);
const pulse = [{ distance: 1000, moving_time: 300, average_heartrate: 140 }, { distance: 500, moving_time: 100, average_heartrate: 160 }];
assert.deepEqual([runResult(act(1, { splits: pulse })).hr, runResult(act(1, { splits: [...pulse, { distance: 9, moving_time: 5 }] })).hr], [145, null]);
console.log('pass  result: links, pasted pages, only what they say');
