const CACHE_NAME = 'family-hub-v11';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './data.json',
  './assets/chef-menu.webp',
  './assets/chef-stage.png',
  './assets/chef-loop.mp4',
  './assets/chalk-corner.png',
  './favicon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim()).then(() =>
      self.clients.matchAll({ type: 'window' }).then((clients) =>
        Promise.all(clients.map((client) => client.navigate(client.url)))
      )
    )
  );
});

function dataJsonKey() {
  return new Request(new URL('./data.json', self.registration.scope).href);
}

function isDataJson(request) {
  try {
    const url = new URL(request.url);
    return url.pathname.endsWith('/data.json') || url.pathname.endsWith('data.json');
  } catch (err) {
    return false;
  }
}

function isWeatherRequest(request) {
  try {
    return new URL(request.url).hostname === 'api.open-meteo.com';
  } catch (err) {
    return false;
  }
}

async function networkFirstData(request) {
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = dataJsonKey();
  try {
    const res = await fetch(request, { cache: 'no-store' });
    if (res.ok) {
      await cache.put(cacheKey, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(cacheKey) || await caches.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function networkFirstWeather(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(request, { cache: 'no-store' });
    if (res.ok) {
      await cache.put(request, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

function isSameOrigin(request) {
  try {
    return new URL(request.url).origin === new URL(self.registration.scope).origin;
  } catch (err) {
    return false;
  }
}

function isAudioStreamRequest(request) {
  const dest = request.destination;
  if (dest === 'audio' || dest === 'video') return true;
  try {
    const url = new URL(request.url);
    if (/\.(mp3|aac|m4a|ogg|wav|opus|pls|m3u8?)(\?|$)/i.test(url.pathname)) return true;
    if (!isSameOrigin(request) && /(icecast|audio|stream)/i.test(url.href)) return true;
  } catch (err) {
    // Ignore malformed URLs and let the request pass through.
  }
  const accept = request.headers.get('Accept') || '';
  if (accept.includes('audio/')) return true;
  return false;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Never intercept or cache live radio / media streams.
  if (isAudioStreamRequest(e.request)) return;
  if (!isSameOrigin(e.request) && !isWeatherRequest(e.request)) return;
  if (isDataJson(e.request)) {
    e.respondWith(networkFirstData(e.request));
    return;
  }
  if (isWeatherRequest(e.request)) {
    e.respondWith(networkFirstWeather(e.request));
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});
