// Narradora, com áudio falso: o relógio espera a leitura e nenhum áudio sai antes da hora.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { nomeDaVoz, FIXAS } from '../servidor/vozes.mjs';
import { VALORES } from '../servidor/regras.mjs';
import { sobe, monta, assentar, dorme, pastaNova, certa, cartas, confere } from './apoio.mjs';

// cada fala falsa tem tamanho e conteúdo próprios, para se saber qual veio
const falas = new Map();
function pastaDeVozes() {
  const pasta = pastaNova();
  let n = 0;
  for (const c of cartas) for (const t of [...c.dicas.map((d) => d.t), c.resposta]) {
    const dados = Buffer.alloc(20000 + (n++ % 7) * 1000, n % 251);
    dados.writeUInt32BE(n, 0);
    const nome = nomeDaVoz(c.id, t);
    falas.set(nome, dados);
    writeFileSync(join(pasta, nome), dados);
  }
  return pasta;
}
const msFixa = (n) => Math.ceil(statSync(join(FIXAS, n + '.mp3')).size / 5);
const carta = (v) => cartas.find((c) => v.carta.dicas.some((t) => c.dicas.some((d) => d.t === t)));
const arquivo = (v) => nomeDaVoz(carta(v).id, v.carta.dicas.at(-1));
const msDica = (v) => msFixa(`dica-${v.carta.k}`) + VALORES.pausaLeitura + falas.get(arquivo(v)).length / 5 + VALORES.folgaLeitura;

async function baixa(srv, url, cabecalhos) {
  const r = await fetch(srv.base + url, { headers: cabecalhos });
  return { status: r.status, cab: r.headers, dados: Buffer.from(await r.arrayBuffer()) };
}
const passa = async (srv, ms) => { srv.tempo.avanca(ms); await assentar(); };
const atePrazo = (srv, mesa) => passa(srv, mesa.tv.v.restante + VALORES.folga + 100);
async function partida(n = 3, { som = true, vozes = pastaDeVozes(), config, srv } = {}) {
  srv ||= await sobe({ vozes });
  const mesa = await monta(srv, n);
  if (som) await mesa.tv.faz('som', { ligado: true });
  if (config) await mesa.tv.faz('config', config);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  const tema = mesa.tv.v;
  await passa(srv, mesa.tv.v.restante + 10);
  assert.equal(mesa.tv.v.fase, 'dica');
  return { srv, mesa, vozes, tema };
}

test('o relógio só começa depois da leitura, e só a TV recebe o áudio', async () => {
  const srv = await sobe({ vozes: pastaDeVozes() });
  const mesa = await monta(srv, 3);
  assert.equal(mesa.tv.v.temVoz, true);
  await mesa.tv.faz('som', { ligado: true });
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  assert.equal(mesa.tv.v.voz, undefined, 'nada de áudio secreto no tema');
  await passa(srv, mesa.tv.v.restante + 10);
  const v = mesa.tv.v;
  assert.equal(v.fase, 'dica');
  assert.equal(v.tempo, VALORES.dica);
  assert.ok(Math.abs(v.restante - (VALORES.dica + msDica(v))) <= 30, `${v.restante}`);
  assert.equal(mesa.gente[0].v.restante, v.restante);
  assert.match(v.voz.dica, /^\/adivinha\/api\/voz\?codigo=[A-Z]{4}&t=[A-Za-z0-9_-]{24}$/);
  assert.ok(!v.voz.dica.includes(arquivo(v).slice(0, 20)) && !v.voz.dica.includes(carta(v).id));
  assert.equal(v.voz.resposta, undefined);
  for (const c of mesa.gente) assert.ok(!c.bruto.includes('api/voz'), 'celular sem endereço de voz');

  const r = await baixa(srv, v.voz.dica);
  assert.equal(r.status, 200);
  assert.ok(r.dados.equals(falas.get(arquivo(v))), 'é o áudio da dica aberta');
  assert.equal(r.cab.get('content-type'), 'audio/mpeg');
  assert.equal(r.cab.get('cache-control'), 'no-store');
  assert.equal(r.cab.get('content-disposition'), null); assert.equal(r.cab.get('etag'), null);
  const pedaco = await baixa(srv, v.voz.dica, { range: 'bytes=10-19' });
  assert.equal(pedaco.status, 206); assert.ok(pedaco.dados.equals(r.dados.subarray(10, 20)));
  await srv.desce();
});

