/* Service Worker — Detetive Global (PWA)
   Estratégias:
   - navegação (HTML): network-first, cai para index.html em cache (offline)
   - shell (css/js/dados): stale-while-revalidate
   - /assets/** (bandeiras, formas, áudios, ícones): cache-first, numa caixa que
     NÃO muda com a versão (arquivo trocado sempre ganha nome novo)
   - CDNs (fontes, confetti): stale-while-revalidate
*/
const VERSION = 'v61-2027-01-01';
const SHELL_CACHE = `shell-${VERSION}`;
const ASSET_CACHE = 'assets-fixos-1';
const RUNTIME_CACHE = `runtime-${VERSION}`;

const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/css/app-shell.css',
  '/css/screens.css',
  '/css/papel.css',
  '/css/kp-base.css',
  '/css/kp-telas.css',
  '/css/kp-jogo.css',
  '/css/kp-album.css',
  '/css/kp-pacote.css',
  '/css/kp-passaporte.css',
  '/css/kp-trocas.css',
  '/css/kp-ranking.css',
  '/assets/img/mascote.png',
  '/assets/img/logo-horizontal.png',
  '/js/kp.js',
  '/css/fontes/baloo2.woff2',
  '/css/fontes/lilita.woff2',
  '/css/fontes/alfa.woff2',
  '/css/fontes/abril.woff2',
  '/css/fontes/bowlby.woff2',
  '/css/fontes/chango.woff2',
  '/assets/papel/grao.png',
  '/script.js',
  '/countries.js',
  '/collections.js',
  '/figurinhas_data.js',
  '/curiosities.js',
  '/curiosities_br.js',
  '/js/sfx.js',
  '/js/bichos.js',
  '/js/arte.js',
  '/js/pinta.js',
  '/js/nomes.js',
  '/js/config.js',
  '/js/vendor/supabase.min.js',
  '/js/vendor/gsap.min.js',
  '/js/data-online.js',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      // se algum arquivo falhar, a versão que já funciona continua valendo e a
      // instalação é tentada de novo no próximo acesso
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => ![SHELL_CACHE, ASSET_CACHE, RUNTIME_CACHE].includes(k))
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isAsset(url) {
  return url.pathname.startsWith('/assets/');
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((resp) => {
      if (resp && resp.ok) cache.put(request, resp.clone());
      return resp;
    })
    .catch(() => null);
  return cached || (await network) || (await caches.match(request, { ignoreSearch: true })) || fetch(request);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const resp = await fetch(request);
    if (guardavel(resp)) cache.put(request, resp.clone()).catch(() => {});
    return resp;
  } catch (err) {
    return (await caches.match(request, { ignoreSearch: true })) || Response.error();
  }
}

// só arquivo inteiro. O Netlify responde a página inicial (200, html) quando o
// arquivo não existe: isso não pode ficar guardado como se fosse a imagem
function guardavel(resp) {
  return !!resp && resp.status === 200 && !(resp.headers.get('content-type') || '').includes('text/html');
}

// O tocador de áudio pede "em pedaços" (Range) e pedaço não pode ser guardado:
// busca o arquivo inteiro, guarda e entrega daqui a parte pedida.
async function audioInteiro(request) {
  const cache = await caches.open(ASSET_CACHE);
  let resp = await cache.match(request.url);
  if (!resp) {
    resp = await fetch(request.url);
    if (!guardavel(resp)) return resp;
    cache.put(request.url, resp.clone()).catch(() => {});
  }
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!m) return resp;
  const buf = await resp.arrayBuffer();
  const ini = Number(m[1]), fim = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  if (ini > fim) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${buf.byteLength}` } });
  return new Response(buf.slice(ini, fim + 1), { status: 206, headers: {
    'Content-Type': resp.headers.get('content-type') || 'audio/mpeg', 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${ini}-${fim}/${buf.byteLength}`, 'Content-Length': String(fim - ini + 1),
  } });
}

async function networkFirstDoc(request) {
  try {
    const resp = await fetch(request);
    const cache = await caches.open(SHELL_CACHE);
    cache.put('/index.html', resp.clone());
    return resp;
  } catch (err) {
    const cache = await caches.open(SHELL_CACHE);
    return (await cache.match(request)) || (await cache.match('/index.html')) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Não intercepta a API (Supabase etc.) nem WebSockets
  if (url.pathname.startsWith('/api/') || url.protocol === 'ws:' || url.protocol === 'wss:') return;

  // o telão da TV não funciona sem internet e não é a página do jogo
  if (url.pathname === '/tv' || url.pathname === '/tv.html') return;
  // Adivinha Aí! fala com o próprio servidor: nada dele passa pelo cache
  if (url.pathname === '/adivinha' || url.pathname.startsWith('/adivinha/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstDoc(request));
    return;
  }

  if (url.origin === self.location.origin) {
    if (isAsset(url)) {
      // a página da TV segue como sempre foi (o navegador dela é antigo)
      const daTV = /\/(tv|tv\.html)(\?|#|$)/.test(request.referrer || '');
      const som = url.pathname.endsWith('.mp3') && !daTV;
      event.respondWith(som ? audioInteiro(request).catch(() => Response.error()) : cacheFirst(request, ASSET_CACHE));
    } else {
      event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    }
    return;
  }

  // Fora do site, só as CDNs conhecidas passam pelo cache. O banco (Supabase)
  // NUNCA: devolver uma leitura guardada fazia o jogo abrir com o progresso da
  // visita anterior e gravar isso por cima do novo.
  if (!CDN_HOSTS.includes(url.hostname)) return;
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});
