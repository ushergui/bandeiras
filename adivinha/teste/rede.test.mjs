// Partidas inteiras pela rede, segredo, quedas, reinício e abuso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { abrirBanco } from '../servidor/banco.mjs';
import { sobe, monta, jogador, ate, confere, certa, posta, assentar, dorme, pastaNova, Cliente, cartas } from './apoio.mjs';

for (const n of [2, 4, 12]) {
  test(`partida inteira com ${n} pessoas, até o pódio, sem vazar segredo`, async () => {
    const srv = await sobe();
    const mesa = await monta(srv, n);
    await mesa.tv.faz('config', { duracao: 'rapida' });
    assert.deepEqual((await mesa.tv.faz('comecar')).json, { ok: true });
    await mesa.tv.faz('pular');
    await ate(jogador(mesa, srv, n), mesa, (v) => v.fase === 'podio');
    assert.ok(mesa.tv.v.vencedores.length >= 1);
    for (const c of mesa.todos) assert.equal(c.v.fase, 'podio');
    confere(mesa, assert);
    // jogar de novo volta à sala com as mesmas pessoas
    await mesa.tv.faz('sala_de_novo');
    assert.equal(mesa.tv.v.fase, 'sala'); assert.equal(mesa.tv.v.jogadores.length, n);
    await srv.desce();
  });
}

test('segredo na reconexão e depois de reiniciar o servidor', async () => {
  let srv = await sobe();
  const mesa = await monta(srv, 4);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  const jogada = jogador(mesa, srv, 9, { sabe: 0.03 });
  await ate(jogada, mesa, (v) => v.fase === 'dica' && v.carta.k >= 2);
  const [a, b] = mesa.gente.filter((c) => mesa.tv.v.faltam.includes(c.id));
  await a.faz('palpite', { texto: 'meu chute' });
  const antes = mesa.tv.v;
  assert.equal(a.v.meu.texto, 'meu chute'); assert.equal(b.v.meu.texto, null);
  assert.ok(!mesa.tv.bruto.includes('meu chute') && !b.bruto.includes('meu chute'));

  // um aparelho recarrega e ainda vê o próprio palpite; a TV volta igual
  a.desliga(); await dorme(30); await a.liga(srv.base, mesa.codigo);
  assert.equal(a.v.meu.texto, 'meu chute');
  mesa.tv.desliga(); await dorme(30); await mesa.tv.liga(srv.base, mesa.codigo);
  assert.deepEqual(mesa.tv.v.carta, antes.carta);

  // o servidor reinicia no meio da dica, na mesma pasta de dados
  const falta = mesa.tv.v.restante, { dadosDir, tempo } = srv;
  await srv.desce();
  srv = await sobe({ dadosDir, tempo });
  await mesa.tv.liga(srv.base, mesa.codigo);
  assert.equal(mesa.tv.v.fase, 'pausada'); assert.deepEqual(mesa.tv.v.carta, antes.carta);
  for (const c of mesa.gente) { c.desliga(); await c.liga(srv.base, mesa.codigo); }
  assert.equal(mesa.tv.v.fase, 'dica'); assert.ok(Math.abs(mesa.tv.v.restante - falta) <= 1500);
  assert.equal(a.v.meu.texto, 'meu chute', 'o palpite sobrevive ao reinício');
  await ate(jogada, mesa, (v) => v.cartas > antes.cartas + 2 || v.fase === 'podio');
  confere(mesa, assert);
  await srv.desce();
});

test('só o código da sala não faz ninguém passar por outra pessoa nem pela TV', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 3);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  srv.tempo.avanca(12_000); await assentar();
  assert.equal(mesa.tv.v.fase, 'dica');
  const codigo = mesa.codigo, alvo = mesa.gente[0];
  const intruso = (await posta(srv.base, 'entrar', { codigo, nome: 'Intruso' })).json;
  const i = new Cliente('intruso'); i.segredo = intruso.segredo; await i.liga(srv.base, codigo);
  for (const segredo of [undefined, '', alvo.id, 'x'.repeat(24)]) {
    const r = await posta(srv.base, 'acao', { codigo, segredo, tipo: 'passar', fase: mesa.tv.v.faseId, quem: alvo.id });
    assert.equal(r.status, 404);
    assert.equal((await fetch(`${srv.base}/adivinha/api/eventos?codigo=${codigo}&segredo=${segredo}`)).status, 404);
  }
  // "quem" no corpo é ignorado: vale o dono do segredo, e quem entrou no meio espera a próxima carta
  assert.equal((await i.faz('passar', { quem: alvo.id })).json.erro, 'nao_e_voce');
  assert.ok(mesa.tv.v.faltam.includes(alvo.id));
  assert.equal((await mesa.tv.faz('palpite', { texto: 'oi' })).status, 400);
  assert.equal((await mesa.tv.faz('entrar', { nome: 'x' })).status, 400);
  assert.equal((await i.faz('conexao', { ligado: false })).status, 400);
  const volta = (await posta(srv.base, 'entrar', { codigo, nome: 'Outro nome', segredo: i.segredo })).json;
  assert.equal(volta.id, intruso.id);
  confere({ todos: [mesa.tv, ...mesa.gente, i] }, assert);
  await srv.desce();
});

