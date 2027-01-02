'use strict';

const CACHE_NAME = 'velodesk-ayaka-pwa-v3.7.0';
const SHARE_DB_NAME = 'velodesk_share_db';
const SHARE_DB_VERSION = 1;
const SHARE_INBOX_STORE = 'inbox';
const SHARE_HANDLES_STORE = 'handles';
const SHARE_TTL_MS = 15 * 60 * 1000;

const APP_SHELL = [
  '/app',
  '/app/app.css',
  '/app/app.js',
  '/app/share-and-publish.js',
  '/app/ayaka-persona.js',
  '/app/natural-language.js',
  '/manifest.webmanifest',
  '/images/ayaka-selfie.webp',
  '/images/ayaka-classroom.webp',
  '/images/ayaka-cat.webp',
  '/images/ayaka-icon-192.png',
  '/images/ayaka-icon-512.png',
  '/vendor/katex/katex.min.css',
];

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, SHARE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_INBOX_STORE)) {
        db.createObjectStore(SHARE_INBOX_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SHARE_HANDLES_STORE)) {
        db.createObjectStore(SHARE_HANDLES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeSharedPayload(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_INBOX_STORE, 'readwrite');
    const store = tx.objectStore(SHARE_INBOX_STORE);
    const cutoff = Date.now() - SHARE_TTL_MS;
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      const val = cursor.value;
      if (!val || (Number(val.createdAt) || 0) < cutoff) {
        cursor.delete();
      }
      cursor.continue();
    };
    store.put(payload);
    tx.oncomplete = () => {
      db.close();
      resolve(payload.id);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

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
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Web Share Target POST receiver (0 network bytes, saves Blob straight to IndexedDB)
  if (req.method === 'POST' && url.pathname === '/app/share-target') {
    event.respondWith((async () => {
      try {
        const formData = await req.formData();
        const rawFiles = formData.getAll('media');
        const files = [];
        for (const entry of rawFiles) {
          if (entry && typeof entry.arrayBuffer === 'function' && entry.size > 0) {
            files.push({
              name: entry.name || `shared_${files.length + 1}.jpg`,
              type: entry.type || 'image/jpeg',
              size: entry.size,
              blob: entry,
            });
          }
          if (files.length >= 12) break;
        }
        const title = String(formData.get('title') || '').slice(0, 300);
        const text = String(formData.get('text') || '').slice(0, 1000);
        const sharedUrl = String(formData.get('url') || '').slice(0, 500);
        const shareId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        await storeSharedPayload({
          id: shareId,
          files,
          title,
          text,
          url: sharedUrl,
          createdAt: Date.now(),
        });
        return Response.redirect(`/app?share_id=${encodeURIComponent(shareId)}`, 303);
      } catch {
        return Response.redirect('/app', 303);
      }
    })());
    return;
  }

  if (req.method !== 'GET') return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  if (url.pathname === '/app' || url.pathname === '/app/' || url.pathname.startsWith('/app/')) {
    const isAppRoot = url.pathname === '/app' || url.pathname === '/app/';
    const forceNet = url.searchParams.has('_swr_reload');
    const fetchAndPut = () => fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        const rootCopy = isAppRoot ? res.clone() : null;
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(req, copy);
          if (rootCopy) cache.put('/app', rootCopy);
        }).catch(() => {});
      }
      return res;
    });

    if (forceNet) {
      event.respondWith(fetchAndPut().catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('/app'))));
      return;
    }

    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const bg = fetchAndPut().catch(() => null);
        if (cached) {
          event.waitUntil(bg);
          return cached;
        }
        return bg.then((res) => res || caches.match('/app'));
      })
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
