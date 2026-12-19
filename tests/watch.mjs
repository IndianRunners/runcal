import assert from 'node:assert/strict';
import { plainText, futureDates, entriesOpen, stsEvents, sameRace } from '../lib/watch.js';

const today = '2026-12-19';
const page = plainText(`<script>var d="1 January 2027"</script><h1>Jammu Half Marathon</h1>
  <p>Race day: <b>21st March, 2027</b>. Entries close Mar 1, 2027.</p><p>Held on 26 Oct 2025 and 31 February 2027.</p>`);
assert.deepEqual(futureDates(page, today), ['2027-03-01', '2027-03-21'], 'future dates only, none from scripts, no 31 Feb');
assert.deepEqual(futureDates('Marathon 21 2027, Sept 5th 2027, 5 of December 2027', today), ['2027-09-05', '2027-12-05']);
assert.deepEqual(futureDates('2 June 2029', today), [], 'too far ahead to be the next edition');

assert.equal(entriesOpen('Registrations are now open!'), true);
assert.equal(entriesOpen('registration is live'), true);
assert.equal(entriesOpen('Registrations open on 1 Feb'), false, 'a future opening is not open');
assert.equal(entriesOpen('Registration opens soon'), false);
assert.equal(entriesOpen('Registrations closed'), false);

const q = (name) => encodeURIComponent(Buffer.from(JSON.stringify({ e_name: name, e_id: 1 })).toString('base64'));
const home = `<a href="/results?q=${q('Bajaj Pune Marathon 2026')}">x</a><a href="/results?q=${q('Bajaj Pune Marathon 2026')}">y</a><a href="/results?q=bad">z</a>`;
assert.deepEqual(stsEvents(home).map((e) => e.name), ['Bajaj Pune Marathon 2026'], 'one per event, bad links skipped');

assert.equal(sameRace('Bajaj Pune Marathon 2026', 'Bajaj Pune Marathon'), true);
assert.equal(sameRace("Vasai Virar Mayor's Marathon 2026", 'Tata Mumbai Marathon'), false);
assert.equal(sameRace('Run 2026', 'Pune Run'), false, 'a short name matches only exactly');
console.log('watch: all passed');
