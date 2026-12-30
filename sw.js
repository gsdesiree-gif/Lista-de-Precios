// Service worker de El Ancla.
// Hace que la app sea instalable. Los datos (productos, caja...) se piden siempre
// a Supabase en directo: aquí NO se guardan copias, para no enseñar nunca datos viejos.
const CACHE = 'elancla-v1';
const SHELL = ['./', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf('/pedidos/') !== -1) return;   // Supabase, fuentes y librerías: directo a internet
  // Primero internet (siempre la versión más nueva); si no hay conexión, la última copia guardada
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copia = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
      }
      return res;
    }).catch(function () { return caches.match(req).then(function (r) { return r || caches.match('./'); }); })
  );
});

// ---------- Avisos al móvil ----------
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titulo || 'El Ancla', {
    body: d.texto || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'elancla', data: { url: d.url || './' }
  }));
});

// Al tocar el aviso: si la app ya está abierta se le dice qué enseñar; si no, se abre
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    var v = l.filter(function (c) { return !/[?&](modo|pedir)=/.test(c.url) && c.url.indexOf('/pedidos/') === -1; })[0];
    if (v) { v.postMessage({ aviso: url.search }); return v.focus(); }
    return self.clients.openWindow(url.href);
  }));
});
