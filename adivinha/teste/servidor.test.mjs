// O processo de verdade (deploy/server.mjs): o jogo de bandeiras segue igual, e o
// Adivinha Aí! sobrevive a ser morto no meio de uma carta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { get } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BARALHO, pastaNova, posta, Cliente, assentar, dorme } from './apoio.mjs';

const RAIZ = new URL('../../', import.meta.url);
const SERVIDOR = fileURLToPath(new URL('deploy/server.mjs', RAIZ));
const porta = () => new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });

async function liga(env, p) {
  const limpo = { ...process.env, ...env, PORT: String(p) };
  delete limpo.SUPABASE_URL; delete limpo.SUPABASE_SERVICE_KEY;
  if (!env.ADIVINHA_BARALHO) delete limpo.ADIVINHA_BARALHO;
  const proc = spawn(process.execPath, [SERVIDOR], { env: limpo, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.saida = '';
  proc.stdout.on('data', (d) => (proc.saida += d)); proc.stderr.on('data', (d) => (proc.saida += d));
  for (let i = 0; !proc.saida.includes('na porta'); i++) { assert.ok(i < 500 && proc.exitCode === null, proc.saida); await dorme(20); }
  return proc;
}
const mata = (proc) => new Promise((ok) => { proc.on('exit', ok); proc.kill('SIGKILL'); });

async function bandeiras(base) {
  const ler = (f) => readFileSync(new URL(f, RAIZ));
  const corpo = async (r) => Buffer.from(await r.arrayBuffer());
  for (const [rota, arquivo] of [['/', 'index.html'], ['/tv', 'tv.html'], ['/uma-rota-do-app', 'index.html'], ['/js/tv.js', 'js/tv.js']]) {
    const r = await fetch(base + rota);
    assert.equal(r.status, 200); assert.ok((await corpo(r)).equals(ler(arquivo)), rota);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  }
  const som = 'assets/audio/effects/' + readdirSync(new URL('assets/audio/effects/', RAIZ)).find((f) => f.endsWith('.mp3'));
  const pedaco = await fetch(`${base}/${som}`, { headers: { range: 'bytes=10-99' } });
  assert.equal(pedaco.status, 206); assert.equal(pedaco.headers.get('content-range'), `bytes 10-99/${ler(som).length}`);
  assert.equal(pedaco.headers.get('content-type'), 'audio/mpeg');
  assert.ok((await corpo(pedaco)).equals(ler(som).subarray(10, 100)));
  const painel = await fetch(base + '/.netlify/functions/admin', { method: 'POST', body: '{}' });
  assert.ok(painel.status >= 400 && painel.status < 600, 'o painel responde');
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/adivinha/servidor/regras.mjs')).status, 404);
  assert.equal((await fetch(base + '/deploy/server.mjs')).status, 404);
}

test('sem baralho: bandeiras igual e /adivinha avisa', async () => {
  const p = await porta(), proc = await liga({}, p), base = `http://127.0.0.1:${p}`;
  try {
    await bandeiras(base);
    const r = await fetch(base + '/adivinha');
    assert.equal(r.status, 503); assert.match(await r.text(), /baralho/);
    assert.equal((await fetch(base + '/adivinha/tv')).status, 503);
  } finally { await mata(proc); }
});

test('processo morto no meio da carta volta com a mesma partida', async () => {
  const p = await porta(), base = `http://127.0.0.1:${p}`, env = { ADIVINHA_BARALHO: BARALHO, DADOS_DIR: pastaNova() };
  let proc = await liga(env, p);
  try {
    await bandeiras(base);
    const s = (await posta(base, 'sala', {})).json;
    const tv = new Cliente('tv'); tv.segredo = s.segredo; await tv.liga(base, s.codigo);
    const gente = [];
    for (let i = 0; i < 3; i++) {
      const c = new Cliente('j' + i), r = (await posta(base, 'entrar', { codigo: s.codigo, nome: 'N' + i })).json;
      c.segredo = r.segredo; c.id = r.id; await c.liga(base, s.codigo); gente.push(c);
    }
    await tv.faz('comecar');
    await tv.faz('pular');
    const de = (id) => gente.find((c) => c.id === id);
    await de(tv.v.vez).faz('escolher', { numero: 3 });
    await de(tv.v.leitor).faz('abrir');
    const antes = tv.v, resposta = de(antes.leitor).v.secreto.resposta;

    await mata(proc);
    proc = await liga(env, p);
    for (const c of [tv, ...gente]) { c.desliga(); await c.liga(base, s.codigo); }
    await assentar();
    assert.equal(tv.v.leitor, antes.leitor); assert.equal(tv.v.vez, antes.vez);
    assert.deepEqual(tv.v.carta, antes.carta);
    assert.equal(de(antes.leitor).v.secreto.resposta, resposta);
    for (const c of [tv, ...gente.filter((c) => c.id !== antes.leitor)]) assert.ok(c.mensagens.every((m) => !m.v.secreto && !m.v.resposta));
    assert.ok(!proc.saida.includes(s.segredo) && !proc.saida.includes('RESPOSTA'), 'log sem segredo');
    for (const c of [tv, ...gente]) c.desliga();
  } finally { await mata(proc); }
});

test('subdomínio próprio: pelo nome do host, / e /tv viram o Adivinha Aí!; sem isso nada muda', async () => {
  const p = await porta();
  const proc = await liga({ ADIVINHA_HOST: 'jogo.exemplo', ADIVINHA_BARALHO: BARALHO, DADOS_DIR: pastaNova() }, p);
  const pede = (host, path) => new Promise((ok) => get({ port: p, path, headers: { host } }, (r) => {
    let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => ok(s));
  }));
  try {
    assert.match(await pede('jogo.exemplo', '/'), /<title>Adivinha Aí!/);
    assert.match(await pede('jogo.exemplo', '/tv'), /<title>Adivinha Aí!/);
    assert.doesNotMatch(await pede('outro.exemplo', '/'), /<title>Adivinha Aí!/);
  } finally { await mata(proc); }
});
