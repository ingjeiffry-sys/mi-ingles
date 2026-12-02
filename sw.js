// Sin internet: guarda toda la app en caché. tools/web.ps1 cambia v2-202612021304 en cada versión publicada.
const CACHE = 'mi-ingles-v2-202612021304';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'contenido.js', 'logica.js', 'cripto.js', 'db.js', 'nativo.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// cache: 'reload' = pedir al servidor, no a la caché HTTP (GitHub Pages la guarda 10 min)
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
