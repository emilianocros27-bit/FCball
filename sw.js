// Permite abrir el juego sin conexión. Código y datos: primero la red. Imágenes y fuentes: primero la copia.
const V = 'lagrada-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('lagrada-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const still = /\/assets\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r; });
    if (still && hit) { net.catch(() => {}); return hit; }
    try { return await net; } catch (err) { if (hit) return hit; throw err; }
  })());
});
