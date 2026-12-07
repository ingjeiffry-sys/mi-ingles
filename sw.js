// Sin internet: guarda toda la app en caché. tools/web.ps1 cambia v3.8.0-20261207064521 en cada versión publicada.
const CACHE = 'mi-ingles-v3.8.0-20261207064521';
const VOCES = 'mi-ingles-voces'; // aparte: no se borra al publicar una versión nueva
importScripts('ilustraciones.js'); // self.ILUS: palabras con ilustración (se guardan para usar sin internet)
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'contenido.js', 'logica.js', 'cripto.js', 'db.js', 'nativo.js', 'coti.js', 'coti.svg', 'icon-180.png', 'ilustraciones.js', 'voces.js', 'juegos.js','charla.js','bienvenida.js','familia.js','cuentalo.js', ...['celebra', 'piensa', 'animo', 'vuela', 'duerme', 'saluda'].map(n => `img/coti/${n}.webp`), ...['coti', 'arena', 'palmas', 'viento', 'pico'].map(n => `img/islas/${n}.webp`), 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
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

// Recordatorio sin servidor (Chrome con la app instalada): el navegador despierta al service worker cada ~6-12 h.
// Si un perfil con aviso web activo no ha cumplido su meta hoy y ya pasó su hora, muestra una notificación (una vez al día, sin nombres).
self.addEventListener('periodicsync', e => { if (e.tag === 'recordatorio') e.waitUntil(recordar()); });
async function recordar() {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open('mi-ingles', 1); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const ps = await new Promise(ok => { const q = db.transaction('perfiles').objectStore('perfiles').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); });
  const d = new Date(), p2 = n => String(n).padStart(2, '0'), f = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()), hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
  const falta = ps.filter(p => p.avisoWeb && hm >= (p.aviso || '19:00') && ((p.dias || {})[f] || 0) < (p.meta || 10) * 60);
  const marca = await caches.open(VOCES), ya = await marca.match('aviso-dia');
  if (!falta.length || (ya && (await ya.text()) === f)) return;
  await marca.put('aviso-dia', new Response(f));
  await self.registration.showNotification('Ciguapp', { body: falta.length > 1 ? 'Cotí espera a tu familia: unos minutos de inglés hoy 🦜' : 'Cotí te espera: unos minutos de inglés hoy 🦜', icon: 'icon-192.png', tag: 'recordatorio' });
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : clients.openWindow('./')));
});
