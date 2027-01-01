'use strict';

const CACHE_NAME = 'velodesk-ayaka-pwa-v3.6.0';
const APP_SHELL = [
  '/app',
  '/app/app.css',
  '/app/app.js',
  '/app/ayaka-persona.js',
  '/app/natural-language.js',
  '/manifest.webmanifest',
  '/images/ayaka-selfie.jpg',
  '/images/ayaka-classroom.jpg',
  '/images/ayaka-cat.jpg',
  '/images/ayaka-icon-192.png',
  '/images/ayaka-icon-512.png',
  '/vendor/katex/katex.min.css',
  '/vendor/katex/katex.min.js',
  '/vendor/katex/contrib/auto-render.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        APP_SHELL.map((u) => fetch(new Request(u, { cache: 'reload' }))
          .then((r) => (r && r.ok ? cache.put(u, r) : null))
          .catch(() => null))
      ))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  if (url.pathname === '/app' || url.pathname === '/app/' || url.pathname.startsWith('/app/')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            const isAppRoot = url.pathname === '/app' || url.pathname === '/app/';
            const rootCopy = isAppRoot ? res.clone() : null;
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, copy);
              if (rootCopy) cache.put('/app', rootCopy);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('/app')))
    );
    return;
  }

  if (url.pathname.startsWith('/images/') || url.pathname.startsWith('/vendor/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'Ayaka · VeloDesk',
    body: 'Cậu có thông báo lịch học mới nè!',
    url: '/app',
    tag: 'velodesk-ayaka',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') data = { ...data, ...parsed };
    }
  } catch {
    try {
      const txt = event.data && event.data.text();
      if (txt) data.body = txt;
    } catch {}
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'Ayaka · VeloDesk', {
      body: data.body || '',
      icon: '/images/ayaka-icon-192.png',
      badge: '/images/ayaka-icon-192.png',
      tag: data.tag || 'velodesk-ayaka',
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url: data.url || '/app' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/app';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes('/app') && 'focus' in client) {
          if ('navigate' in client && targetUrl !== '/app') {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
