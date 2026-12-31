// Servidor do Detetive Global na VPS: faz o que a Netlify fazia.
// Sem dependências. Atrás do Caddy, que cuida do HTTPS e da compressão.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { handler as admin } from '../netlify/functions/admin.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;

// Adivinha Aí!: carregado à parte, para uma falha dele nunca derrubar o jogo de bandeiras
const ADIVINHA_HOST = (process.env.ADIVINHA_HOST || '').toLowerCase(); // subdomínio próprio (opcional)
const adivinha = import('../adivinha/servidor/rotas.mjs')
  .then((m) => m.criarAdivinha({ baralho: process.env.ADIVINHA_BARALHO, vozes: process.env.ADIVINHA_VOZES, dadosDir: process.env.DADOS_DIR }))
  .catch((e) => { console.error('Adivinha Aí! não carregou:', e.code || e.name); return null; });

// lista do que é público: o resto do repositório (.git, .env, supabase, tools...) não sai
const PUBLIC_FILES = new Set([
  '/index.html', '/tv.html', '/sw.js', '/manifest.webmanifest', '/favicon.svg', '/style.css', '/script.js',
  '/countries.js', '/collections.js', '/figurinhas_data.js', '/curiosities.js', '/curiosities_br.js',
]);
const PUBLIC_DIRS = ['/assets/', '/css/', '/js/'];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.woff2': 'font/woff2',
};

function cacheFor(path) {
  if (path.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (path === '/countries.js' || path === '/curiosities.js') return 'public, max-age=86400';
  return 'public, max-age=0, must-revalidate';
}

async function handleAdmin(req, res) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) { res.writeHead(413).end(); return; }
  }
  const out = await admin({ httpMethod: req.method, headers: req.headers, body });
  res.writeHead(out.statusCode, out.headers).end(out.body);
}

async function sendFile(req, res, path) {
  const file = join(ROOT, path);
  const info = await stat(file).catch(() => null);
  if (!info || !info.isFile()) { res.writeHead(404).end('não encontrado'); return; }

  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': cacheFor(path), ETag: etag, 'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers).end(); return; }

  // pedaços do arquivo: o Safari/iPhone só toca áudio assim
  let status = 200, start = 0, end = info.size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(Number(range[2]), info.size - 1);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end(); return; }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
  }
  headers['Content-Length'] = info.size ? end - start + 1 : 0;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !info.size) { res.end(); return; }
  createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/.netlify/functions/admin') return await handleAdmin(req, res);
    if (ADIVINHA_HOST && String(req.headers.host || '').toLowerCase() === ADIVINHA_HOST) {
      if (path === '/') path = '/adivinha';
      else if (path === '/tv' || path === '/tv/') path = '/adivinha/tv';
    }
    if (path === '/adivinha' || path.startsWith('/adivinha/')) {
      const jogo = await adivinha;
      if (!jogo) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Adivinha Aí! indisponível'); return; }
      return await jogo.tratar(req, res, path);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }

    // resolve "..", barras invertidas etc. ANTES de conferir a lista pública
    path = normalize(path).split(sep).join('/');
    if (path === '/tv' || path === '/tv/') path = '/tv.html'; // telão da TV
    const isPublic = PUBLIC_FILES.has(path) || PUBLIC_DIRS.some((d) => path.startsWith(d));
    if (!isPublic) {
      // rota do app (sem extensão) cai no index; arquivo inexistente é 404
      if (extname(path)) { res.writeHead(404).end('não encontrado'); return; }
      path = '/index.html';
    }
    await sendFile(req, res, path);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(PORT, () => console.log(`Detetive Global na porta ${PORT}`));
