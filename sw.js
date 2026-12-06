// Sin internet: guarda toda la app en caché. tools/web.ps1 cambia v3.0.0-202612060735 en cada versión publicada.
const CACHE = 'mi-ingles-v3.0.0-202612060735';
importScripts('ilustraciones.js'); // self.ILUS: palabras con ilustración (se guardan para usar sin internet)
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'contenido.js', 'logica.js', 'cripto.js', 'db.js', 'nativo.js', 'coti.js', 'coti.svg', 'icon-180.png', 'ilustraciones.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// cache: 'reload' = pedir al servidor, no a la caché HTTP (GitHub Pages la guarda 10 min)
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.concat((self.ILUS || []).map(n => `img/v/${n}.webp`)).map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
