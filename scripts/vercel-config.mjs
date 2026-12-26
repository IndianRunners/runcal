// Writes vercel.json from lib/bots.js so the edge block list and robots.txt agree.
// Run after editing the bot lists: node scripts/vercel-config.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { BLOCKED, PRIVATE } from '../lib/bots.js';

const ua = `(?i).*(${BLOCKED.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s')).join('|')}).*`;
const SUPABASE = 'https://otsgsyrloyewwnbnnnzm.supabase.co';
// The publishable key: it is already in every page of the site.
const ANON = 'sb_publishable__vGt15hSXmIKOs54idVsIg_QIDmp8XD';
// The parts of a content policy the static export can live with: its pages need
// inline scripts, so script-src stays open; plugins, a moved <base> and forms
// posting off-site are shut. Framing is the one thing the widget changes.
const CSP = "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors";
// Short links: runcal.link/pune, /maharashtra, /half-marathon.
const { races } = JSON.parse(readFileSync(new URL('../data/races.json', import.meta.url)));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'); // as slugify in lib/catalog.js
const inState = Map.groupBy(races, (r) => slug(r.state));
const short = [
  ['city', [...new Set(races.map((r) => slug(r.city)))]],
  ['state', [...inState].filter(([, list]) => new Set(list.map((r) => r.city)).size > 1).map(([s]) => s)],
  ['distance', ['ultra', 'marathon', 'half-marathon', '10k', '5k']],
].map(([to, slugs]) => ({ source: `/:slug(${slugs.sort().join('|')}){/}?`, destination: `/${to}/:slug/`, permanent: false }));
const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  trailingSlash: true,
  // Redirects run before static files, so a blocked crawler never reaches a page.
  redirects: [
    { source: '/:path((?!blocked\\.txt).*)', has: [{ type: 'header', key: 'user-agent', value: ua }], destination: '/blocked.txt', permanent: false },
    // A browser keeps a sign-in per address, so www must not be a second copy of the site.
    { source: '/:path(.*)', has: [{ type: 'host', value: 'www.runcal.link' }], destination: 'https://runcal.link/:path', permanent: true },
    // When a page request is cut off (leaving for Strava, no signal), Next.js opens the page's data file instead.
    // Its own requests carry the rsc header; a person opening the file does not.
    { source: '/:path(.*/|)index.txt', missing: [{ type: 'header', key: 'rsc' }], destination: '/:path', permanent: false },
    ...short,
    { source: '/medal{/}?', destination: '/finish/#medal', permanent: false },
    ...Object.entries({ now: 'now', match: 'reach', lingo: 'words' }).map(([s, id]) => ({ source: `/${s}{/}?`, destination: `/tools/#${id}`, permanent: false })),
    { source: '/deadlines/', destination: '/', permanent: true },
    { source: '/results/', destination: '/', permanent: true },
    // Short and mis-cased links to the wrap, with and without the slash.
    ...['/wrap', '/Wrap', '/Stravawrap2026', '/StravaWrap2026'].flatMap((s) => [s, `${s}/`]).map((source) => ({ source, destination: '/stravawrap2026/', permanent: false })),
  ],
  // Runner pages: runcal.link/@handle is served by the one static /runner/ shell.
  // The first two keep sign-in and calendar feeds on our own domain.
  rewrites: [
    { source: '/strava/', destination: `${SUPABASE}/functions/v1/strava` },
    // The account page and the sign-in sheet both call /coros/ on this site.
    { source: '/coros/', destination: `${SUPABASE}/functions/v1/coros` },
    { source: '/coros', destination: `${SUPABASE}/functions/v1/coros` },
    // MySamay and Time Keeper results, read for the finish card.
    { source: '/result/', destination: `${SUPABASE}/functions/v1/result` },
    { source: '/garmin/', destination: `${SUPABASE}/functions/v1/garmin` },
    { source: '/garmin', destination: `${SUPABASE}/functions/v1/garmin` },
    { source: '/feed/:token/', destination: `${SUPABASE}/rest/v1/rpc/run_feed?token=:token&apikey=${ANON}` },
    { source: '/@:handle', destination: '/runner/' },
    { source: '/@:handle/', destination: '/runner/' },
  ],
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self), interest-cohort=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Content-Security-Policy', value: `${CSP} 'self'` },
      ],
    },
    // The widget is meant to be framed by other sites.
    { source: '/widget/(.*)', headers: [{ key: 'X-Frame-Options', value: 'ALLOWALL' }, { key: 'Content-Security-Policy', value: `${CSP} *` }] },
    ...PRIVATE.map((p) => ({ source: `${p}(.*)`, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
    { source: '/(.*).ics', headers: [{ key: 'Content-Type', value: 'text/calendar; charset=utf-8' }, { key: 'Cache-Control', value: 'public, max-age=3600' }] },
    // Preview images have no file extension, and are reached with a trailing slash.
    { source: '/(.*)opengraph-image-(.*)', headers: [{ key: 'Content-Type', value: 'image/png' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] },
    { source: '/llms(.*).txt', headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }] },
    { source: '/widget.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }, { key: 'Access-Control-Allow-Origin', value: '*' }] },
  ],
};
writeFileSync(process.argv[2] || new URL('../vercel.json', import.meta.url), JSON.stringify(config, null, 2) + '\n');
console.log('vercel.json written,', BLOCKED.length, 'blocked agents');
