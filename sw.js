// Dudu instalable y sin conexión: la web se pide a la red y, si no hay, se sirve la última copia guardada.
// three.js y las letras van con versión en la URL, así que se guardan una vez y no se vuelven a pedir.
const CACHE = 'dudu-v4';
const BASE = ['./', 'index.html', 'css/dudu.css', 'js/app.js', 'js/core.js', 'js/ai.js', 'js/prompts.js', 'js/mascota.js', 'js/visor.js', 'js/piezas.js', 'img/icono.svg', 'ejemplos/lampara-esp32.json', 'modelos/catalogo.json'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET') return; // las llamadas a la IA nunca pasan por la caché
  const fija = /^(cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com)$/.test(url.hostname);
  if (!fija && url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    if (fija) return (await c.match(r)) ?? fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; });
    try { const res = await fetch(r, { cache: 'no-cache' }); if (res.ok) c.put(r, res.clone()); return res; } // no-cache: pregunta siempre si hay versión nueva catch { return (await c.match(r)) ?? Response.error(); }
  }));
});