test('endereço inventado, de outra sala e de carta passada não entregam nada', async () => {
  const vozes = pastaDeVozes();
  const a = await partida(3, { vozes });
  const { srv, mesa } = a;
  const b = await partida(3, { vozes, srv });
  const url = mesa.tv.v.voz.dica, ficha = new URL(url, 'http://x').searchParams.get('t'), outra = b.mesa.codigo;
  assert.equal((await baixa(srv, url)).status, 200);
  for (const ruim of [
    `/adivinha/api/voz?codigo=${outra}&t=${ficha}`,
    `/adivinha/api/voz?codigo=${mesa.codigo}&t=${'x'.repeat(24)}`,
    `/adivinha/api/voz?codigo=${mesa.codigo}`,
    `/adivinha/api/voz?codigo=${mesa.codigo}&t=r`,
    `/adivinha/api/voz?codigo=${mesa.codigo}&t=..%2F..%2Fcartas.json`,
    `/adivinha/api/voz?codigo=${mesa.codigo}&t=${arquivo(mesa.tv.v)}`,
    '/adivinha/api/voz',
  ]) assert.ok([404, 429].includes((await baixa(srv, ruim)).status), ruim);
  assert.ok([404, 405, 429].includes((await baixa(srv, '/adivinha/api/voz/' + arquivo(mesa.tv.v))).status));

  // todos respondem durante a leitura: segue como sempre
  const primeira = carta(mesa.tv.v);
  for (const c of mesa.gente) await c.faz('palpite', { texto: certa(mesa.tv.v).toLowerCase() });
  assert.equal(mesa.tv.v.fase, 'portas');
  assert.equal(mesa.tv.v.voz, undefined);
  await atePrazo(srv, mesa);
  assert.equal(mesa.tv.v.fase, 'revelada');
  const resposta = mesa.tv.v.voz.resposta;
  assert.ok((await baixa(srv, resposta)).dados.equals(falas.get(nomeDaVoz(primeira.id, primeira.resposta))));
  for (let i = 0; i < 20 && mesa.tv.v.cartas < 2; i++) await passa(srv, 13_000);
  assert.equal(mesa.tv.v.cartas, 2);
  assert.equal((await baixa(srv, url)).status, 404, 'a dica da carta passada não sai mais');
  assert.equal((await baixa(srv, resposta)).status, 404);
  await srv.desce();
});

test('sem som na TV, narradora desligada ou sem pasta: tudo como antes', async () => {
  for (const opcoes of [{ som: false }, { config: { narradora: false } }, { vozes: join(pastaNova(), 'nao-existe') }]) {
    const { srv, mesa, tema } = await partida(3, opcoes);
    assert.ok(tema.restante <= VALORES.tema + VALORES.temaEspecial);
    assert.ok(mesa.tv.v.restante <= VALORES.dica);
    assert.equal(mesa.tv.v.voz, undefined);
    assert.ok(!mesa.tv.bruto.includes('api/voz'));
    await srv.desce();
  }
});

test('falta o áudio de uma dica: aquela não é lida', async () => {
  const vozes = pastaDeVozes();
  for (const c of cartas) for (const d of c.dicas) rmSync(join(vozes, nomeDaVoz(c.id, d.t)));
  const { srv, mesa } = await partida(3, { vozes });
  assert.ok(mesa.tv.v.restante <= VALORES.dica);
  assert.equal(mesa.tv.v.voz, undefined);
  await srv.desce();
});

test('o áudio que some depois de anunciado dá 404 sem derrubar nada', async () => {
  const { srv, mesa, vozes } = await partida();
  rmSync(join(vozes, arquivo(mesa.tv.v)));
  assert.equal((await baixa(srv, mesa.tv.v.voz.dica)).status, 404);
  await atePrazo(srv, mesa);
  assert.equal(mesa.tv.v.carta.k, 2);
  await srv.desce();
});

test('pausa: leitura cortada recomeça inteira; depois dela o relógio segue de onde parou', async () => {
  const { srv, mesa } = await partida(2);
  await atePrazo(srv, mesa); // dica 2, leitura do começo
  const cheia = mesa.tv.v.restante, b = mesa.gente[1];
  assert.ok(cheia > VALORES.dica);
  const cai = async () => { b.desliga(); await dorme(30); await passa(srv, 4_100); assert.equal(mesa.tv.v.fase, 'pausada'); assert.equal(mesa.tv.v.voz, undefined); };
  await cai(); // 4,1 s de espera da queda: a leitura ainda não tinha acabado
  await passa(srv, 60_000);
  await b.liga(srv.base, mesa.codigo);
  assert.equal(mesa.tv.v.fase, 'dica'); assert.equal(mesa.tv.v.restante, cheia);
  await passa(srv, cheia - VALORES.dica + 10_000); // leu e passaram 10 s
  await cai();
  await b.liga(srv.base, mesa.codigo);
  assert.ok(Math.abs(mesa.tv.v.restante - (VALORES.dica - 14_000)) <= 50, `${mesa.tv.v.restante}`);
  await srv.desce();
});

