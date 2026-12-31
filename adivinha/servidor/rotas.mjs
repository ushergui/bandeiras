// Rotas /adivinha. Recebe por POST, avisa por SSE. Nada de endereço ou corpo vai para o log:
// o segredo da conexão vai na URL, porque o EventSource não manda cabeçalhos.
import { readFileSync } from 'node:fs';
import { abrirBanco } from './banco.mjs';
import { criarSalas } from './salas.mjs';
import { FAIXAS, VALORES } from './regras.mjs';

export const PEDIDOS = {
  corpo: 2048,
  porSegredo: { max: 30, porSegundo: 10 },
  // por endereço: a família inteira costuma dividir o mesmo
  salasNovas: { max: 10, porSegundo: 0.2 },
  entradas: { max: 40, porSegundo: 0.5 },
  erros: { max: 30, porSegundo: 0.5 },
};
// o que cada pedido pode trazer; quem pede sai sempre do segredo, nunca do corpo
const ACOES = {
  perfil: ['nome', 'bicho'], sair: [], config: ['duracao', 'faixas'], comecar: [], sala_de_novo: [],
  pular: [], palpite: ['texto'], passar: [], desistir: [], alvo: ['alvo'],
};
const DA_TV = ['config', 'comecar', 'sala_de_novo', 'pular'];

// as telas: só estes endereços, cada um com o seu arquivo
const TELAS = new Map([
  ['/adivinha', 'celular.html'], ['/adivinha/', 'celular.html'], ['/adivinha/tv', 'tv.html'], ['/adivinha/tv/', 'tv.html'],
  ...['comum.js', 'celular.js', 'celular.css', 'tv.js', 'tv.css', 'tabuleiro.js', 'figuras.js'].map((f) => ['/adivinha/t/' + f, f]),
]);
const TIPOS = { html: 'text/html', js: 'application/javascript', css: 'text/css' };

export function lerBaralho(caminho) {
  let cartas;
  // nunca repassar a mensagem do erro: ela pode trazer um pedaço do baralho
  try { cartas = JSON.parse(readFileSync(caminho, 'utf8')); } catch (e) { throw new Error(e.code === 'ENOENT' ? 'baralho não encontrado' : 'baralho ilegível'); }
  const ids = new Set();
  const ok = Array.isArray(cartas) && cartas.length > 0 && cartas.every((c) => {
    const certa = c && typeof c.id === 'string' && !ids.has(c.id) && FAIXAS.includes(c.faixa) && typeof c.tipo === 'string' &&
      typeof c.resposta === 'string' && Array.isArray(c.dicas) && c.dicas.length >= VALORES.dicas && c.dicas.every((d) => d && typeof d.t === 'string');
    ids.add(c?.id);
    return certa;
  });
  if (!ok) throw new Error('baralho inválido');
  return cartas;
}

function balde(cfg, agora) {
  const gente = new Map();
  return (chave) => {
    const t = agora();
    if (gente.size > 5000) gente.clear();
    const b = gente.get(chave) || { n: cfg.max, t };
    b.n = Math.min(cfg.max, b.n + ((t - b.t) / 1000) * cfg.porSegundo);
    b.t = t;
    gente.set(chave, b);
    if (b.n < 1) return false;
    b.n--;
    return true;
  };
}

