// Partidas inteiras pela rede, segredo, quedas, reinício e abuso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { abrirBanco } from '../servidor/banco.mjs';
import { sobe, monta, jogador, ate, confere, posta, assentar, dorme, pastaNova, Cliente, cartas } from './apoio.mjs';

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
  const jogada = jogador(mesa, srv, 9);
  await ate(jogada, mesa, (v) => v.fase === 'contagem' && v.carta.abertas.length >= 2);
  const antes = mesa.tv.v;

  // um aparelho sai e volta
  const fora = mesa.gente.find((c) => c.id !== antes.leitor && c.id !== antes.vez);
  fora.desliga(); await dorme(30); await fora.liga(srv.base, mesa.codigo);
  assert.equal(fora.v.faseId, mesa.tv.v.faseId); assert.equal(fora.v.secreto, undefined);
  // a TV recarrega e volta igual
  mesa.tv.desliga(); await dorme(30); await mesa.tv.liga(srv.base, mesa.codigo);
  assert.deepEqual(mesa.tv.v.carta, antes.carta); assert.equal(mesa.tv.v.fase, 'contagem');

  // o servidor reinicia no meio da carta, na mesma pasta de dados
  const falta = mesa.tv.v.restante, { dadosDir, tempo } = srv;
  await srv.desce();
  srv = await sobe({ dadosDir, tempo });
  await mesa.tv.liga(srv.base, mesa.codigo);
  assert.equal(mesa.tv.v.fase, 'pausada'); assert.deepEqual(mesa.tv.v.carta, antes.carta);
  for (const c of mesa.gente) { c.desliga(); await c.liga(srv.base, mesa.codigo); }
  assert.equal(mesa.tv.v.fase, 'contagem'); assert.ok(Math.abs(mesa.tv.v.restante - falta) <= 1500);
  assert.ok(mesa.de(antes.leitor).v.secreto.resposta.startsWith('RESPOSTA-SECRETA'));
  await ate(jogada, mesa, (v) => v.cartas > antes.cartas + 2 || v.fase === 'podio');
  confere(mesa, assert);
  await srv.desce();
});

test('só o código da sala não faz ninguém passar por quem lê nem pela TV', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 3);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  const { leitor, vez } = mesa.tv.v, codigo = mesa.codigo;
  const intruso = (await posta(srv.base, 'entrar', { codigo, nome: 'Intruso' })).json;
  const i = new Cliente('intruso'); i.segredo = intruso.segredo; await i.liga(srv.base, codigo);
  for (const segredo of [undefined, '', leitor, vez, 'x'.repeat(24)]) {
    const r = await posta(srv.base, 'acao', { codigo, segredo, tipo: 'abrir', fase: mesa.tv.v.faseId, quem: leitor });
    assert.equal(r.status, 404);
    assert.equal((await fetch(`${srv.base}/adivinha/api/eventos?codigo=${codigo}&segredo=${segredo}`)).status, 404);
  }
  // "quem" no corpo é ignorado: vale o dono do segredo
  await mesa.de(vez).faz('escolher', { numero: 1 });
  const falso = await i.faz('abrir', { quem: leitor });
  assert.equal(falso.json.erro, 'nao_e_voce');
  assert.equal(mesa.tv.v.fase, 'leitura');
  assert.equal((await mesa.tv.faz('abrir')).status, 400);
  assert.equal((await mesa.tv.faz('entrar', { nome: 'x' })).status, 400);
  assert.equal((await i.faz('conexao', { ligado: false })).status, 400);
  // entrar de novo com o próprio segredo devolve a mesma vaga; com id alheio, cria outra
  const volta = (await posta(srv.base, 'entrar', { codigo, nome: 'Outro nome', segredo: i.segredo })).json;
  assert.equal(volta.id, intruso.id);
  assert.equal(i.v.secreto, undefined);
  confere({ todos: [mesa.tv, ...mesa.gente, i], gente: mesa.gente }, assert);
  await srv.desce();
});

test('quedas: pessoa da vez passa a vez; quem lê descarta a carta sem mostrar a resposta', async () => {
  const srv = await sobe();
  const mesa = await monta(srv, 4);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  const { vez, leitor } = mesa.tv.v;

  mesa.de(vez).desliga(); await dorme(30);
  srv.tempo.avanca(3000); await assentar();
  assert.equal(mesa.tv.v.vez, vez, 'uma piscada não passa a vez');
  srv.tempo.avanca(1500); await assentar();
  assert.notEqual(mesa.tv.v.vez, vez);

  mesa.de(leitor).desliga(); await dorme(30);
  srv.tempo.avanca(4500); await assentar();
  assert.equal(mesa.tv.v.fase, 'pausada'); assert.equal(mesa.tv.v.pausa, 'leitor');
  srv.tempo.avanca(20_000); await assentar();
  assert.equal(mesa.tv.v.fase, 'fim_carta'); assert.equal(mesa.tv.v.descartada, true); assert.equal(mesa.tv.v.resposta, undefined);
  srv.tempo.avanca(6000); await assentar();
  assert.notEqual(mesa.tv.v.leitor, leitor); assert.equal(mesa.tv.v.fase, 'escolha');
  for (const c of mesa.todos) assert.ok(c.mensagens.every((m) => !m.v.resposta));
  await srv.desce();
});