test('reinício no meio da leitura e TV que cai', async () => {
  let { srv, mesa, vozes } = await partida();
  const cheia = mesa.tv.v.restante, { dadosDir, tempo } = srv, velho = mesa.tv.v.voz.dica;
  await srv.desce();
  srv = await sobe({ dadosDir, tempo, vozes });
  await mesa.tv.liga(srv.base, mesa.codigo);
  assert.equal(mesa.tv.v.fase, 'pausada');
  await mesa.tv.faz('som', { ligado: true });
  for (const c of mesa.gente) { c.desliga(); await c.liga(srv.base, mesa.codigo); }
  assert.equal(mesa.tv.v.fase, 'dica'); assert.equal(mesa.tv.v.restante, cheia);
  assert.notEqual(mesa.tv.v.voz.dica.split('t=')[1], velho.split('t=')[1], 'endereço novo depois de reiniciar');
  assert.equal((await baixa(srv, mesa.tv.v.voz.dica)).status, 200);

  // a TV some: passado o intervalo de graça, ninguém mais espera leitura
  mesa.tv.desliga(); await dorme(30);
  await passa(srv, 4_100);
  await passa(srv, mesa.gente[0].v.restante + VALORES.folga + 100);
  assert.equal(mesa.gente[0].v.carta.k, 2);
  assert.ok(mesa.gente[0].v.restante <= VALORES.dica);
  await srv.desce();
});

test('o celular não diz à TV se o som funciona', async () => {
  const srv = await sobe({ vozes: pastaDeVozes() });
  const mesa = await monta(srv, 2);
  assert.equal((await mesa.gente[0].faz('som', { ligado: true })).status, 400);
  assert.equal(mesa.tv.v.tvSom, false);
  await srv.desce();
});

test('relâmpago, última chance e dez dicas: o tempo certo em cada uma, até o pódio', async () => {
  const { srv, mesa } = await partida(3, { config: { duracao: 'longa' } });
  let relampago = 0, chance = 0, dez = 0, visto = '';
  for (let i = 0; mesa.tv.v.fase !== 'podio' && i < 2000; i++) {
    const v = mesa.tv.v;
    if (v.fase === 'dica' && visto !== v.faseId) {
      visto = v.faseId;
      const rapida = v.carta.especial === 'rapida';
      assert.equal(v.tempo, rapida ? VALORES.dicaRapida : VALORES.dica);
      const fixa = msFixa(v.carta.k >= 10 ? 'dica-ultima' : `dica-${v.carta.k}`);
      const espera = v.tempo + (v.carta.ultima ? VALORES.falaChance : 0) + fixa + VALORES.pausaLeitura + falas.get(arquivo(v)).length / 5 + VALORES.folgaLeitura;
      assert.ok(Math.abs(v.restante - espera) <= 30, `dica ${v.carta.k}: ${v.restante} x ${espera}`);
      if (rapida) relampago++;
      if (v.carta.ultima) chance++;
      if (v.carta.k === 10) dez++;
      // na última chance ninguém acerta; antes disso, de vez em quando alguém acerta
      if (!v.carta.ultima && v.carta.k === 1 + (v.cartas % 9) && v.cartas % 3) await mesa.de(v.faltam[0]).faz('palpite', { texto: certa(v) });
      else await atePrazo(srv, mesa);
    } else await passa(srv, (v.restante ?? 1000) + 1_300);
  }
  assert.equal(mesa.tv.v.fase, 'podio');
  assert.ok(chance && dez && relampago, `última chance ${chance}, décima ${dez}, relâmpago ${relampago}`);
  assert.equal(mesa.tv.v.voz, undefined);
  // o segredo, mensagem por mensagem, da partida inteira
  confere(mesa, assert);
  for (const c of mesa.gente) assert.ok(!c.bruto.includes('api/voz'), 'celular sem endereço de voz');
  for (const m of mesa.tv.mensagens) {
    if (m.v.voz?.resposta) assert.ok(m.v.resposta, 'áudio da resposta só depois de revelada');
    if (m.v.voz?.dica) assert.equal(m.v.fase, 'dica');
  }
  await srv.desce();
});
