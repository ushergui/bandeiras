// Regras puras: eventos, surpresas, tempo, fim de partida. node --test adivinha/teste/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VALORES, SURPRESAS, CASAS, novoEstado, aplicar, tique, visao, montaTabuleiro, restaurar } from '../servidor/regras.mjs';
import { criarSalas } from '../servidor/salas.mjs';

const baralho = JSON.parse(readFileSync(new URL('./baralho-falso.json', import.meta.url), 'utf8'));
const zero = () => 0;
function semente(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// uma partida montada na mão: p0 lê, p1 é a vez; a carta tem os eventos nos números 16 a 20
function mesa(n = 4, extra = {}) {
  const m = { agora: 1000, sorteio: extra.sorteio || semente(7), avisos: [] };
  let e = novoEstado();
  const manda = (c) => {
    const r = aplicar(e, c, m.agora, m.sorteio, baralho);
    e = r.estado; m.avisos.push(...r.avisos);
    return r;
  };
  for (let i = 0; i < n; i++) { manda({ tipo: 'entrar', quem: 'p' + i, nome: 'P' + i }); manda({ tipo: 'conexao', quem: 'p' + i, ligado: true }); }
  assert.equal(manda({ tipo: 'comecar', quem: 'tv' }).erro, undefined);
  assert.equal(manda({ tipo: 'pular', quem: 'tv', fase: e.faseId }).erro, undefined);
  e.leitor = 'p0'; e.ultimoLeitor = 'p0'; e.vez = 'p1'; e.roda = e.ordem.slice(); e.ultimaVez = null;
  e.tabuleiro = { fim: 100, casas: {}, saidas: [8, 16, 24, 92] };
  e.carta.itens = [...Array.from({ length: 15 }, (_, i) => ({ dica: i })), ...['trocar', 'voltar', 'avancar', 'perder', 'palpite'].map((ev) => ({ evento: ev }))];
  // não usar Object.assign para isto: ele copiaria o valor, e não o acesso
  Object.defineProperty(m, 'e', { get: () => e, set: (v) => { e = v; } });
  Object.assign(m, {
    j: (id) => e.jogadores[id],
    pede: (tipo, quem, mais = {}) => manda({ tipo, quem, fase: e.faseId, ...mais }),
    ok(tipo, quem, mais) { const r = this.pede(tipo, quem, mais); assert.equal(r.erro, undefined, `${tipo} de ${quem} na fase ${e.fase}: ${r.erro}`); return r; },
    passa(ms) { m.agora += ms; const r = tique(e, m.agora, m.sorteio, baralho); e = r.estado; m.avisos.push(...r.avisos); },
    cmd: manda,
    // escolhe o número e abre
    abre(numero) { this.ok('escolher', e.vez, { numero }); this.ok('abrir', e.leitor); },
    acerta() { this.ok('acertou', e.leitor); this.ok('confirmar', e.leitor); },
    liga: (id, ligado) => manda({ tipo: 'conexao', quem: id, ligado }),
  });
  return m;
}
const EV = { trocar: 16, voltar: 17, avancar: 18, perder: 19, palpite: 20 };
const pos = (m) => m.e.ordem.map((id) => m.j(id).pos);
const poe = (m, ...p) => p.forEach((v, i) => { m.j('p' + i).pos = v; });

// ───────── eventos ─────────
test('troca: quem está em primeiro só troca com quem está atrás', () => {
  const m = mesa(); poe(m, 5, 30, 30, 10); m.abre(EV.trocar);
  assert.equal(m.e.fase, 'alvo');
  assert.deepEqual(m.e.pendencia.opcoes, ['p0', 'p3']);
  assert.equal(m.pede('alvo', 'p1', { alvo: 'p2' }).erro, 'alvo');
  m.ok('alvo', 'p1', { alvo: 'p0' });
  assert.deepEqual(pos(m), [30, 5, 30, 10]);
});
test('troca: em último escolhe qualquer um de outra casa, inclusive quem lê', () => {
  const m = mesa(); poe(m, 50, 0, 0, 20); m.abre(EV.trocar);
  assert.deepEqual(m.e.pendencia.opcoes, ['p0', 'p3']);
  m.ok('alvo', 'p1', { alvo: 'p0' });
  assert.deepEqual(pos(m), [0, 50, 0, 20]);
});
test('troca: todos na mesma casa (inclusive casa 0) não faz nada e avisa', () => {
  const m = mesa(); m.abre(EV.trocar);
  assert.ok(m.avisos.some((a) => a.motivo === 'troca_mesma_casa'));
  assert.deepEqual(pos(m), [0, 0, 0, 0]);
  assert.equal(m.e.fase, 'escolha', 'sem dica na mesa não há palpite: passa a vez');
});
test('troca: sem escolha em 10 s o servidor sorteia', () => {
  const m = mesa(); poe(m, 40, 3, 7, 9); m.abre(EV.trocar); m.passa(VALORES.alvo);
  assert.ok(m.avisos.some((a) => a.tipo === 'alvo' && a.sorteado));
  assert.notEqual(m.j('p1').pos, 3);
});
test('troca: passaporte do alvo segura e é gasto; o do próprio não livra', () => {
  const m = mesa(); poe(m, 40, 10, 0, 0); m.j('p0').protegido = true; m.j('p1').protegido = true; m.abre(EV.trocar);
  m.ok('alvo', 'p1', { alvo: 'p0' });
  assert.deepEqual(pos(m).slice(0, 2), [40, 10]);
  assert.equal(m.j('p0').protegido, false);
  assert.equal(m.j('p1').protegido, true);
});
test('voltar 5: escolhe outra pessoa, para na casa 0, chegada também volta', () => {
  const m = mesa(); poe(m, 103, 10, 3, 0); m.abre(EV.voltar);
  assert.deepEqual(m.e.pendencia.opcoes, ['p0', 'p2', 'p3']);
  m.ok('alvo', 'p1', { alvo: 'p2' });
  assert.equal(m.j('p2').pos, 0);
  const n = mesa(); poe(n, 103, 10, 3, 0); n.abre(EV.voltar); n.ok('alvo', 'p1', { alvo: 'p0' });
  assert.equal(n.j('p0').pos, 98);
});
test('voltar 5: passaporte segura', () => {
  const m = mesa(); poe(m, 20, 10, 9, 0); m.j('p2').protegido = true; m.abre(EV.voltar); m.ok('alvo', 'p1', { alvo: 'p2' });
  assert.equal(m.j('p2').pos, 9); assert.equal(m.j('p2').protegido, false);
});
test('avance 3: anda, pode passar da chegada e não puxa surpresa', () => {
  const m = mesa(); m.e.tabuleiro.casas[3] = { tipo: 'mala', vista: false }; m.abre(EV.avancar);
  assert.equal(m.j('p1').pos, 3); assert.equal(m.e.tabuleiro.casas[3].vista, false);
  const n = mesa(); n.j('p1').pos = 99; n.abre(EV.avancar); assert.equal(n.j('p1').pos, 102);
});
test('perca a vez: passa sem janela de palpite, mesmo com dica na mesa', () => {
  const m = mesa(); m.abre(1); m.ok('errou', 'p0'); assert.equal(m.e.vez, 'p2');
  m.abre(EV.perder);
  assert.equal(m.e.fase, 'escolha'); assert.equal(m.e.vez, 'p3');
});
test('palpite a qualquer hora: ficha, no máximo 2', () => {
  const m = mesa(); m.j('p1').fichas = 2; m.abre(EV.palpite); assert.equal(m.j('p1').fichas, 2);
  const n = mesa(); n.abre(EV.palpite); assert.equal(n.j('p1').fichas, 1);
});
test('com 2 pessoas o evento vira dois palpites na vez', () => {
  const m = mesa(2); m.abre(1); m.ok('errou', 'p0');
  m.abre(EV.palpite);
  assert.equal(m.j('p1').fichas, 0); assert.equal(m.e.palpites, 2); assert.equal(m.e.fase, 'contagem');
  m.ok('errou', 'p0'); assert.equal(m.e.fase, 'contagem', 'sobrou um palpite');
  m.ok('errou', 'p0'); assert.equal(m.e.fase, 'escolha');
});

// ───────── surpresas ─────────
// p1 abre uma dica e acerta: anda 20; p0 (lê) anda 1
function cai(tipo, antes, { n = 4, protegidos = [] } = {}) {
  const m = mesa(n); poe(m, ...antes);
  for (const id of protegidos) m.j(id).protegido = true;
  m.abre(1);
  m.e.tabuleiro.casas[m.j('p1').pos + 20] = { tipo, vista: false };
  m.acerta();
  assert.equal(m.e.fase, 'revelada');
  m.passa(VALORES.revelada);
  return m;
}
test('mais um palpite: ficha; com 2 pessoas avança 2', () => {
  assert.equal(cai('palpite', [0, 0, 0, 0]).j('p1').fichas, 1);
  const m = cai('palpite', [0, 0], { n: 2 }); assert.equal(m.j('p1').pos, 22); assert.equal(m.j('p1').fichas, 0);
});
test('carona: os dois andam 3; sem escolha, sorteia', () => {
  const m = cai('carona', [0, 0, 0, 0]); assert.equal(m.e.fase, 'alvo');
  m.ok('alvo', 'p1', { alvo: 'p3' });
  assert.deepEqual(pos(m), [1, 23, 0, 3]);
  const n = cai('carona', [0, 0], { n: 2 }); n.passa(VALORES.alvo); assert.deepEqual(pos(n), [4, 23]);
});
test('mala perdida: volta 4; passaporte não livra da própria casa', () => {
  const m = cai('mala', [0, 0, 0, 0], { protegidos: ['p1'] });
  assert.equal(m.j('p1').pos, 16); assert.equal(m.j('p1').protegido, true);
});
test('vento a favor: quem está em último anda 5, empatados andam todos', () => {
  const m = cai('vento', [0, 0, 7, 7]); assert.deepEqual(pos(m), [6, 20, 7, 7]); // último é p0, com 1
  const n = cai('vento', [6, 0, 2, 2]); assert.deepEqual(pos(n), [7, 20, 7, 7]);
  const d = cai('vento', [30, 0], { n: 2 }); assert.deepEqual(pos(d), [31, 25], 'quem parou na casa pode ser o último');
});
test('ímã: puxa a mais perto; puxar para trás respeita o passaporte', () => {
  const m = cai('ima', [0, 0, 26, 60]); assert.equal(m.j('p2').pos, 20);
  const n = cai('ima', [0, 0, 26, 60], { protegidos: ['p2'] });
  assert.equal(n.j('p2').pos, 26); assert.equal(n.j('p2').protegido, false);
  const f = cai('ima', [0, 0, 15, 60], { protegidos: ['p2'] });
  assert.equal(f.j('p2').pos, 20, 'puxar para a frente é bom: não gasta a proteção'); assert.equal(f.j('p2').protegido, true);
});
test('ímã: empate de distância sorteia um só; todos juntos não faz nada', () => {
  const m = cai('ima', [0, 0, 17, 23]); assert.equal([m.j('p2').pos, m.j('p3').pos].filter((p) => p === 20).length, 1);
  const n = cai('ima', [19, 0], { n: 2 }); assert.ok(n.avisos.some((a) => a.motivo === 'ima_sem_alvo'));
});
test('túnel: vai para a próxima saída; sem saída à frente nada acontece; não encadeia', () => {
  const m = cai('tunel', [0, 0, 0, 0]); assert.equal(m.j('p1').pos, 24);
  const n = cai('tunel', [0, 75, 0, 0]); assert.equal(n.j('p1').pos, 95); assert.ok(n.avisos.some((a) => a.motivo === 'tunel_sem_saida'));
  const k = mesa(); k.abre(1); k.e.tabuleiro.casas[20] = { tipo: 'tunel', vista: false }; k.e.tabuleiro.casas[24] = { tipo: 'mala', vista: false };
  k.acerta(); k.passa(VALORES.revelada);
  assert.equal(k.j('p1').pos, 24); assert.equal(k.e.tabuleiro.casas[24].vista, false);
});
test('passaporte: protege', () => { assert.equal(cai('passaporte', [0, 0, 0, 0]).j('p1').protegido, true); });
test('dado maluco: rola de 1 a 6, sozinho depois de 10 s', () => {
  const m = cai('dado', [0, 0, 0, 0]); assert.equal(m.e.fase, 'dado');
  assert.equal(m.pede('rolar', 'p2').erro, 'nao_e_voce');
  m.ok('rolar', 'p1'); assert.ok(m.j('p1').pos >= 21 && m.j('p1').pos <= 26);
  const n = cai('dado', [0, 0], { n: 2 }); n.passa(VALORES.alvo); assert.ok(n.j('p1').pos > 20);
});
test('dica em dobro: na próxima vez abre dois números, e só então conta', () => {
  const m = cai('dobro', [0, 0, 0, 0]); assert.equal(m.j('p1').dobro, true);
  m.j('p1').dobro = true; m.e.vez = 'p0';
  const n = mesa(); n.j('p2').dobro = true; n.abre(1); n.ok('errou', 'p0');
  assert.equal(n.e.vez, 'p2'); n.abre(2); assert.equal(n.e.fase, 'escolha'); assert.equal(n.e.vez, 'p2');
  n.abre(3); assert.equal(n.e.fase, 'contagem'); assert.equal(n.j('p2').dobro, false);
});
test('presente: 3 casas para outra pessoa, mesmo na casa 0', () => {
  const m = cai('presente', [0, 0, 0, 0]); assert.equal(m.pede('alvo', 'p1', { alvo: 'p1' }).erro, 'alvo');
  m.ok('alvo', 'p1', { alvo: 'p2' }); assert.equal(m.j('p2').pos, 3);
});
test('quem lê também pega surpresa, depois de quem acertou', () => {
  const m = mesa(); m.abre(1); m.e.tabuleiro.casas[1] = { tipo: 'mala', vista: false }; m.e.tabuleiro.casas[20] = { tipo: 'passaporte', vista: false };
  m.acerta(); m.passa(VALORES.revelada);
  assert.deepEqual(m.avisos.filter((a) => a.tipo === 'surpresa').map((a) => a.quem), ['p1', 'p0']);
  assert.equal(m.j('p0').pos, 0);
});
test('surpresa que move quem lê não dispara a casa para onde foi empurrado', () => {
  // p1 para na 20 (surpresa); quem lê para na 1 e é levado para uma casa com mala, que não pode valer
  for (const [tipo, antes, destino, resolve] of [
    ['vento', [0, 0, 7, 7], 6], ['ima', [0, 0, 60, 80], 20], ['carona', [0, 0, 0, 0], 4, 'alvo'], ['presente', [0, 0, 0, 0], 4, 'alvo'],
  ]) {
    const m = mesa(); poe(m, ...antes); m.abre(1);
    // no Ímã o destino é a própria casa do Ímã, que não pode disparar de novo
    m.e.tabuleiro.casas[destino] = { tipo: 'mala', vista: false }; m.e.tabuleiro.casas[20] = { tipo, vista: false };
    m.acerta(); m.passa(VALORES.revelada);
    if (resolve) m.ok('alvo', 'p1', { alvo: 'p0' });
    assert.equal(m.j('p0').pos, destino, tipo);
    assert.deepEqual(m.avisos.filter((a) => a.tipo === 'surpresa').map((a) => a.surpresa), [tipo], tipo);
    if (destino !== 20) assert.equal(m.e.tabuleiro.casas[destino].vista, false);
  }
});
test('quem lê parou numa surpresa e foi movido antes: vale só a casa em que parou', () => {
  const m = mesa(); m.abre(1);
  m.e.tabuleiro.casas[20] = { tipo: 'presente', vista: false };
  m.e.tabuleiro.casas[1] = { tipo: 'passaporte', vista: false }; m.e.tabuleiro.casas[4] = { tipo: 'mala', vista: false };
  m.acerta(); m.passa(VALORES.revelada); m.ok('alvo', 'p1', { alvo: 'p0' });
  assert.equal(m.j('p0').pos, 4); assert.equal(m.j('p0').protegido, true);
  assert.deepEqual(m.avisos.filter((a) => a.tipo === 'surpresa').map((a) => [a.quem, a.casa]), [['p1', 20], ['p0', 1]]);
});
test('desempate com os empatados desconectados: espera, sem gastar cartas', () => {
  const durante = () => empate(4);
  const antes = () => { const m = mesa(4); poe(m, 99, 80); m.abre(1); m.acerta(); m.passa(VALORES.revelada); return m; };
  for (const monta of [durante, antes]) {
    const m = monta(); m.liga('p0', false); m.liga('p1', false);
    if (m.e.fase !== 'pausada') m.passa(VALORES.fimCarta);
    assert.equal(m.e.fase, 'pausada'); assert.equal(m.e.pausa.motivo, 'empatados'); assert.equal(m.e.prazo - m.agora <= VALORES.finalistas, true);
    const [cartas, vistas] = [m.e.cartas, m.e.vistas.length];
    for (let i = 0; i < 10; i++) m.passa(VALORES.fimCarta);
    assert.deepEqual([m.e.cartas, m.e.vistas.length], [cartas, vistas]);
    m.liga('p1', true);
    if (m.e.fase === 'fim_carta') m.passa(VALORES.fimCarta);
    assert.equal(m.e.fase, 'escolha'); assert.equal(m.e.vez, 'p1'); assert.equal(m.e.desempate.semAcerto, 0);
  }
});
test('tabuleiro: cerca de 1 em 5 oculta, poucas visíveis, nada nas últimas 8', () => {
  for (const fim of Object.values(CASAS).flat()) {
    const t = montaTabuleiro(fim, semente(fim)), p = Object.keys(t.casas).map(Number);
    assert.ok(p.every((x) => x >= 1 && x <= fim - 8), `casa fora em ${fim}`);
    assert.equal(Object.values(t.casas).filter((c) => !c.vista).length, Math.round((fim - 8) / 5));
    assert.equal(Object.values(t.casas).filter((c) => c.vista).length, Math.round((fim - 8) / 15));
    assert.ok(Object.values(t.casas).every((c) => c.tipo in SURPRESAS));
    assert.ok(t.saidas.every((x) => x <= fim - 8));
  }
});

// ───────── tempo ─────────
test('escolha: 10 s e o servidor sorteia', () => {
  const m = mesa(); m.passa(VALORES.escolha - 1); assert.equal(m.e.fase, 'escolha'); m.passa(1); assert.equal(m.e.fase, 'leitura');
});
test('quem lê não abre: aviso faltando 15 s e abre sozinho aos 45 s', () => {
  const m = mesa(); m.ok('escolher', 'p1', { numero: 1 });
  assert.equal(visao(m.e, 'p0', baralho, m.agora).secreto.avisoEm, VALORES.abrir - VALORES.abrirAviso);
  m.passa(VALORES.abrir); assert.equal(m.e.fase, 'contagem'); assert.deepEqual(m.e.carta.abertas, [1]);
  const n = mesa(); n.ok('escolher', 'p1', { numero: EV.voltar }); n.passa(VALORES.abrir); assert.equal(n.e.fase, 'alvo', 'vale para evento');
});
test('10 s, alarme, 2 s de tolerância e a vez passa', () => {
  const m = mesa(); m.abre(1); m.passa(VALORES.contagem); assert.equal(m.e.fase, 'tolerancia'); assert.ok(m.avisos.some((a) => a.tipo === 'alarme'));
  m.passa(VALORES.tolerancia - 1); m.ok('acertou', 'p0'); m.ok('confirmar', 'p0'); assert.equal(m.j('p1').pos, 20);
  const n = mesa(); n.abre(1); n.passa(VALORES.contagem); n.passa(VALORES.tolerancia); assert.equal(n.e.vez, 'p2');
});
test('pedido que chega com o prazo vencido vale depois do prazo', () => {
  const m = mesa(); m.abre(1); m.agora += VALORES.contagem + VALORES.tolerancia + 1;
  const fase = m.e.faseId; const r = m.cmd({ tipo: 'acertou', quem: 'p0', fase });
  assert.equal(r.erro, 'atrasado');
});
test('pedido de fase anterior e pedido repetido não têm efeito duplo', () => {
  const m = mesa(); const antiga = m.e.faseId; m.ok('escolher', 'p1', { numero: 1, id: 'a' });
  const r = m.cmd({ tipo: 'escolher', quem: 'p1', numero: 1, id: 'a', fase: antiga }); assert.equal(r.repetido, true);
  assert.equal(m.cmd({ tipo: 'abrir', quem: 'p0', fase: antiga }).erro, 'atrasado');
  assert.equal(m.e.fase, 'leitura');
});
test('confirmar o acerto em 5 s, com desfazer; nada anda nem aparece antes', () => {
  const m = mesa(); m.abre(1); m.passa(4000); m.ok('acertou', 'p0');
  assert.equal(m.e.fase, 'confirmando'); assert.deepEqual(pos(m), [0, 0, 0, 0]);
  assert.equal(visao(m.e, 'p2', baralho, m.agora).resposta, undefined);
  m.ok('desfazer', 'p0'); assert.equal(m.e.fase, 'contagem'); assert.equal(m.e.prazo - m.agora, VALORES.contagem - 4000);
  m.ok('acertou', 'p0'); m.passa(VALORES.confirmarAcerto - 1); assert.equal(m.e.fase, 'confirmando'); m.passa(1); assert.equal(m.e.fase, 'revelada'); assert.equal(m.j('p1').pos, 20);
});
test('desfazer o errou e o tempo esgotado, até o próximo número abrir', () => {
  const m = mesa(); m.abre(1); m.ok('errou', 'p0'); m.ok('desfazer', 'p0'); assert.equal(m.e.fase, 'julgar'); assert.equal(m.e.vez, 'p1');
  m.ok('acertou', 'p0'); m.ok('confirmar', 'p0'); assert.equal(m.j('p1').pos, 20);
  const n = mesa(); n.j('p2').dobro = true; n.abre(1); n.passa(VALORES.contagem); n.passa(VALORES.tolerancia);
  n.ok('desfazer', 'p0'); assert.equal(n.j('p2').dobro, true); n.ok('errou', 'p0'); assert.equal(n.e.vez, 'p2'); assert.equal(n.e.restam, 2);
  n.ok('escolher', 'p2', { numero: 2 }); n.ok('abrir', 'p0'); assert.equal(n.pede('desfazer', 'p0').erro, 'nada_para_desfazer');
});
test('ficha: pausa a contagem, dá 10 s, errou perde só a ficha', () => {
  const m = mesa(); m.abre(1); m.j('p3').fichas = 1; m.passa(3000);
  m.ok('ficha', 'p3'); assert.equal(m.e.fase, 'ficha'); assert.equal(m.e.prazo - m.agora, VALORES.ficha);
  m.ok('errou', 'p0'); assert.equal(m.e.fase, 'contagem'); assert.equal(m.e.prazo - m.agora, 7000); assert.equal(m.e.vez, 'p1');
  assert.equal(m.j('p3').fichas, 0); assert.equal(m.j('p3').pos, 0);
});
test('ficha certa leva os pontos; sem dica na mesa ou na leitura não vale; quem lê não usa', () => {
  const m = mesa(); m.j('p3').fichas = 2; assert.equal(m.pede('ficha', 'p3').erro, 'ficha');
  m.ok('escolher', 'p1', { numero: 1 }); assert.equal(m.pede('ficha', 'p3').erro, 'ficha'); m.ok('abrir', 'p0');
  m.j('p0').fichas = 1; assert.equal(m.pede('ficha', 'p0').erro, 'ficha');
  m.ok('ficha', 'p3'); m.acerta(); assert.equal(m.j('p3').pos, 20); assert.equal(m.j('p1').pos, 0);
});
test('dois toques na ficha: vale o primeiro', () => {
  const m = mesa(); m.abre(1); m.j('p2').fichas = 1; m.j('p3').fichas = 1; const fase = m.e.faseId;
  assert.equal(m.cmd({ tipo: 'ficha', quem: 'p3', fase }).erro, undefined);
  assert.equal(m.cmd({ tipo: 'ficha', quem: 'p2', fase }).erro, 'atrasado');
  assert.equal(m.e.juiz.quem, 'p3'); assert.equal(m.j('p2').fichas, 1);
});
test('os 20 abertos sem acerto: confirma, quem lê anda 5', () => {
  const m = mesa(); m.e.carta.abertas = Array.from({ length: 19 }, (_, i) => i + 2); m.abre(1);
  m.ok('errou', 'p0'); assert.equal(m.e.fase, 'confirmando'); m.passa(VALORES.confirmar);
  assert.equal(m.e.fase, 'revelada'); assert.equal(m.j('p0').pos, 5); assert.equal(m.e.resultado.acertou, null);
});

// ───────── quedas ─────────
test('quem lê caiu: pausa 20 s; voltando, segue de onde parou; senão descarta sem mostrar', () => {
  const m = mesa(); m.abre(1); m.passa(4000); m.liga('p0', false);
  assert.equal(m.e.fase, 'pausada'); m.passa(15000); m.liga('p0', true); assert.equal(m.e.fase, 'contagem'); assert.equal(m.e.prazo - m.agora, 6000);
  m.liga('p0', false); m.passa(VALORES.leitorCaiu);
  assert.equal(m.e.fase, 'fim_carta'); assert.equal(visao(m.e, 'p1', baralho, m.agora).resposta, undefined);
  m.passa(VALORES.fimCarta); assert.equal(m.e.fase, 'escolha'); assert.equal(m.e.leitor, 'p1');
});
test('pessoa da vez caiu: passa a vez; quem escolhia alvo caiu: sorteia; quem usou ficha caiu: segue', () => {
  const m = mesa(); m.liga('p1', false); assert.equal(m.e.vez, 'p2');
  const n = mesa(); poe(n, 9, 1, 2, 3); n.abre(EV.voltar); n.liga('p1', false); assert.ok(n.avisos.some((a) => a.tipo === 'alvo' && a.sorteado));
  const k = mesa(); k.abre(1); k.j('p3').fichas = 1; k.ok('ficha', 'p3'); k.liga('p3', false); assert.equal(k.e.fase, 'contagem');
});
test('uma pessoa só: pausa sem prazo e volta', () => {
  const m = mesa(2); m.abre(1); m.liga('p1', false); assert.equal(m.e.fase, 'pausada'); assert.equal(m.e.prazo, null);
  m.passa(3600_000); assert.equal(m.e.fase, 'pausada'); m.liga('p1', true); assert.equal(m.e.fase, 'contagem');
});
test('entrar no meio: espera a próxima carta e começa com quem está em último', () => {
  const m = mesa(); poe(m, 12, 9, 30, 14); m.cmd({ tipo: 'entrar', quem: 'p9', nome: 'Nova' }); m.liga('p9', true);
  assert.equal(m.j('p9').espera, true); m.abre(1); m.acerta(); m.passa(VALORES.revelada); m.passa(VALORES.fimCarta);
  assert.equal(m.j('p9').espera, false); assert.equal(m.j('p9').pos, Math.min(...[13, 29, 30, 14]));
});
test('sair no meio: quem lê descarta, quem está na vez passa; depois do resultado nada se perde', () => {
  const m = mesa(); m.ok('sair', 'p1'); assert.equal(m.e.vez, 'p2'); m.ok('sair', 'p0'); assert.equal(m.e.fase, 'fim_carta');
  const n = mesa(); n.abre(1); n.acerta(); n.ok('sair', 'p0'); n.passa(VALORES.revelada); n.passa(VALORES.fimCarta);
  assert.equal(n.e.fase, 'escolha'); assert.equal(n.e.leitor, 'p1');
});
test('reinício no meio da carta: todos caídos, pausa, e o tempo que faltava volta', () => {
  const m = mesa(); m.abre(1); const e = restaurar(m.e, 999_000, 6000);
  assert.equal(e.fase, 'pausada'); m.e = e; m.agora = 999_000;
  for (const id of ['p1', 'p2', 'p3']) m.liga(id, true);
  assert.equal(m.e.fase, 'pausada', 'falta quem lê'); m.liga('p0', true);
  assert.equal(m.e.fase, 'contagem'); assert.equal(m.e.prazo - m.agora, 6000);
});

test('reinício: espera quem estava jogando; se não voltar em 20 s, segue sem a pessoa', () => {
  const m = mesa(); m.abre(1); m.e = restaurar(m.e, 500_000, 6000); m.agora = 500_000;
  m.liga('p2', true); m.liga('p3', true); assert.equal(m.e.fase, 'pausada'); assert.equal(m.e.pausa.motivo, 'volta');
  m.liga('p0', true); assert.equal(m.e.fase, 'pausada', 'falta a pessoa da vez'); assert.equal(m.e.vez, 'p1');
  m.passa(VALORES.leitorCaiu); assert.equal(m.e.fase, 'escolha'); assert.equal(m.e.vez, 'p2');
  const n = mesa(); n.abre(1); n.e = restaurar(n.e, 500_000, 6000); n.agora = 500_000;
  n.liga('p2', true); n.liga('p3', true); n.passa(VALORES.leitorCaiu); assert.equal(n.e.fase, 'fim_carta');
});

test('tabuleiros têm no mínimo 30 casas', () => {
  for (const [nome, casas] of Object.entries(CASAS)) assert.ok(casas.every((c) => c >= 30), nome);
});

test('explicação: antes da 1ª carta, sem prazo correndo por baixo; pode pular, e vence sozinha', () => {
  const nova = () => {
    let e = novoEstado(); const s = semente(3); let agora = 1000;
    const manda = (c) => { const r = aplicar(e, c, agora, s, baralho); e = r.estado; return r; };
    for (const id of ['a', 'b', 'c']) { manda({ tipo: 'entrar', quem: id, nome: id }); manda({ tipo: 'conexao', quem: id, ligado: true }); }
    manda({ tipo: 'comecar', quem: 'tv' });
    return { manda, get e() { return e; }, passa(ms) { agora += ms; e = tique(e, agora, s, baralho).estado; }, agora: () => agora, s };
  };
  const m = nova();
  assert.equal(m.e.fase, 'explica'); assert.equal(m.e.carta, null); assert.equal(m.e.cartas, 0);
  assert.equal(visao(m.e, 'a', baralho, m.agora()).secreto, undefined);
  assert.equal(m.manda({ tipo: 'pular', quem: 'x', fase: m.e.faseId }).erro, 'quem');
  assert.equal(m.manda({ tipo: 'pular', quem: 'a', fase: m.e.faseId - 1 }).erro, 'atrasado');
  m.passa(VALORES.explica);
  assert.equal(m.e.fase, 'escolha'); assert.equal(m.e.cartas, 1); assert.equal(m.e.prazo - m.agora(), VALORES.escolha);
  const n = nova(); n.manda({ tipo: 'pular', quem: 'b', fase: n.e.faseId }); assert.equal(n.e.fase, 'escolha');
  const q = nova(); q.manda({ tipo: 'conexao', quem: 'a', ligado: false }); q.manda({ tipo: 'conexao', quem: 'b', ligado: false });
  assert.equal(q.e.fase, 'pausada'); q.passa(60_000); assert.equal(q.e.cartas, 0);
  q.manda({ tipo: 'conexao', quem: 'a', ligado: true }); assert.equal(q.e.fase, 'explica');
});
test('cada andada vem nos avisos, na ordem, para as telas animarem', () => {
  const m = mesa(); m.abre(1); m.e.tabuleiro.casas[20] = { tipo: 'mala', vista: false }; m.avisos.length = 0;
  m.acerta(); m.passa(VALORES.revelada);
  assert.deepEqual(m.avisos.filter((a) => a.tipo === 'anda'), [
    { tipo: 'anda', causa: 'pontos', passos: [{ id: 'p0', de: 0, ate: 1 }, { id: 'p1', de: 0, ate: 20 }] },
    { tipo: 'anda', causa: 'mala', passos: [{ id: 'p1', de: 20, ate: 16 }] },
  ]);
});

test('o fim da carta dura mais quando há surpresas para mostrar', () => {
  const sem = mesa(); sem.abre(1); sem.acerta(); sem.passa(VALORES.revelada);
  assert.equal(sem.e.prazo - sem.agora, VALORES.fimCarta);
  const com = mesa(); com.abre(1);
  com.e.tabuleiro.casas[20] = { tipo: 'mala', vista: false }; com.e.tabuleiro.casas[1] = { tipo: 'passaporte', vista: false };
  com.acerta(); com.passa(VALORES.revelada);
  assert.equal(com.e.fase, 'fim_carta'); assert.equal(com.e.prazo - com.agora, VALORES.fimCarta + 2 * VALORES.porSurpresa);
});

test('a tela sabe quanto vale acertar agora', () => {
  const m = mesa(); const vale = () => visao(m.e, 'tv', baralho, m.agora).carta.vale;
  assert.equal(vale(), null);
  m.abre(1); assert.equal(vale(), VALORES.pontosBase - 1);
  m.acerta(); assert.equal(vale(), null);
});

// ───────── fim de partida ─────────
function fecha(m) { m.passa(VALORES.revelada); m.passa(VALORES.fimCarta); }
test('vence quem passa da chegada no fim da carta; dois passando, quem foi mais longe', () => {
  const m = mesa(); poe(m, 99, 90, 0, 0); m.abre(1); m.acerta(); fecha(m);
  assert.equal(m.e.fase, 'podio'); assert.deepEqual(m.e.vencedores, ['p1']);
});
function empate(n) {
  const m = mesa(n); poe(m, 99, 80); m.abre(1); m.acerta(); fecha(m);
  assert.ok(m.e.desempate, 'devia desempatar'); return m;
}
test('empate: alguém de fora lê sem pontos, só os empatados palpitam e o primeiro que acerta vence', () => {
  const m = empate(4);
  assert.ok(['p2', 'p3'].includes(m.e.leitor)); assert.equal(m.e.carta.itens.length, 15); assert.ok(m.e.carta.itens.every((i) => i.dica !== undefined));
  assert.ok(['p0', 'p1'].includes(m.e.vez)); const vez = m.e.vez, antes = pos(m);
  m.abre(1); m.acerta(); assert.deepEqual(pos(m), antes); fecha(m);
  assert.equal(m.e.fase, 'podio'); assert.deepEqual(m.e.vencedores, [vez]);
});
test('empate com alguém de fora: 3 cartas sem acerto dividem a vitória', () => {
  const m = empate(4);
  for (let i = 0; i < 3; i++) {
    assert.equal(m.e.fase, 'escolha'); m.e.carta.abertas = Array.from({ length: 14 }, (_, k) => k + 2);
    m.abre(1); m.ok('errou', m.e.leitor); m.ok('confirmar', m.e.leitor); fecha(m);
  }
  assert.equal(m.e.fase, 'podio'); assert.deepEqual(m.e.vencedores.sort(), ['p0', 'p1']);
});
test('empate entre todos (2 pessoas): um lê e valem 21-n e n; sem acerto, ninguém vence por ter lido', () => {
  const m = empate(2); const leitor = m.e.leitor, vez = m.e.vez, antes = m.j(vez).pos;
  m.abre(1); m.acerta(); assert.equal(m.j(vez).pos, antes + 20); fecha(m); assert.deepEqual(m.e.vencedores, [vez]);
  assert.notEqual(vez, leitor);
  const n = empate(2); const l = n.e.leitor; n.e.carta.abertas = Array.from({ length: 14 }, (_, k) => k + 2); n.abre(1);
  n.ok('errou', l); n.ok('confirmar', l); fecha(n);
  assert.equal(n.e.fase, 'escolha'); assert.notEqual(n.e.leitor, l, 'outra pessoa lê');
});

// ───────── sala ─────────
test('não começa sozinho nem se ninguém quer ler; quem marcou "não leio" não lê', () => {
  let e = novoEstado();
  const m = (c) => { const r = aplicar(e, c, 1, zero, baralho); e = r.estado; return r; };
  m({ tipo: 'entrar', quem: 'a', nome: 'A' }); m({ tipo: 'conexao', quem: 'a', ligado: true });
  assert.equal(m({ tipo: 'comecar', quem: 'a' }).erro, 'precisa_de_duas_pessoas');
  m({ tipo: 'entrar', quem: 'b', nome: 'B' }); m({ tipo: 'conexao', quem: 'b', ligado: true });
  m({ tipo: 'nao_leio', quem: 'a', valor: true }); m({ tipo: 'nao_leio', quem: 'b', valor: true });
  assert.equal(m({ tipo: 'comecar', quem: 'a' }).erro, 'ninguem_quer_ler');
  m({ tipo: 'nao_leio', quem: 'b', valor: false }); m({ tipo: 'comecar', quem: 'a' }); m({ tipo: 'pular', quem: 'a', fase: e.faseId });
  assert.equal(e.leitor, 'b'); assert.equal(e.vez, 'a');
});
test('cartas não repetem até acabarem, e respeitam a faixa', () => {
  let e = novoEstado({ faixas: ['8a10'] }); const s = semente(3); let agora = 1;
  const m = (c) => { const r = aplicar(e, c, agora, s, baralho); e = r.estado; };
  for (const q of ['a', 'b']) { m({ tipo: 'entrar', quem: q, nome: q }); m({ tipo: 'conexao', quem: q, ligado: true }); }
  m({ tipo: 'comecar', quem: 'a' }); m({ tipo: 'pular', quem: 'a', fase: e.faseId });
  const vistas = [e.carta.id];
  for (let i = 0; i < 400 && vistas.length < 3; i++) {
    agora = e.prazo; const antes = e.cartas; e = tique(e, agora, s, baralho).estado;
    if (e.cartas > antes) vistas.push(e.carta.id);
  }
  assert.equal(new Set(vistas.slice(0, 2)).size, 2); assert.ok(vistas.every((id) => ['falsa-2', 'falsa-6'].includes(id)));
});
test('partidas ao acaso terminam sem estado impossível', () => {
  for (let semeia = 1; semeia <= 60; semeia++) {
    const s = semente(semeia), n = 2 + (semeia % 11); let e = novoEstado({ duracao: 'rapida' }); let agora = 1;
    const m = (c) => { const r = aplicar(e, c, agora, s, baralho); e = r.estado; return r; };
    for (let i = 0; i < n; i++) { m({ tipo: 'entrar', quem: 'p' + i, nome: 'P' }); m({ tipo: 'conexao', quem: 'p' + i, ligado: true }); }
    m({ tipo: 'comecar', quem: 'tv' }); m({ tipo: 'pular', quem: 'tv', fase: e.faseId });
    let passos = 0;
    while (e.fase !== 'podio') {
      assert.ok(++passos < 8000, `partida ${semeia} não termina (fase ${e.fase})`);
      agora += 200 + s() * 3000;
      const q = 'p' + Math.floor(s() * n), tipos = ['escolher', 'abrir', 'acertou', 'errou', 'errou', 'confirmar', 'desfazer', 'alvo', 'rolar', 'ficha', 'conexao'];
      const tipo = tipos[Math.floor(s() * tipos.length)];
      const quem = ['abrir', 'acertou', 'errou', 'confirmar', 'desfazer'].includes(tipo) && e.leitor ? e.leitor : tipo === 'escolher' ? e.vez : ['alvo', 'rolar'].includes(tipo) && e.pendencia ? e.pendencia.quem : q;
      if (tipo === 'conexao') m({ tipo, quem, ligado: s() < 0.7 });
      else m({ tipo, quem, fase: e.faseId, numero: 1 + Math.floor(s() * 20), alvo: 'p' + Math.floor(s() * n) });
      if (e.fase === 'pausada' && e.prazo == null) for (let i = 0; i < n; i++) m({ tipo: 'conexao', quem: 'p' + i, ligado: true });
      if (e.prazo != null) assert.ok(e.prazo > agora - 1, 'prazo parado no passado');
      for (const j of Object.values(e.jogadores)) assert.ok(Number.isInteger(j.pos) && j.pos >= 0 && j.fichas >= 0 && j.fichas <= 2);
      if (e.carta) assert.equal(new Set(e.carta.abertas).size, e.carta.abertas.length);
    }
    assert.ok(e.vencedores.length >= 1);
  }
});

// ───────── tarefa 5: defeitos ─────────
test('dupla: uma pessoa sai e outra entra, a partida volta sozinha', () => {
  for (const sai of ['p0', 'p1']) { // quem lê e quem está na vez
    const m = mesa(2); m.abre(1); m.ok('sair', sai);
    assert.equal(m.e.fase, 'pausada');
    m.cmd({ tipo: 'entrar', quem: 'p9', nome: 'Nova' }); m.liga('p9', true);
    assert.equal(m.j('p9').espera, false);
    for (let i = 0; i < 3 && m.e.fase !== 'escolha'; i++) m.passa(m.e.prazo - m.agora);
    assert.equal(m.e.fase, 'escolha', sai);
  }
  // quem estava esperando a próxima carta também destrava
  const n = mesa(2); n.cmd({ tipo: 'entrar', quem: 'p9', nome: 'Nova' }); n.liga('p9', true);
  assert.equal(n.j('p9').espera, true); n.liga('p1', false); assert.equal(n.j('p9').espera, false); assert.notEqual(n.e.fase, 'pausada');
});
test('desempate: se os empatados saem de vez, vence quem estiver mais longe entre os que ficaram', () => {
  const m = empate(4); m.ok('sair', 'p0'); m.ok('sair', 'p1');
  assert.equal(m.e.fase, 'podio');
  const max = Math.max(m.j('p2').pos, m.j('p3').pos);
  assert.deepEqual(m.e.vencedores, ['p2', 'p3'].filter((id) => m.j(id).pos === max));
});
test('desempate: finalistas que não voltam não prendem a sala', () => {
  const m = empate(4); m.liga('p0', false); m.liga('p1', false); assert.equal(m.e.pausa.motivo, 'empatados');
  m.passa(VALORES.finalistas); assert.equal(m.e.fase, 'podio'); assert.deepEqual(m.e.vencedores.sort(), ['p0', 'p1']);
});
test('fantasma: quem está desligado ao começar espera religar, e não conta como último', () => {
  let e = novoEstado(); const s = semente(5);
  const m = (c) => { const r = aplicar(e, c, 1000, s, baralho); e = r.estado; return r; };
  for (const q of ['a', 'b', 'c']) { m({ tipo: 'entrar', quem: q, nome: q }); m({ tipo: 'conexao', quem: q, ligado: q !== 'c' }); }
  m({ tipo: 'comecar', quem: 'tv' });
  assert.equal(e.jogadores.c.espera, true); assert.equal(e.jogadores.a.espera, false);
  assert.equal(e.tabuleiro.fim, CASAS.normal[2]);
  m({ tipo: 'pular', quem: 'tv', fase: e.faseId });
  assert.equal(e.jogadores.c.espera, true, 'segue esperando enquanto desligado');
  const n = mesa(); poe(n, 30, 20, 25, 2); n.liga('p3', false); n.cmd({ tipo: 'entrar', quem: 'p9', nome: 'Nova' }); n.liga('p9', true);
  n.abre(1); n.acerta(); n.passa(VALORES.revelada); n.passa(VALORES.fimCarta);
  assert.equal(n.j('p9').pos, 25, 'o último ligado tem 25');
});
test('troca do líder com quem está atrás não gasta o passaporte à toa', () => {
  const m = mesa(); poe(m, 10, 40, 0, 0); m.j('p0').protegido = true; m.abre(EV.trocar);
  m.ok('alvo', 'p1', { alvo: 'p0' });
  assert.deepEqual(pos(m).slice(0, 2), [40, 10]); assert.equal(m.j('p0').protegido, true);
});
test('sair na confirmação não apaga o acerto', () => {
  for (const sai of ['p1', 'p0', 'p2']) { // a pessoa da vez, quem lê, outra
    const m = mesa(); m.j('p3').fichas = 1; m.abre(1); m.ok('ficha', 'p3'); m.ok('acertou', 'p0');
    m.ok('sair', sai);
    assert.equal(m.e.resultado?.acertou, 'p3', sai); assert.equal(m.j('p3').pos, 20, sai);
  }
});
test('o último sai e volta: não ganha casas com isso', () => {
  const m = mesa(); poe(m, 30, 20, 25, 2); m.ok('sair', 'p3');
  m.cmd({ tipo: 'entrar', quem: 'p9', nome: 'Outro nome', antes: 'p3' }); m.liga('p9', true);
  m.abre(1); m.acerta(); m.passa(VALORES.revelada); m.passa(VALORES.fimCarta);
  assert.equal(m.j('p9').pos, 2);
});
const novaCarta = (m) => { m.abre(1); m.acerta(); m.passa(VALORES.revelada); m.passa(VALORES.fimCarta); };
test('homônimo não herda a casa de quem saiu', () => {
  const m = mesa(); poe(m, 30, 20, 25, 2); m.ok('sair', 'p3');
  m.cmd({ tipo: 'entrar', quem: 'p9', nome: 'P3' }); m.liga('p9', true);
  novaCarta(m);
  assert.equal(m.j('p9').pos, 25); // a casa do último, como qualquer pessoa nova
});
test('sair duas vezes vale o lugar de agora, e sair esperando não apaga o limite', () => {
  const m = mesa(); poe(m, 30, 20, 25, 2); m.ok('sair', 'p3');
  m.cmd({ tipo: 'entrar', quem: 'p8', nome: 'A', antes: 'p3' }); m.liga('p8', true);
  m.ok('sair', 'p8'); // ainda nem jogou
  m.cmd({ tipo: 'entrar', quem: 'p9', nome: 'A', antes: 'p8' }); m.liga('p9', true);
  novaCarta(m); assert.equal(m.j('p9').pos, 2);
  m.j('p9').pos = 22; m.ok('sair', 'p9');
  m.cmd({ tipo: 'entrar', quem: 'p7', nome: 'A', antes: 'p9' }); assert.equal(m.j('p7').teto, 22);
});
test('a pessoa da vez cai durante a leitura: o número abre e vale, depois a vez passa', () => {
  const m = mesa(); m.ok('escolher', 'p1', { numero: EV.avancar }); m.liga('p1', false);
  assert.ok(m.e.carta.abertas.includes(EV.avancar)); assert.equal(m.j('p1').pos, VALORES.avanceEvento); assert.equal(m.e.vez, 'p2');
  for (const ev of [EV.voltar, EV.trocar]) {
    const n = mesa(); poe(n, 9, 1, 2, 3); n.ok('escolher', 'p1', { numero: ev }); n.liga('p1', false);
    assert.ok(n.avisos.some((a) => a.tipo === 'alvo' && a.sorteado), 'escolha sorteada');
    assert.equal(n.e.fase, 'escolha'); assert.equal(n.e.vez, 'p2');
  }
});
test('desempate com todos jogando: 3 cartas sem acerto dividem a vitória', () => {
  const m = empate(2);
  for (let i = 0; i < 3; i++) {
    m.e.carta.abertas = Array.from({ length: 14 }, (_, k) => k + 2);
    m.abre(1); m.ok('errou', m.e.leitor); m.ok('confirmar', m.e.leitor); fecha(m);
  }
  assert.equal(m.e.fase, 'podio'); assert.deepEqual(m.e.vencedores.sort(), ['p0', 'p1']);
});
test('carta final sem acerto não dá casas a quem leu', () => {
  const m = empate(2); const antes = pos(m);
  m.e.carta.abertas = Array.from({ length: 14 }, (_, k) => k + 2); m.abre(1); m.ok('errou', m.e.leitor); m.ok('confirmar', m.e.leitor);
  assert.deepEqual(pos(m), antes); assert.equal(m.e.resultado.pontosLeitor, 0);
});

// ───────── tarefa 5: regras ─────────
test('quem acerta anda pelo menos 5; quem lê, no máximo 10', () => {
  const m = mesa(); m.e.carta.abertas = Array.from({ length: 18 }, (_, i) => i + 2); m.abre(1);
  assert.equal(visao(m.e, 'tv', baralho, m.agora).carta.vale, VALORES.acertoMinimo);
  m.acerta(); assert.equal(m.j('p1').pos, 5); assert.equal(m.j('p0').pos, 10);
});
test('a vez continua de onde parou na carta nova', () => {
  const m = mesa(); m.abre(1); m.ok('errou', 'p0'); m.abre(2); m.acerta(); // jogaram p1 e p2
  m.passa(VALORES.revelada); m.passa(VALORES.fimCarta);
  assert.equal(m.e.leitor, 'p1'); assert.equal(m.e.vez, 'p3');
  // se a última pessoa que jogou sai, segue de quem estava antes dela
  const n = mesa(); n.abre(1); n.ok('errou', 'p0'); n.abre(2); n.acerta(); n.ok('sair', 'p2');
  n.passa(VALORES.revelada); n.passa(VALORES.fimCarta); assert.equal(n.e.vez, 'p3');
});
test('a ordem da roda é embaralhada a cada partida, e a da sala não muda', () => {
  const rodas = new Set();
  for (let k = 0; k < 40; k++) {
    let e = novoEstado(); const s = semente(k + 1);
    const m = (c) => { e = aplicar(e, c, 1000, s, baralho).estado; };
    for (const q of ['a', 'b', 'c', 'd']) { m({ tipo: 'entrar', quem: q, nome: q }); m({ tipo: 'conexao', quem: q, ligado: true }); }
    m({ tipo: 'comecar', quem: 'tv' });
    assert.deepEqual(e.ordem, ['a', 'b', 'c', 'd']); rodas.add(e.roda.join(''));
  }
  assert.ok(rodas.size > 10);
});

// ───────── tarefa 5: telas ─────────
test('desfazer o errou continua valendo na leitura e na ficha, até o número abrir', () => {
  const m = mesa(); m.abre(1); m.ok('errou', 'p0'); m.ok('escolher', 'p2', { numero: 2 });
  assert.equal(visao(m.e, 'p0', baralho, m.agora).secreto.podeDesfazer, true);
  m.ok('desfazer', 'p0'); assert.equal(m.e.fase, 'julgar'); assert.equal(m.e.vez, 'p1'); assert.equal(m.e.carta.lendo, null);
  m.ok('acertou', 'p0'); m.ok('confirmar', 'p0'); assert.equal(m.j('p1').pos, 20); assert.ok(!m.e.carta.abertas.includes(2));
  const n = mesa(); n.j('p3').fichas = 1; n.abre(1); n.ok('errou', 'p0'); n.ok('escolher', 'p2', { numero: 2 }); n.ok('abrir', 'p0');
  assert.equal(n.pede('desfazer', 'p0').erro, 'nada_para_desfazer');
  const f = mesa(); f.j('p3').fichas = 1; f.abre(1); f.abre; f.ok('errou', 'p0'); f.ok('escolher', 'p2', { numero: 2 }); f.ok('abrir', 'p0');
  f.ok('errou', 'p0'); f.ok('ficha', 'p3'); f.ok('desfazer', 'p0');
  assert.equal(f.j('p3').fichas, 1, 'a ficha volta'); assert.equal(f.e.vez, 'p2'); assert.equal(f.e.fase, 'julgar');
});
test('evento sem dica na mesa avisa que a vez passa', () => {
  const m = mesa(); m.abre(EV.palpite);
  assert.ok(m.avisos.some((a) => a.motivo === 'sem_dica')); assert.equal(m.e.vez, 'p2');
});
test('quem espera sabe quantas pessoas faltam para a sua vez', () => {
  const m = mesa(); const faltam = (id) => visao(m.e, id, baralho, m.agora).faltam;
  assert.equal(faltam('p1'), null); assert.equal(faltam('p2'), 1); assert.equal(faltam('p3'), 2); assert.equal(faltam('p0'), null);
});
test('só quem lê recebe a resposta e as aceitas', () => {
  const m = mesa(); m.abre(1);
  const c = baralho.find((x) => x.id === m.e.carta.id);
  c.aceitas = ['apelido-secreto'];
  for (const q of ['tv', 'p1', 'p2', 'p3']) {
    const t = JSON.stringify(visao(m.e, q, baralho, m.agora));
    assert.ok(!t.includes('apelido-secreto') && !t.includes(c.resposta), q);
  }
  assert.deepEqual(visao(m.e, 'p0', baralho, m.agora).secreto.aceitas, ['apelido-secreto']);
});

// ───────── quem sai e volta, pela sala ─────────
test('a sala reconhece o aparelho que saiu pelo segredo antigo, que não vale para mais nada', () => {
  const banco = { salvar() {}, vistas: () => [], salas: () => [], apagar() {} };
  const salas = criarSalas({ banco, baralho, agendar: () => 0, cancelar() {} });
  const sala = salas.acha(salas.nova('').codigo);
  const gente = ['A', 'B', 'C'].map((nome) => salas.entrar(sala, { nome }));
  for (const g of gente) sala.estado.jogadores[g.id].conectado = true;
  salas.acao(sala, 'tv', { tipo: 'comecar' });
  sala.estado.jogadores[gente[2].id].pos = 3;
  salas.acao(sala, gente[2].id, { tipo: 'sair' });
  assert.equal(salas.quemE(sala, gente[2].segredo), null);
  const volta = salas.entrar(sala, { nome: 'D', antigo: gente[2].segredo });
  assert.equal(sala.estado.jogadores[volta.id].teto, 3);
  salas.fechar();
});