const pagina = (texto) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Adivinha Aí!</title><h1>Adivinha Aí!</h1><p>${texto}</p></html>`;

export function responde(res, status, corpo, tipo = 'application/json') {
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
}

export function avisoIndisponivel(res, api, motivo) {
  if (api) return responde(res, 503, { erro: 'indisponivel', motivo });
  responde(res, 503, pagina(`O jogo ainda não está disponível: ${motivo}. O jogo de bandeiras segue normal.`), 'text/html');
}

async function corpo(req) {
  let s = '';
  for await (const parte of req) {
    s += parte;
    if (s.length > PEDIDOS.corpo) return { grande: true };
  }
  try {
    const o = JSON.parse(s || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? { o } : {};
  } catch { return {}; }
}

export function criarAdivinha({ baralho: caminho, dadosDir, agora = Date.now, sorteio, agendar, cancelar } = {}) {
  let salas, banco, baralho, motivo;
  try {
    if (!caminho) throw new Error('falta o baralho de cartas');
    baralho = lerBaralho(caminho);
    if (!dadosDir) throw new Error('falta a pasta de dados');
    try {
      banco = abrirBanco(dadosDir);
      salas = criarSalas({ banco, baralho, agora, sorteio, agendar, cancelar });
    } catch (e) { console.error('Adivinha: banco', e.code || e.name); throw new Error('o banco de dados não abriu'); }
  } catch (e) {
    motivo = e.message;
    console.error(`Adivinha Aí! indisponível: ${motivo}`);
  }

  const limite = Object.fromEntries(['porSegredo', 'salasNovas', 'entradas', 'erros'].map((k) => [k, balde(PEDIDOS[k], agora)]));
  // atrás do Caddy, o endereço de verdade é o último do X-Forwarded-For
  const endereco = (req) => String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '';

  async function api(req, res, rota) {
    const ip = endereco(req);
    const falha = (status, erro) => responde(res, status, { erro });
    const errou = (status, erro) => (limite.erros(ip) ? falha(status, erro) : falha(429, 'devagar'));

    if (rota === 'saude') return responde(res, 200, { ok: true, cartas: baralho.length });

    if (rota === 'eventos') {
      if (req.method !== 'GET') return falha(405, 'metodo');
      const q = new URL(req.url, 'http://x').searchParams;
      const sala = salas.acha(q.get('codigo'));
      const quem = sala && salas.quemE(sala, q.get('segredo'));
      if (!quem) return errou(404, 'sala');
      if (!limite.porSegredo(q.get('segredo'))) return falha(429, 'devagar');
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store, no-transform', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' });
      res.write('retry: 2000\n\n');
      req.socket.setNoDelay(true);
      return salas.conecta(sala, quem, res);
    }

    if (req.method !== 'POST') return falha(405, 'metodo');
    const c = await corpo(req);
    if (c.grande) return errou(413, 'grande');
    if (!c.o) return errou(400, 'pedido');
    const o = c.o;

    if (rota === 'sala') {
      if (!limite.salasNovas(ip)) return falha(429, 'devagar');
      const r = salas.nova(typeof o.familia === 'string' ? o.familia : '');
      return responde(res, r.erro ? 503 : 200, r);
    }
    const sala = salas.acha(o.codigo);
    if (rota === 'entrar') {
      if (!sala) return errou(404, 'sala');
      if (!limite.entradas(ip)) return falha(429, 'devagar');
      const r = salas.entrar(sala, o);
      return responde(res, r.erro ? 409 : 200, r);
    }
    if (rota === 'acao') {
      const quem = sala && salas.quemE(sala, o.segredo);
      if (!quem) return errou(404, 'sala');
      if (!limite.porSegredo(o.segredo)) return falha(429, 'devagar');
      if (o.tipo === 'emote' && quem !== 'tv') {
        const r = salas.emote(sala, quem, o.e);
        return responde(res, r.erro ? 400 : 200, r);
      }
      if (!Object.hasOwn(ACOES, o.tipo) || (quem === 'tv' && !DA_TV.includes(o.tipo))) return falha(400, 'pedido');
      const comando = { tipo: o.tipo };
      for (const k of ACOES[o.tipo]) if (o[k] !== undefined) comando[k] = o[k];
      if (Number.isInteger(o.fase)) comando.fase = o.fase;
      if (typeof o.id === 'string' && o.id.length <= 40) comando.id = o.id;
      if (o.tipo === 'perfil') {
        const r = salas.entrar(sala, { ...comando, segredo: o.segredo });
        return responde(res, r.erro ? 409 : 200, r.erro ? r : { ok: true });
      }
      const r = salas.acao(sala, quem, comando);
      return responde(res, r.erro ? 409 : 200, r);
    }
    falha(404, 'rota');
  }

  async function tratar(req, res, path) {
    const ehApi = path.startsWith('/adivinha/api/');
    try {
      const tela = TELAS.get(path);
      if (!ehApi && !tela) return responde(res, 404, 'não encontrado', 'text/plain');
      if (motivo) return avisoIndisponivel(res, ehApi, motivo);
      if (ehApi) return await api(req, res, path.slice('/adivinha/api/'.length));
      if (req.method !== 'GET' && req.method !== 'HEAD') return responde(res, 405, '', 'text/plain');
      responde(res, 200, readFileSync(new URL('../telas/' + tela, import.meta.url), 'utf8'), TIPOS[tela.split('.').pop()]);
    } catch (e) {
      console.error('Adivinha: erro no pedido', e.name);
      responde(res, 500, { erro: 'servidor' });
    }
  }

  return { tratar, disponivel: !motivo, motivo, fechar() { salas?.fechar(); banco?.fechar(); } };
}
