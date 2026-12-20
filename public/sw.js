/* Escala 5x2 · service worker {{VERSAO}} */
const VERSAO = '{{VERSAO}}';
const CACHE = `escala5x2-${VERSAO}`;
const SHELL = ['/', '/app.css?v=' + VERSAO, '/app.js?v=' + VERSAO, '/escala.js?v=' + VERSAO, '/folha.js?v=' + VERSAO, '/ponto.js?v=' + VERSAO, '/offline.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/favicon-32.png', '/icons/simbolo-claro.webp', '/icons/simbolo-escuro.webp', '/icons/logo-claro.webp', '/icons/logo-escuro.webp'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  // Não chama skipWaiting aqui: espera a pessoa tocar em "Atualizar agora".
});
self.addEventListener('message', (e) => { if (e.data && e.data.tipo === 'ATUALIZAR') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('escala5x2-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health' || url.pathname === '/sw.js') return; // dados sempre da rede
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(async () => (await caches.match('/')) || caches.match('/offline.html')));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => {
    if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
    return res;
  })));
});