test('quem cai não segura os outros; pedido repetido não vale duas vezes', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 4);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  srv.tempo.avanca(12_000); await assentar();
  const [a, b, c, d] = mesa.gente, fase = mesa.tv.v.faseId;
  const pedido = { id: 'unico', fase, texto: 'chute' };
  assert.deepEqual((await a.faz('palpite', pedido)).json, { ok: true });
  assert.deepEqual((await a.faz('palpite', pedido)).json, { ok: true });
  assert.equal((await a.faz('palpite', { texto: 'outro' })).json.erro, 'ja_respondeu');
  await b.faz('passar'); await c.faz('passar');
  assert.equal(mesa.tv.v.fase, 'dica');
  d.desliga(); await dorme(30);
  srv.tempo.avanca(3000); await assentar();
  assert.equal(mesa.tv.v.fase, 'dica', 'uma piscada da internet espera');
  srv.tempo.avanca(1500); await assentar();
  assert.equal(mesa.tv.v.fase, 'portas');
  assert.deepEqual(mesa.tv.v.portas.errados, [{ id: a.id, texto: 'chute' }]);
  assert.equal((await b.faz('passar', { fase })).json.erro, 'atrasado');
  await srv.desce();
});

test('pedidos inválidos, grandes ou em excesso não derrubam; nomes com HTML não viram código', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 2);
  const { codigo, base } = { codigo: mesa.codigo, base: srv.base };
  for (const corpo of ['', '{', 'null', '[1]', '"x"', '{"codigo":{"a":1}}', '{"__proto__":{"a":1}}']) {
    for (const rota of ['sala', 'entrar', 'acao']) {
      srv.tempo.avanca(10_000);
      const r = await posta(base, rota, corpo);
      assert.ok(r.status < 500, `${rota} ${corpo} deu ${r.status}`);
    }
  }
  const sair = { codigo, segredo: mesa.gente[0].segredo };
  for (const extra of [{ tipo: '__proto__' }, { tipo: 'toString' }, { tipo: 'palpite', texto: { a: 1 } }, { tipo: 'palpite', texto: '   ' }, { tipo: 'alvo', alvo: '__proto__' }, { tipo: 'config', faixas: 'x', duracao: 'constructor' }]) {
    srv.tempo.avanca(1000);
    assert.ok((await posta(base, 'acao', { ...sair, ...extra, fase: mesa.tv.v.faseId })).status < 500);
  }
  assert.equal((await posta(base, 'entrar', { codigo, nome: 'x'.repeat(5000) })).status, 413);
  assert.equal((await fetch(`${base}/adivinha/api/acao`)).status, 405);
  assert.equal((await fetch(`${base}/adivinha/api/nada`, { method: 'POST', body: '{}' })).status, 404);
  assert.equal((await fetch(`${base}/adivinha/outra`)).status, 404);

  srv.tempo.avanca(60_000);
  const nome = '<img src=x onerror=alert(1)>\u0000\u202e  fim';
  const r = (await posta(base, 'entrar', { codigo, nome, bicho: '"><script>' })).json;
  await assentar();
  const j = mesa.tv.v.jogadores.find((x) => x.id === r.id);
  assert.ok(!/[<>\u0000\u202e]/.test(j.nome) && [...j.nome].length <= 16); assert.equal(j.bicho, '');
  assert.match(mesa.tv.cabecalhos.get('content-type'), /^text\/event-stream/);
  assert.match(mesa.tv.cabecalhos.get('cache-control'), /no-transform/);

  // excesso: responde "devagar" e continua de pé
  const muitos = await Promise.all(Array.from({ length: 80 }, () => posta(base, 'acao', { ...sair, tipo: 'abrir', fase: 1 })));
  assert.ok(muitos.some((x) => x.status === 429));
  const salasNovas = [];
  for (let i = 0; i < 20; i++) salasNovas.push((await posta(base, 'sala', {})).status);
  assert.ok(salasNovas.includes(429));
  const chutes = [];
  for (let i = 0; i < 50; i++) chutes.push((await posta(base, 'entrar', { codigo: 'ZZZZ', nome: 'a' })).status);
  assert.ok(chutes.includes(429));
  srv.tempo.avanca(120_000);
  assert.equal((await fetch(`${base}/adivinha/api/saude`)).status, 200);
  assert.equal((await posta(base, 'entrar', { codigo, nome: 'Depois' })).status, 200);
  await srv.desce();
});

