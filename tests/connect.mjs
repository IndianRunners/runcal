import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { qr } from '../lib/qr.js';
import { vcard, cleanPhone, cleanInsta, cleanStrava, racesNow, tagRecords, readCard, addPerson } from '../lib/contact.js';

assert.deepEqual(['98220 12345', '098220-12345', '919822012345', '+44 20 7946 0958', '12345', 'call me', '+1', ''].map(cleanPhone),
  ['+919822012345', '+919822012345', '+919822012345', '+442079460958', null, null, null, null]);
assert.deepEqual(['@asha.runs', 'https://www.instagram.com/asha.runs/?hl=en', 'asha runs', ''].map(cleanInsta), ['asha.runs', 'asha.runs', null, null]);
assert.deepEqual(['https://www.strava.com/athletes/12345?x=1', '12345', 'https://strava.app.link/AbCd12', 'https://evil.example/athletes/1', ''].map(cleanStrava),
  ['strava.com/athletes/12345', 'strava.com/athletes/12345', 'strava.app.link/AbCd12', null, null]);

const card = vcard({ name: 'Asha Rao', phone: '+919822012345', insta: 'asha.runs', strava: 'strava.com/athletes/12345', met: 'Tata Mumbai Marathon, 17 Jan 2027' });
assert.equal(card, ['BEGIN:VCARD', 'VERSION:3.0', 'N:Rao;Asha;;;', 'FN:Asha Rao', 'TEL;TYPE=CELL:+919822012345', 'URL:https://instagram.com/asha.runs', 'URL:https://strava.com/athletes/12345',
  'NOTE:Met at Tata Mumbai Marathon\\, 17 Jan 2027. Instagram @asha.runs. Strava strava.com/athletes/12345', 'END:VCARD', ''].join('\r\n'));
// Nothing typed can add a line or a field of its own, and what is off is not in it.
const odd = vcard({ name: 'A;B\r\nTEL:1', met: null });
assert.equal(odd.split('\r\n').length, 6);
assert.ok(!/^TEL/m.test(odd) && odd.includes('A\\;B TEL:1'));

// Scanned back: our own card whole, and a stranger's card only as far as it can be trusted.
const asha = { name: 'Asha Rao', phone: '+919822012345', strava: 'strava.com/athletes/12345', insta: 'asha.runs', met: 'Tata Mumbai Marathon, 17 Jan 2027' };
assert.deepEqual(readCard(card), asha);
assert.deepEqual(readCard(vcard({ name: 'B;C', insta: 'b.c', met: 'St. John, Goa, 1 Jan 2027' })), { name: 'B;C', phone: null, strava: null, insta: 'b.c', met: 'St. John, Goa, 1 Jan 2027' });
assert.deepEqual(readCard('BEGIN:VCARD\nFN:X\nitem1.TEL;type=CELL:98220 12345\nURL:javascript:alert(1)\nURL:https://evil.example/instagram.com/x\nEND:VCARD'), { name: 'X', phone: '+919822012345', strava: null, insta: null, met: '' });
for (const t of ['https://runcal.link', 'BEGIN:VCARD\nFN:No Way\nEND:VCARD', 'BEGIN:VCARD\nTEL:9822012345\nEND:VCARD', '']) assert.equal(readCard(t), null);
let met = addPerson(addPerson([], asha, 1), readCard(vcard({ name: 'Ravi', phone: '+919800000000' })), 2);
met = addPerson(met, { ...asha, phone: null, met: 'a run, 1 Feb 2027' }, 3); // the same runner, with the number off this time
assert.deepEqual(met.map((p) => [p.name, p.phone, p.met || '', p.at]), [['Asha Rao', '+919822012345', 'a run, 1 Feb 2027', 3], ['Ravi', '+919800000000', '', 2]]);

// A tag: the contact first, then the link an iPhone opens, or the number when there is no link.
const tag = (c) => tagRecords({ name: 'Asha Rao', ...c }), bytes = tag({ phone: '+919822012345', insta: 'asha.runs', strava: 'strava.com/athletes/12345' });
assert.ok(bytes[0].data.length + bytes[1].data.length + 30 < 492, 'fits an NTAG215');
assert.ok(new TextDecoder().decode(bytes[0].data).startsWith('BEGIN:VCARD') && !new TextDecoder().decode(bytes[0].data).includes('Met at'));
assert.deepEqual([bytes[1].data, tag({ insta: 'a' })[1].data, tag({ phone: '+911' })[1].data], ['https://strava.com/athletes/12345', 'https://instagram.com/a', 'tel:+911']);

const races = [{ name: 'A', city: 'Pune', date: '2027-01-17' }, { name: 'B', city: 'Mumbai', date: '2027-01-17' }, { name: 'C', city: 'Goa', date: '2027-01-24' }];
assert.deepEqual([racesNow(races, '2027-01-24', ''), racesNow(races, '2027-01-25', ''), racesNow(races, '2027-01-17', 'Pune'), racesNow(races, '2027-01-17', ''), racesNow(races, '2027-01-20', 'Goa')], ['C', 'C', 'A', '', '']);

// The code itself. Each of these was read back by two separate QR readers when it was written; a change here must be read again.
const print = (t) => createHash('sha256').update(qr(t).map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 12);
const seen = [['RunCal'], [card], ['आशा राव'.repeat(20)], ['x'.repeat(666)]].map(([t]) => `${qr(t).length} ${print(t)}`);
assert.deepEqual(seen, ['21 11939a46a0b4', '65 cf9384f4a812', '77 fdd322024adc', '97 497df6c35a67']);
assert.throws(() => qr('x'.repeat(667)), /Too long/);
// Offline: every file the page names is found, a folder in brackets and a font in the styles too.
const find = eval(readFileSync(new URL('../public/connect/sw.js', import.meta.url), 'utf8').match(/html\.match\((\/.*?\/g)\)/)[1]);
assert.deepEqual('<script src="/_next/static/chunks/app/(site)/connect/page-1a.js"></script>url(/_next/static/media/a-s.p.woff2) format("woff2")\\"/_next/static/chunks/9.js\\"'.match(find),
  ['/_next/static/chunks/app/(site)/connect/page-1a.js', '/_next/static/media/a-s.p.woff2', '/_next/static/chunks/9.js']);
console.log('pass  connect: the contact, and the code that holds it');
