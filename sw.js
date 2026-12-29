/* Familien-App – Service Worker
   - App startet auch ohne Internet (App-Hülle liegt im Speicher)
   - Neue Versionen übernehmen sofort; die App lädt dann neu, sobald nichts offen ist
   - Benachrichtigungen öffnen die App */
const CACHE = 'familienapp-v26';
const SHELL = [
  './', 'index.html', 'app.css?v=26', 'app.js?v=26', 'manifest.webmanifest', 'rezepte.json',
  'app-icons/icon.svg', 'app-icons/icon-180.png', 'app-icons/icon-192.png', 'app-icons/icon-512.png', 'app-icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('familienapp-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Daten (api.php), die Widget-App und fremde Seiten nie aus dem Speicher
  if (req.method !== 'GET' || url.origin !== location.origin || /\/api\.php$|\.apk$/.test(url.pathname)) return;

  if (req.mode === 'navigate' || url.pathname.endsWith('/manifest.webmanifest') || url.pathname.endsWith('/sw.js')) {
    // Seiten: erst Netz (max. 4 s), sonst die gespeicherte App
    e.respondWith(Promise.race([
      fetch(req).then((res) => {
        if (res.ok && /\/(index\.html)?$/.test(url.pathname)) caches.open(CACHE).then((c) => c.put('index.html', res.clone()));
        if (res.ok && url.pathname.endsWith('/manifest.webmanifest')) caches.open(CACHE).then((c) => c.put('manifest.webmanifest', res.clone()));
        return res;
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
    ]).catch(() => caches.match(req.mode === 'navigate' && !url.pathname.endsWith('/install.html') ? 'index.html' : req, { ignoreSearch: true })
      .then((r) => r || caches.match('index.html'))));
    return;
  }

  // Dateien: sofort aus dem Speicher, im Hintergrund auffrischen
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
