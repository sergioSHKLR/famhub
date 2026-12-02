// Famhub Remote service worker: network-first so the phone always gets the newest app.
// Scope: /famhub/remote/. Never precaches tablet art, audio or video.
const CACHE_NAME = 'famhub-remote-v28';
const CACHE_PREFIX = 'famhub-remote-';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  '../app.js',
  '../style.css'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(SHELL.map((url) =>
        fetch(new Request(url, { cache: 'reload' }))
          .then((res) => (res && res.ok ? cache.put(url, res) : null))
          .catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isCacheable(url, request) {
  const path = url.pathname;
  if (path.includes('/assets/')) return false; // art, audio, video, captions stay on the tablet
  if (request.mode === 'navigate' || request.destination === 'document') return true;
  return /\.(?:js|css|json|png|svg|ico|webmanifest)$/i.test(path);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase, fonts, etc. go straight to the network
  if (/\.(?:mp3|mp4|webm|m4a|wav|ogg|vtt|jpe?g|webp)$/i.test(url.pathname)) return;

  e.respondWith((async () => {
    try {
      const res = await fetch(new Request(req, { cache: 'no-cache' }));
      if (res && res.ok && isCacheable(url, req)) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html') || await caches.match('./');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
