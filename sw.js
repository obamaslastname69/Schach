/* Offline-Fähigkeit: App-Dateien zuerst aus dem Netz, am Zwischenspeicher des Browsers vorbei
   (GitHub Pages erlaubt ihm sonst 10 Minuten alte Dateien), damit Updates sofort da sind,
   bei fehlender Verbindung aus dem Cache. Die Engine-Dateien sind groß und ändern sich
   selten – die kommen zuerst aus dem Cache.
   Bei jeder Änderung an App-Dateien VERSION hochzählen. */
const VERSION = 'schach-v12';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'kern.js', 'coach.js', 'eroeffnungen.js', 'config.js', 'vendor/chess.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];
const ENGINE = /\/vendor\/stockfish\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Chess.com, Lichess, Google, Schriften: immer live

  if (ENGINE.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});
