// Service worker do AutoCerto: deixa o app funcionando sem internet.
// Ao mudar fichas.json, parte-geral.json ou index.html, aumente VERSION
// para os celulares baixarem a versão nova.
const VERSION = 'v11';
const CACHE = 'autocerto-' + VERSION;
const FONTS = 'autocerto-fonts';
const CORE = [
  './', 'index.html', 'fichas.json', 'parte-geral.json',
  'estudos.json', 'icon.png', 'mark.png', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'peso/regra-lr.png', 'peso/eixos-pesos.png', 'peso/composicoes-268.png', 'peso/limite-tecnico.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fontes do Google: guarda depois do primeiro uso.
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // Páginas: tenta a internet primeiro, senão usa a cópia salva.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        caches.open(CACHE).then(c => c.put('index.html', res.clone()));
        return res;
      }).catch(() => caches.match('index.html'))
    );
    return;
  }

  // Demais arquivos: usa a cópia salva e atualiza em segundo plano.
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
