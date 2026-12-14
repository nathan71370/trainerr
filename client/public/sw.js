// Trainerr's service worker.
// Cautious by design: only hashed (immutable) files and the icons
// are cached. Everything else (pages, API) always goes to the network;
// an offline page is the fallback for navigations that fail.
// It also shows the notifications sent by the server (Web Push) and opens the app on a tap.
const CACHE = 'trainerr-v3';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isImmutableAsset(url) {
  return url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/media/');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL).then((r) => r ?? Response.error())),
    );
    return;
  }

  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
});

// ---- notifications ----
// Plain ES2017 here (no optional chaining): this file is not compiled.

var ICON = '/icons/icon-192.png';

/** Only a path of this site: anything else (another site, `//host`, junk) opens the home page. */
function safeUrl(url) {
  if (typeof url !== 'string' || url.charAt(0) !== '/' || url.charAt(1) === '/' || url.charAt(1) === '\\' || /[\u0000-\u001f\u007f]/.test(url)) return '/';
  try {
    var u = new URL(url, self.location.origin);
    return u.origin === self.location.origin ? u.pathname + u.search + u.hash : '/';
  } catch (e) {
    return '/';
  }
}

/** The payload `{ title, body, url, tag }`; anything unreadable still gives a plain Trainerr notification. */
function readPush(data) {
  var msg = { title: 'Trainerr', body: '', url: '/', tag: '' };
  try {
    var d = data ? data.json() : null;
    if (d && typeof d === 'object') {
      if (typeof d.title === 'string' && d.title) msg.title = d.title;
      if (typeof d.body === 'string') msg.body = d.body;
      if (typeof d.tag === 'string') msg.tag = d.tag;
      msg.url = safeUrl(d.url);
    }
  } catch (e) {
    /* not JSON: the generic notification */
  }
  return msg;
}

// A push must always show something: browsers drop the subscription of a worker that stays silent.
self.addEventListener('push', function (event) {
  var msg = readPush(event.data);
  var options = { body: msg.body, icon: ICON, data: { url: msg.url } };
  if (msg.tag) options.tag = msg.tag;
  event.waitUntil(self.registration.showNotification(msg.title, options));
});

/** Focuses an open window of the app and tells it where to go, or opens one. */
function openApp(url) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var client = list[i];
      if (new URL(client.url).origin !== self.location.origin) continue;
      var tell = function (w) {
        (w || client).postMessage({ type: 'open', url: url });
      };
      return client.focus().then(tell, function () {
        tell(null);
      });
    }
    return self.clients.openWindow(url);
  });
}

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data;
  event.waitUntil(openApp(safeUrl(data && data.url)));
});