test('cartas vistas ficam com a família, mesmo em sala nova', async () => {
  const srv = await sobe();
  const primeira = await monta(srv, 2);
  await primeira.tv.faz('comecar');
  await primeira.tv.faz('pular');
  srv.tempo.avanca(12_000); await assentar();
  const vista = certa(primeira.tv.v);
  const respostas = [];
  for (let i = 0; i < 5; i++) {
    srv.tempo.avanca(45_000); // as salas de antes não chegam a abrir outra carta
    const s = (await posta(srv.base, 'sala', { familia: primeira.tv.familia })).json;
    const tv = new Cliente('tv'); tv.segredo = s.segredo; await tv.liga(srv.base, s.codigo);
    const gente = [];
    for (let k = 0; k < 2; k++) {
      const c = new Cliente('k' + k); const r = (await posta(srv.base, 'entrar', { codigo: s.codigo, nome: 'N' + k })).json;
      c.segredo = r.segredo; c.id = r.id; await c.liga(srv.base, s.codigo); gente.push(c);
    }
    await tv.faz('comecar');
    await tv.faz('pular');
    srv.tempo.avanca(12_000); await assentar();
    respostas.push(certa(tv.v));
  }
  assert.ok(!respostas.includes(vista));
  assert.equal(new Set(respostas).size, respostas.length);
  await srv.desce();
});

test('sem baralho ou com baralho ruim: aviso claro, sem trecho do arquivo no log', async () => {
  const ruim = join(pastaNova(), 'ruim.json');
  writeFileSync(ruim, '[{"resposta": "NAO-PODE-APARECER" ');
  const erros = [], original = console.error;
  console.error = (...a) => erros.push(a.join(' '));
  try {
    for (const baralho of ['', join(pastaNova(), 'nao-existe.json'), ruim]) {
      const srv = await sobe({ baralho });
      const pagina = await fetch(`${srv.base}/adivinha`);
      assert.equal(pagina.status, 503); assert.match(await pagina.text(), /ainda não está disponível/);
      const r = await posta(srv.base, 'sala', {});
      assert.equal(r.status, 503); assert.equal(r.json.erro, 'indisponivel');
      assert.ok(!r.bruto.includes('NAO-PODE'));
      await srv.desce();
    }
  } finally { console.error = original; }
  assert.ok(erros.length >= 3 && !erros.join().includes('NAO-PODE'));
  assert.ok(cartas.length > 0);
});

test('sair encerra a ligação, o segredo deixa de valer e o jogo segue', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 4);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  srv.tempo.avanca(12_000); await assentar();
  const [sai, ...ficam] = mesa.gente;
  for (const c of ficam) await c.faz('passar');
  assert.deepEqual(mesa.tv.v.faltam, [sai.id]);
  assert.deepEqual((await sai.faz('sair')).json, { ok: true });
  assert.equal(mesa.tv.v.jogadores.length, 3); assert.equal(mesa.tv.v.carta.k, 2);
  assert.equal((await sai.faz('passar')).status, 404);
  await srv.desce();
});

test('limite de salas: a vazia mais antiga dá lugar', async () => {
  const srv = await sobe();
  const primeira = (await posta(srv.base, 'sala', {})).json;
  for (let i = 0; i < 205; i++) { srv.tempo.avanca(6000); assert.equal((await posta(srv.base, 'sala', {})).status, 200); }
  assert.equal((await posta(srv.base, 'entrar', { codigo: primeira.codigo, nome: 'a' })).status, 404);
  await srv.desce();
});

test('reações: só a TV recebe, sem mexer na partida, no máximo uma a cada 0,6 s', async () => {
  const srv = await sobe(), mesa = await monta(srv, 2), [a, b] = mesa.gente;
  const chegou = () => [...mesa.tv.bruto.matchAll(/event: emote\ndata: (.+)/g)].map((m) => JSON.parse(m[1]));
  const antes = mesa.tv.mensagens.length;
  assert.equal((await a.faz('emote', { e: 3 })).status, 200);
  await a.faz('emote', { e: 4 }); await b.faz('emote', { e: 0 });
  assert.deepEqual(chegou(), [{ quem: a.id, e: 3 }, { quem: b.id, e: 0 }]);
  srv.tempo.avanca(700); await a.faz('emote', { e: 7 });
  assert.equal(chegou().length, 3);
  for (const e of [8, -1, 1.5, '1', null]) assert.equal((await b.faz('emote', { e })).status, 400);
  assert.equal((await mesa.tv.faz('emote', { e: 1 })).status, 400);
  assert.equal(mesa.tv.mensagens.length, antes);
  assert.ok(!/event: emote/.test(a.bruto + b.bruto));
  await srv.desce();
});