test('tempo pela rede: 10 s, alarme, 2 s de tolerância, dois toques na ficha e pedido repetido', async () => {
  let srv = await sobe();
  const mesa = await monta(srv, 5);
  await mesa.tv.faz('comecar');
  await mesa.tv.faz('pular');
  const jogada = jogador(mesa, srv, 4, { guardaFicha: true });
  await ate(jogada, mesa, (v) => v.fase === 'contagem');

  // dá uma ficha a todos direto no banco, com o servidor desligado
  const { dadosDir, tempo } = srv;
  await srv.desce();
  const banco = abrirBanco(dadosDir), [sala] = banco.salas();
  for (const j of Object.values(sala.dados.estado.jogadores)) j.fichas = 1;
  banco.salvar({ codigo: sala.codigo, dados: sala.dados, mexida: sala.mexida, familia: sala.dados.familia });
  banco.fechar();
  srv = await sobe({ dadosDir, tempo });
  for (const c of mesa.todos) { c.desliga(); await c.liga(srv.base, mesa.codigo); }
  assert.equal(mesa.tv.v.fase, 'contagem');
  const com = mesa.gente.filter((c) => c.v.podeFicha);
  const fase = mesa.tv.v.faseId;
  const [a, b] = await Promise.all(com.slice(0, 2).map((c) => posta(srv.base, 'acao', { codigo: mesa.codigo, segredo: c.segredo, tipo: 'ficha', fase })));
  await assentar();
  assert.deepEqual([a.json.ok, b.json.erro].filter(Boolean).length + [b.json.ok, a.json.erro].filter(Boolean).length, 2);
  assert.equal(mesa.tv.v.fase, 'ficha');
  const leitor = mesa.de(mesa.tv.v.leitor);
  await leitor.faz('errou');
  assert.equal(mesa.tv.v.fase, 'contagem');

  const pedido = { id: 'unico', fase: mesa.tv.v.faseId };
  assert.deepEqual((await leitor.faz('errou', pedido)).json, { ok: true });
  const depois = mesa.tv.v.faseId;
  assert.deepEqual((await leitor.faz('errou', pedido)).json, { ok: true });
  assert.equal(mesa.tv.v.faseId, depois, 'o repetido não vale de novo');
  assert.equal((await leitor.faz('errou', { fase: pedido.fase })).json.erro, 'atrasado');

  await ate(jogada, mesa, (v) => v.fase === 'contagem', 20000);
  srv.tempo.avanca(mesa.tv.v.restante + 1); await assentar();
  assert.equal(mesa.tv.v.fase, 'tolerancia');
  assert.ok(mesa.tv.mensagens.at(-1).avisos.some((x) => x.tipo === 'alarme'));
  srv.tempo.avanca(2001); await assentar();
  assert.notEqual(mesa.tv.v.fase, 'tolerancia');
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
  for (const extra of [{ tipo: '__proto__' }, { tipo: 'toString' }, { tipo: 'escolher', numero: 'um' }, { tipo: 'alvo', alvo: '__proto__' }, { tipo: 'config', faixas: 'x', duracao: 'constructor' }]) {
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
  const vista = primeira.de(primeira.tv.v.leitor).v.secreto.resposta;
  const respostas = [];
  for (let i = 0; i < 5; i++) {
    srv.tempo.avanca(60_000);
    const s = (await posta(srv.base, 'sala', { familia: primeira.tv.familia })).json;
    const tv = new Cliente('tv'); tv.segredo = s.segredo; await tv.liga(srv.base, s.codigo);
    const gente = [];
    for (let k = 0; k < 2; k++) {
      const c = new Cliente('k' + k); const r = (await posta(srv.base, 'entrar', { codigo: s.codigo, nome: 'N' + k })).json;
      c.segredo = r.segredo; c.id = r.id; await c.liga(srv.base, s.codigo); gente.push(c);
    }
    await tv.faz('comecar');
    await tv.faz('pular');
    respostas.push(gente.find((c) => c.id === tv.v.leitor).v.secreto.resposta);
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
  const vez = mesa.de(mesa.tv.v.vez);
  assert.deepEqual((await vez.faz('sair')).json, { ok: true });
  assert.equal(mesa.tv.v.jogadores.length, 3); assert.notEqual(mesa.tv.v.vez, vez.id);
  assert.equal((await vez.faz('escolher', { numero: 1 })).status, 404);
  await mesa.de(mesa.tv.v.vez).faz('escolher', { numero: 1 });
  assert.equal(mesa.tv.v.fase, 'leitura');
  await srv.desce();
});

test('limite de salas: a vazia mais antiga dá lugar', async () => {
  const srv = await sobe();
  const primeira = (await posta(srv.base, 'sala', {})).json;
  for (let i = 0; i < 205; i++) { srv.tempo.avanca(6000); assert.equal((await posta(srv.base, 'sala', {})).status, 200); }
  assert.equal((await posta(srv.base, 'entrar', { codigo: primeira.codigo, nome: 'a' })).status, 404);
  await srv.desce();
});
