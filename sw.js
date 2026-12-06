// Sin internet: guarda toda la app en caché. tools/web.ps1 cambia v3.6.0-20261206100954 en cada versión publicada.
const CACHE = 'mi-ingles-v3.6.0-20261206100954';
const VOCES = 'mi-ingles-voces'; // aparte: no se borra al publicar una versión nueva
importScripts('ilustraciones.js'); // self.ILUS: palabras con ilustración (se guardan para usar sin internet)
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'contenido.js', 'logica.js', 'cripto.js', 'db.js', 'nativo.js', 'coti.js', 'coti.svg', 'icon-180.png', 'ilustraciones.js', 'voces.js', 'juegos.js','charla.js','bienvenida.js', ...['celebra', 'piensa', 'animo', 'vuela', 'duerme', 'saluda'].map(n => `img/coti/${n}.webp`), ...['coti', 'arena', 'palmas', 'viento', 'pico'].map(n => `img/islas/${n}.webp`), 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// cache: 'reload' = pedir al servidor, no a la caché HTTP (GitHub Pages la guarda 10 min)
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.concat((self.ILUS || []).map(n => `img/v/${n}.webp`)).map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== VOCES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Las grabaciones (voz/*.mp3, ~60 MB en total) no se bajan al instalar: se guardan la primera vez que suenan o con «Guardar voces» en Ajustes
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (res.ok && new URL(e.request.url).pathname.includes('/voz/')) { const copia = res.clone(); caches.open(VOCES).then(c => c.put(e.request, copia)); }
    return res;
  })));
});
