/* Atom Underground: offline support. After one visit with internet, the game also opens without it.
   The game itself: network first, so an update is never hidden behind an old copy; the saved copy only when offline,
   or while the server is answering with an error of its own (500 and up).
   The fonts are inside index.html, so nothing else is fetched. Saves live in localStorage and are never touched here. */
const CACHE = 'au-offline-1';
const CORE = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];
const key = r => {
  const url = new URL(r.url);
  return ['./', './index.html'].some(p => new URL(p, self.location.href).pathname === url.pathname) ? './index.html' : r;
};
const saved = r => caches.open(CACHE).then(async cache => await cache.match(key(r), { ignoreSearch: true }) || (r.mode === 'navigate' ? await cache.match('./index.html') || cache.match('./') : undefined));
const keep = (req, res) => { const copy = res.clone(); return caches.open(CACHE).then(c => c.put(key(req), copy)).catch(() => { }); };
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => { })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('au-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === self.location.origin) {
    e.respondWith(fetch(r).then(async res => {
      // Headers can arrive before a broken connection truncates the bundle.
      if (res.ok && r.mode === 'navigate' && key(r) === './index.html') {
        try { await res.clone().arrayBuffer(); }
        catch { return (await saved(r)) || Response.error(); }
      }
      if (res.ok) await keep(r, res);
      const missing = res.status === 404 && r.mode === 'navigate' && key(r) === './index.html';
      return missing || res.status >= 500 ? saved(r).then(m => m || res) : res;
    },
      () => saved(r).then(m => m || Response.error())));
  }
});
