const CACHE_NAME = 'family-hub-v30';
const DAILY_VIDEO_CACHE = 'famhub-daily-video-v2';
const DAILY_VIDEO_CACHE_LEGACY = ['famhub-daily-video-v1'];
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './qr-encode.js',
  './manifest.json',
  './data.json',
  './daily-word-catalog.json',
  './assets/chef-menu.webp',
  './assets/chef-stage.png',
  './assets/chef-loop.mp4',
  './assets/chalk-corner.png',
  './favicon.svg',
  './assets/audio/country/CREDITS.txt',
  './assets/audio/country/01-hillbilly-swing.mp3',
  './assets/audio/country/02-bama-country.mp3',
  './assets/audio/country/03-guts-and-bourbon.mp3',
  './assets/audio/country/04-tennessee-hayride.mp3',
  './assets/audio/country/05-dirt-road-traveler.mp3',
  './assets/audio/country/06-hoedown.mp3',
  './assets/audio/chef/CREDITS.txt',
  './assets/audio/chef/menu-ready.mp3',
  './assets/audio/chef/breakfast-10min.mp3',
  './assets/audio/chef/lunch-10min.mp3',
  './assets/audio/chef/snack-10min.mp3',
  './assets/audio/chef/dinner-10min.mp3',
  './assets/art/christmas/01-blue-santa-lantern-forest.jpg',
  './assets/art/christmas/02-blue-santa-workshop.jpg',
  './assets/art/christmas/03-blue-santa-sleigh-night.jpg',
  './assets/art/christmas/04-blue-santa-village-lane.jpg',
  './assets/art/christmas/05-blue-santa-hearth.jpg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      // cache:'reload' bypasses the HTTP cache so a new version never precaches stale app.js/index.html.
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all([
        ...keys.filter((key) => key !== CACHE_NAME && key !== DAILY_VIDEO_CACHE && !key.startsWith('famhub-remote-')).map((key) => caches.delete(key)),
        ...DAILY_VIDEO_CACHE_LEGACY.map((key) => caches.delete(key))
      ])
    ).then(() => self.clients.claim()).then(() =>
      self.clients.matchAll({ type: 'window' }).then((clients) =>
        Promise.all(clients.map((client) => client.navigate(client.url).catch(() => null)))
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

function isBundledCountryAudio(request) {
  try {
    const url = new URL(request.url);
    return isSameOrigin(request) && /\/assets\/audio\/country\/[^/]+\.mp3$/i.test(url.pathname);
  } catch (err) {
    return false;
  }
}

function isAudioStreamRequest(request) {
  // Same-origin bundled country tracks are cached so US Country plays offline.
  if (isBundledCountryAudio(request)) return false;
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


function isCaptionRequest(request) {
  try {
    const url = new URL(request.url);
    return isSameOrigin(request) && /\/assets\/captions\/[^/]+\.vtt$/i.test(url.pathname);
  } catch (err) {
    return false;
  }
}

async function cacheFirstCaption(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && res.ok) {
    try { await cache.put(request, res.clone()); } catch (err) { /* ignore quota */ }
  }
  return res;
}

function isRemoteScopeRequest(request) {
  try {
    if (new URL(request.url).pathname.includes('/remote/')) return true;
    if (request.referrer && new URL(request.referrer).pathname.includes('/remote/')) return true;
  } catch (err) { /* ignore */ }
  return false;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // The Remote PWA (/remote/) has its own network-first service worker; never hijack it.
  if (isRemoteScopeRequest(e.request)) return;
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
  if (isCaptionRequest(e.request)) {
    e.respondWith(cacheFirstCaption(e.request));
    return;
  }
  e.respondWith(
    // Look only in this version's cache: a global caches.match could serve a stale file from an older version's cache.
    caches.open(CACHE_NAME).then((cache) => cache.match(e.request)).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        if (res && res.ok && isBundledCountryAudio(e.request)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
