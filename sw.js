// Permite abrir el juego sin conexión. Código y datos: primero la red, siempre revalidados. Imágenes y fuentes: primero la copia.
const V = 'lagrada-4';
const CORE = ['./', 'css/base.css', 'css/screens.css', 'data/league.json', 'data/gaceta.json', 'data/temporada.json', 'js/main.js', 'js/vendor/secp256k1.js',
  ...['audio', 'career', 'data', 'finanzas', 'lineup', 'net', 'news', 'players', 'sim', 'store', 'ui', 'util'].map((x) => `js/core/${x}.js`),
  ...['elegir', 'entrar', 'finanzas', 'inicio', 'jornada', 'mercado', 'noticias', 'partido', 'perfil', 'plantilla'].map((x) => `js/screens/${x}.js`)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('lagrada-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const still = /\/assets\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true });
    if (still && hit) return hit;
    try {
      const r = await fetch(u.href, { cache: still ? 'default' : 'no-cache' });
      if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {});
      return r;
    } catch (err) { if (hit) return hit; throw err; }
  })());
});
