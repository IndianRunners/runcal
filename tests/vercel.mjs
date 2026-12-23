// vercel.json is exactly what its script writes: a hand edit would be lost the next time it runs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = join(mkdtempSync(join(tmpdir(), 'runcal-')), 'vercel.json');
execFileSync('node', ['--no-warnings', new URL('../scripts/vercel-config.mjs', import.meta.url).pathname, out]);
assert.equal(readFileSync(out, 'utf8'), readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
console.log('vercel: all passed');
