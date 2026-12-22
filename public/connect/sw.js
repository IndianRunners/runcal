// Keeps /connect/ working with no signal, as after a race. It looks after that one page and its own files, nothing else.
const PAGE = '/connect/', KEEP = 'runcal-connect';

// The page with every file it names: all of it or none, so a kept page never misses a piece.
async function refresh() {
  const res = await fetch(PAGE, { cache: 'no-cache' });
  if (!res.ok) return;
  const html = await res.clone().text(), files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s]+?\.(?:js|css|woff2)/g) || [])], c = await caches.open(KEEP);
  await Promise.all(files.map(async (f) => (await c.match(f)) || c.add(f)));
  await c.put(PAGE, res);
  // Files of the page before last go; a tab still open has its own loaded already.
  for (const k of await c.keys()) { const p = new URL(k.url).pathname; if (p !== PAGE && !files.includes(p)) await c.delete(k); }
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(refresh()); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // The kept page first: a crowded network is slow long before it is gone. A newer one is fetched behind it.
  if (e.request.mode === 'navigate' && url.pathname === PAGE) {
    e.waitUntil(refresh().catch(() => {}));
    e.respondWith(caches.match(PAGE).then((hit) => hit || fetch(e.request)));
  } else if (url.pathname.startsWith('/_next/static/')) e.respondWith(caches.match(url.pathname).then((hit) => hit || fetch(e.request)));
});
