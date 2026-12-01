const CACHE_NAME = 'family-hub-v18';
const DAILY_VIDEO_CACHE = 'famhub-daily-video-v2';
const DAILY_VIDEO_CACHE_LEGACY = ['famhub-daily-video-v1'];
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
  './assets/captions/2011-10-0010-parable-of-the-good-samaritan.en.vtt',
  './assets/captions/2011-10-0010-parable-of-the-good-samaritan.pt.vtt',
  './assets/captions/2011-10-0011-jesus-teaches-a-samaritan-woman.en.vtt',
  './assets/captions/2011-10-0011-jesus-teaches-a-samaritan-woman.pt.vtt',
  './assets/captions/2011-10-0032-sermon-on-the-mount-the-beatitudes.en.vtt',
  './assets/captions/2011-10-0032-sermon-on-the-mount-the-beatitudes.pt.vtt',
  './assets/captions/2011-10-0034-sermon-on-the-mount-the-lords-prayer.en.vtt',
  './assets/captions/2011-10-0034-sermon-on-the-mount-the-lords-prayer.pt.vtt',
  './assets/captions/2011-10-0038-jesus-forgives-sins-and-heals-a-man-stricken-with-palsy.en.vtt',
  './assets/captions/2011-10-0038-jesus-forgives-sins-and-heals-a-man-stricken-with-palsy.pt.vtt',
  './assets/captions/2011-10-0055-the-prodigal-son.en.vtt',
  './assets/captions/2011-10-0055-the-prodigal-son.pt.vtt',
  './assets/captions/2011-10-0056-forgive-70-times-7.en.vtt',
  './assets/captions/2011-10-0056-forgive-70-times-7.pt.vtt',
  './assets/captions/2011-10-0059-the-good-shepherd-and-other-sheep-i-have.en.vtt',
  './assets/captions/2011-10-0059-the-good-shepherd-and-other-sheep-i-have.pt.vtt',
  './assets/captions/2011-10-0061-seek-ye-the-kingdom-of-god.en.vtt',
  './assets/captions/2011-10-0061-seek-ye-the-kingdom-of-god.pt.vtt',
  './assets/captions/2011-10-0064-suffer-the-little-children-to-come-unto-me.en.vtt',
  './assets/captions/2011-10-0064-suffer-the-little-children-to-come-unto-me.pt.vtt',
  './assets/captions/2011-10-013-the-last-supper.en.vtt',
  './assets/captions/2011-10-013-the-last-supper.pt.vtt',
  './assets/captions/2014-01-0010-the-risen-lord-appears-to-the-apostles.en.vtt',
  './assets/captions/2014-01-0010-the-risen-lord-appears-to-the-apostles.pt.vtt',
  './assets/captions/2014-01-0030-calming-the-tempest.en.vtt',
  './assets/captions/2014-01-0030-calming-the-tempest.pt.vtt',
  './assets/captions/2014-11-0024-wherefore-didst-thou-doubt.en.vtt',
  './assets/captions/2014-11-0024-wherefore-didst-thou-doubt.pt.vtt',
  './assets/captions/2014-11-0026-lazarus-is-raised-from-the-dead.en.vtt',
  './assets/captions/2014-11-0026-lazarus-is-raised-from-the-dead.pt.vtt'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all([
        ...keys.filter((key) => key !== CACHE_NAME && key !== DAILY_VIDEO_CACHE).map((key) => caches.delete(key)),
        ...DAILY_VIDEO_CACHE_LEGACY.map((key) => caches.delete(key))
      ])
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
    caches.match(e.request).then((cached) => {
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
