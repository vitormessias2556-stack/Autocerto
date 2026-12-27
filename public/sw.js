// Service Worker do AutoCerto (app fechado com suporte offline após login).
// Ao mudar fichas.json, parte-geral.json, estudos.json ou index.html, aumente VERSION
// para os celulares baixarem a versão nova.
const VERSION = 'v12';
const PUBLIC_CACHE = 'autocerto-pub-' + VERSION;
const PRIVATE_CACHE = 'autocerto-priv-' + VERSION;
const FONTS = 'autocerto-fonts';

const PUBLIC_CORE = [
  'icon.png',
  'mark.png',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

const PRIVATE_CORE = [
  'index.html',
  'fichas.json',
  'parte-geral.json',
  'estudos.json',
  'peso/regra-lr.png',
  'peso/eixos-pesos.png',
  'peso/composicoes-268.png',
  'peso/limite-tecnico.png',
  'estudos/img/medicoes.svg',
  'estudos/img/pbtc57.svg',
  'estudos/img/comprimento.svg',
  'estudos/img/eixos.svg',
  'estudos/img/limites.svg',
  'estudos/img/sinalizacao.svg',
  'estudos/img/dimensoes.svg',
];

const PUBLIC_PATHS = new Set([
  '/icon.png',
  '/mark.png',
  '/manifest.webmanifest',
  '/favicon.ico',
]);

function isPublicPath(pathname) {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith('/icons/');
}

async function clearPrivateCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((k) => k === PRIVATE_CACHE || /^autocerto-v\d+/.test(k) || k.startsWith('autocerto-priv-'))
      .map((k) => caches.delete(k))
  );
}

async function notifyClients(msg) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage(msg);
  }
}

async function warmPrivateCache() {
  const cache = await caches.open(PRIVATE_CACHE);
  for (const asset of PRIVATE_CORE) {
    try {
      const res = await fetch(asset, { credentials: 'same-origin', cache: 'no-cache' });
      if (res.status === 401 || res.status === 403) {
        await clearPrivateCaches();
        await notifyClients({ type: 'AUTH_REVOKED' });
        return false;
      }
      if (res.ok) {
        if (asset === 'index.html' && res.headers.get('X-AutoCerto-App') !== '1') {
          continue;
        }
        await cache.put(asset, res.clone());
      }
    } catch {
      // Offline ou falha pontual em um arquivo: segue para o próximo
    }
  }
  return true;
}

function offlineGateResponse() {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AutoCerto — Sem conexão</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:20px;background:#0a1526;color:#eef2f8;font:16px/1.5 system-ui,sans-serif}.card{max-width:400px;background:rgba(26,46,78,.65);border:1px solid rgba(150,180,230,.2);border-radius:20px;padding:24px;text-align:center}h1{margin:0 0 8px;font-size:22px;color:#f19f0b}p{margin:0 0 18px;color:#b8c4d8}button{height:46px;padding:0 20px;border:0;border-radius:12px;background:#f19f0b;color:#101f36;font:700 15px system-ui,sans-serif;cursor:pointer}</style></head><body><div class="card"><h1>Sem conexão</h1><p>O AutoCerto é fechado. Conecte-se à internet para entrar na sua conta aprovada. Depois do login, o app volta a funcionar offline.</p><button onclick="location.reload()">Tentar novamente</button></div></body></html>`;
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(PUBLIC_CACHE)
      .then((c) => c.addAll(PUBLIC_CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== PUBLIC_CACHE && k !== PRIVATE_CACHE && k !== FONTS)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  const data = e.data || {};
  if (data.type === 'CLEAR_PRIVATE_CACHE') {
    e.waitUntil(
      clearPrivateCaches().then(() => {
        if (e.ports && e.ports[0]) e.ports[0].postMessage({ ok: true });
      })
    );
  } else if (data.type === 'WARM_CACHE') {
    e.waitUntil(
      warmPrivateCache().then((ok) => {
        if (e.ports && e.ports[0]) e.ports[0].postMessage({ ok });
      })
    );
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fontes do Google: guarda depois do primeiro uso.
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // Nunca faz cache de rotas da API ou do próprio sw.js.
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js' || url.pathname === '/auth.html') {
    return;
  }

  // Navegação: sempre valida na internet primeiro; se revogado, limpa cache privado.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(async (res) => {
          if (res.headers.get('X-AutoCerto-Gate') === '1' || res.status === 401 || res.status === 403) {
            await clearPrivateCaches();
            return res;
          }
          if (res.ok && res.headers.get('X-AutoCerto-App') === '1') {
            const c = await caches.open(PRIVATE_CACHE);
            await c.put('index.html', res.clone());
          }
          return res;
        })
        .catch(async () => {
          const c = await caches.open(PRIVATE_CACHE);
          const hit = await c.match('index.html');
          return hit || offlineGateResponse();
        })
    );
    return;
  }

  // Arquivos públicos do PWA (ícones e manifest).
  if (isPublicPath(url.pathname)) {
    e.respondWith(
      caches.open(PUBLIC_CACHE).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true });
        const net = fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Dados e imagens protegidos: serve da cópia salva offline e revalida em segundo plano.
  e.respondWith(
    caches.open(PRIVATE_CACHE).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      const net = fetch(req)
        .then(async (res) => {
          if (res.status === 401 || res.status === 403) {
            await clearPrivateCaches();
            await notifyClients({ type: 'AUTH_REVOKED' });
            return res;
          }
          if (res.ok) {
            await c.put(req, res.clone());
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
