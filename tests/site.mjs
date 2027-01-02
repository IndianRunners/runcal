// The built site: every address in the sitemap is a page that names itself, may be indexed, and has its own title.
// Run after a build: node tests/site.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (path) => readFileSync(new URL(`../out${path}index.html`, import.meta.url), 'utf8');
const urls = [...readFileSync(new URL('../out/sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
assert.ok(urls.length > 50 && new Set(urls).size === urls.length, 'sitemap is short or repeats an address');
const titles = new Map();
for (const url of urls) {
  const html = file(new URL(url).pathname);
  assert.equal(/rel="canonical" href="([^"]+)"/.exec(html)?.[1], url, `canonical of ${url}`);
  assert.ok(!/name="robots" content="[^"]*noindex/.test(html), `${url} is in the sitemap but hidden from search`);
  assert.match(html, /property="og:image"/, `${url} has no share image`);
  assert.equal(html.match(/<h1/g)?.length, 1, `${url} needs one h1`);
  const title = /<title>(.*?)<\/title>/.exec(html)[1];
  assert.ok(!titles.has(title), `${url} and ${titles.get(title)} share a title`);
  titles.set(title, url);
}
// Crawlers find every race from the list and from its city, and a race leads back to its city.
const links = (path) => new Set([...file(path).matchAll(/<a [^>]*href="([^"#?]+)/g)].map((m) => m[1]));
const all = links('/races/');
for (const race of urls.map((u) => new URL(u).pathname).filter((p) => p.startsWith('/race/'))) {
  assert.ok(all.has(race), `${race} is not linked from /races/`);
  const city = [...links(race)].filter((p) => /^\/city\/[^/]+\/$/.test(p));
  assert.ok(city.length && city.every((c) => links(c).has(race)), `${race} and its city page do not link to each other`);
}
console.log(`site: ${urls.length} pages passed`);
