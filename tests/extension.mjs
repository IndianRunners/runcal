import assert from 'node:assert/strict';
import { badge, daysTo } from '../extension/races.js';

const at = (s) => Date.parse(s);
assert.equal(daysTo('2027-01-17', at('2027-01-15T18:29:00Z')), 2); // 23:59 on the 15th in India
assert.equal(daysTo('2027-01-17', at('2027-01-15T18:31:00Z')), 1); // past midnight there
assert.equal(badge('2027-01-17', at('2027-01-17T03:00:00Z')), 'GO');
assert.equal(badge('2027-01-17', at('2027-01-18T03:00:00Z')), '');
assert.equal(badge(undefined), '');
console.log('pass  extension: days to a race, by India’s clock');
