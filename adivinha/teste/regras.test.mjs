// O motor, sem rede: cada regra combinada com o Guilherme tem um teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VALORES, CASAS, ESPECIAIS, FAIXAS, novoEstado, aplicar, tique, visao, montaTabuleiro, restaurar } from '../servidor/regras.mjs';

export function semente(n) { return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const baralho = Array.from({ length: 24 }, (_, i) => ({ id: 'c' + i, faixa: FAIXAS[i % 4], tipo: 'Coisa ' + (i % 5), resposta: 'Certa', dicas: Array.from({ length: 15 }, (_, d) => ({ t: `dica ${i}-${d}`, facil: d > 12 })) }));

class Mesa {
  constructor(n, { seed = 1, casas = false, especial = false } = {}) {
    this.s = semente(seed); this.agora = 1000; this.e = novoEstado(); this.avisos = [];
    this.ids = Array.from({ length: n }, (_, i) => 'p' + i);
    for (const q of this.ids) { this.faz('entrar', q, { nome: q }); this.faz('conexao', q, { ligado: true }); }
    this.faz('comecar', 'tv');
    if (!casas) this.e.tabuleiro.casas = {};
    if (!especial) this.e.ateEspecial = 1e9;
    this.faz('pular', 'tv'); this.passa();
  }
  faz(tipo, quem, mais) { const r = aplicar(this.e, { tipo, quem, fase: this.e.faseId, ...mais }, this.agora, this.s, baralho); this.e = r.estado; this.avisos = r.avisos; return r.erro; }
  passa() { this.agora = this.e.prazo; const r = tique(this.e, this.agora, this.s, baralho); this.e = r.estado; this.avisos = r.avisos; }
  // respostas: { p0: 'certo' | 'errado' }; quem não aparece passa
  dica(r = {}) {
    assert.equal(this.e.fase, 'dica');
    for (const q of this.ids) {
      if (this.e.fase !== 'dica' || !this.e.jogadores[q] || q in this.e.carta.acertos || this.e.carta.respostas[q]) continue;
      if (this.e.desempate && !this.e.desempate.empatados.includes(q)) continue;
      const erro = r[q] ? this.faz('palpite', q, { texto: r[q] === 'certo' ? 'certa' : 'banana' }) : this.faz('passar', q);
      assert.equal(erro, undefined);
    }
  }
  ate(fase) { for (let i = 0; this.e.fase !== fase; i++) { assert.ok(i < 60, 'não chegou em ' + fase); this.passa(); } }
  pos() { return this.ids.map((q) => this.e.jogadores[q]?.pos); }
}

test('todos responderam: segue na hora; ninguém arriscou: vai direto para a próxima dica', () => {
  const m = new Mesa(3);
  assert.equal(m.e.carta.k, 1);
  m.dica(); assert.equal(m.e.fase, 'dica'); assert.equal(m.e.carta.k, 2);
  m.dica({ p1: 'errado' }); assert.equal(m.e.fase, 'portas');
  assert.deepEqual(m.e.carta.rodada.errados, [{ id: 'p1', texto: 'banana' }]);
  m.passa(); assert.equal(m.e.carta.k, 3);
});
test('sem narradora, 30 segundos por dica; quem não responde passa sem custo', () => {
  const m = new Mesa(2);
  assert.equal(visao(m.e, 'tv', baralho, m.agora).restante, 30_000);
  m.faz('palpite', 'p0', { texto: 'x1' }); m.passa();
  assert.equal(m.e.fase, 'portas'); assert.deepEqual(m.e.carta.rodada.passaram, ['p1']); assert.equal(m.e.jogadores.p1.erros, 0);
});
test('1ª dica vale 10, a 10ª vale 1, e acertos juntos valem igual', () => {
  const m = new Mesa(3);
  m.dica({ p0: 'certo', p1: 'certo' }); m.passa();
  assert.equal(m.e.carta.ultima, true); m.dica(); assert.equal(m.e.fase, 'revelada');
  assert.deepEqual(m.pos(), [10, 10, 0]);
  const z = new Mesa(2);
  for (let i = 1; i < 10; i++) z.dica();
  assert.equal(z.e.carta.k, 10); z.dica({ p0: 'certo' }); assert.equal(z.e.carta.rodada.acaba, true); z.passa(); // na 10ª não há última chance
  assert.deepEqual(z.pos(), [1, 0]);
});
test('última chance: uma dica só, valendo metade arredondada para cima, sem mostrar a resposta', () => {
  const m = new Mesa(3);
  m.dica(); m.dica({ p0: 'certo' }); // valia 9
  const v = visao(m.e, 'tv', baralho, m.agora);
  assert.equal(v.fase, 'portas'); assert.equal(v.portas.chance, true); assert.equal(v.resposta, undefined); assert.ok(!JSON.stringify(v).includes('Certa'));
  m.passa(); assert.equal(m.e.carta.vale, 5);
  assert.equal(m.faz('palpite', 'p0', { texto: 'certa' }), 'nao_e_voce');
  m.dica({ p1: 'certo', p2: 'errado' }); m.passa();
  assert.equal(m.e.fase, 'revelada'); assert.deepEqual(m.pos(), [9, 5, 0]);
});
test('todos acertaram: não há última chance', () => {
  const m = new Mesa(2);
  m.dica({ p0: 'certo', p1: 'certo' }); assert.equal(m.e.carta.rodada.acaba, true); m.passa(); assert.equal(m.e.fase, 'revelada');
});
test('cada 2 erros volta 1 casa, a conta atravessa as cartas e ninguém passa do começo', () => {
  const m = new Mesa(2);
  m.e.jogadores.p1.pos = 6;
  m.dica({ p0: 'errado', p1: 'errado' }); m.passa(); m.dica({ p0: 'certo' }); m.passa(); m.dica(); // uma vez só cada
  assert.deepEqual(m.pos(), [9, 6]); assert.equal(m.e.jogadores.p1.erros, 1);
  m.ate('dica'); m.dica({ p1: 'errado' }); m.passa(); m.dica({ p0: 'certo' }); m.passa(); m.dica();
  assert.equal(m.pos()[1], 5); assert.equal(m.e.jogadores.p1.erros, 0);
  const z = new Mesa(2); z.dica({ p0: 'errado' }); z.passa(); z.dica({ p0: 'errado' }); z.ate('dica'); for (let i = z.e.carta.k; i <= 10; i++) z.dica();
  assert.equal(z.e.fase, 'revelada'); assert.equal(z.pos()[0], 0);
});
test('dez dicas: difíceis antes, as duas fáceis no fim, sem repetir, e nem sempre as mesmas', () => {
  const vistas = new Set();
  for (let seed = 1; seed < 30; seed++) {
    const m = new Mesa(2, { seed }), o = m.e.carta.ordem;
    assert.equal(o.length, 10); assert.equal(new Set(o).size, 10);
    assert.deepEqual(o.slice(8).sort((a, b) => a - b), [13, 14]);
    vistas.add(o.join());
  }
  assert.ok(vistas.size > 25);
});
test('cartas especiais: a cada 3 ou 4 cartas, ou uma vez pulada para não repetir; troca só na primeira metade', () => {
  let antes = null, saiu = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const m = new Mesa(3, { seed, especial: true }), em = [];
    for (let c = 1; c <= 14 && m.e.fase !== 'podio'; c++) {
      const x = m.e.carta.especial, lider = Math.max(...m.pos());
      if (x) { em.push(c); assert.ok(ESPECIAIS.includes(x)); if (em.length > 1 && c - em[em.length - 2] <= 4) assert.notEqual(x, antes); if (x === 'troca') assert.ok(lider > 0 && lider < m.e.tabuleiro.fim / 2); antes = x; saiu.add(x); }
      m.ate('dica'); for (let k = 0; k < 5; k++) m.dica(); m.dica({ p0: 'certo' }); m.passa(); m.dica();
      const n = m.e.cartas; for (let i = 0; m.e.cartas === n && m.e.fase !== 'podio'; i++) { assert.ok(i < 20); m.passa(); }
    }
    em.forEach((c, i) => assert.ok([3, 4, 6, 7, 8].includes(c - (em[i - 1] || 0)), em.join()));
  }
  assert.equal(saiu.size, 2);
});
test('carta em dobro vale 20 na 1ª e nunca vem duas vezes seguidas', () => {
  const m = new Mesa(2);
  m.e.ateEspecial = 1; m.e.especialAntes = null; m.dica({ p0: 'certo', p1: 'certo' }); m.e.jogadores.p0.pos = 25; m.ate('tema');
  assert.equal(m.e.carta.especial, 'dobro'); m.passa(); assert.equal(m.e.carta.vale, 20);
  const z = new Mesa(2); z.e.ateEspecial = 1; z.e.especialAntes = 'dobro'; z.e.jogadores.p0.pos = 25; z.dica({ p0: 'certo', p1: 'certo' }); z.ate('dica');
  assert.equal(z.e.carta.especial, null);
});
test('troca de lugar: escolhe alguém à frente; sem escolha, troca com o líder; passaporte protege', () => {
  const arma = () => { const m = new Mesa(3); m.e.carta.especial = 'troca'; Object.assign(m.e.jogadores.p1, { pos: 14 }); m.e.jogadores.p2.pos = 18; m.dica({ p0: 'certo' }); m.passa(); m.dica(); m.passa(); return m; };
  let m = arma(); assert.equal(m.e.fase, 'alvo'); assert.deepEqual(m.e.pendencia.opcoes, ['p1', 'p2']);
  assert.equal(m.faz('alvo', 'p1', { alvo: 'p2' }), 'nao_e_voce'); assert.equal(m.faz('alvo', 'p0', { alvo: 'p0' }), 'alvo');
  m.faz('alvo', 'p0', { alvo: 'p1' }); assert.deepEqual(m.pos(), [14, 10, 18]);
  m = arma(); m.passa(); assert.deepEqual(m.pos(), [18, 14, 10]);
  m = arma(); m.e.jogadores.p2.protegido = true; m.faz('alvo', 'p0', { alvo: 'p2' }); assert.deepEqual(m.pos(), [10, 14, 18]); assert.equal(m.e.jogadores.p2.protegido, false);
});
test('surpresas do tabuleiro', () => {
  const cai = (tipo, p1 = 4, prepara) => { const m = new Mesa(2); m.e.tabuleiro.casas = { 10: { tipo, vista: false } }; m.e.jogadores.p1.pos = p1; prepara?.(m); m.dica({ p0: 'certo' }); m.passa(); m.dica(); m.passa(); return m; };
  assert.deepEqual(cai('mala').pos(), [6, 4]);
  assert.deepEqual(cai('mala', 4, (m) => { m.e.jogadores.p0.protegido = true; }).pos(), [10, 4]);
  assert.deepEqual(cai('vento').pos(), [10, 9]);
  assert.deepEqual(cai('ima').pos(), [10, 10]);
  assert.deepEqual(cai('tunel').pos(), [16, 4]);
  const d = cai('dobro'); assert.equal(d.e.jogadores.p0.dobro, true); d.ate('dica'); d.dica({ p0: 'certo' }); d.passa(); d.dica(); assert.equal(d.pos()[0], 30);
  const c = cai('carona'); assert.equal(c.e.fase, 'alvo'); c.faz('alvo', 'p0', { alvo: 'p1' }); assert.deepEqual(c.pos(), [13, 7]);
  const p = cai('presente'); p.passa(); assert.deepEqual(p.pos(), [10, 7]);
  assert.equal(cai('passaporte').e.jogadores.p0.protegido, true);
});
test('chegou: vence quem foi mais longe; empate vai para a carta final só dos empatados', () => {
  const m = new Mesa(3), fim = m.e.tabuleiro.fim;
  m.e.jogadores.p0.pos = fim - 1; m.e.jogadores.p1.pos = fim - 2; m.dica({ p0: 'certo', p1: 'certo' }); m.passa(); m.dica(); m.ate('podio');
  assert.deepEqual(m.e.vencedores, ['p0']);
  const z = new Mesa(3); z.e.jogadores.p0.pos = z.e.jogadores.p1.pos = fim; z.ate('dica'); for (let i = 1; i <= 10; i++) z.dica();
  z.ate('dica'); assert.deepEqual(z.e.desempate.empatados, ['p0', 'p1']);
  assert.equal(z.faz('passar', 'p2'), 'nao_e_voce');
  z.dica({ p1: 'certo' }); z.ate('podio'); assert.deepEqual(z.e.vencedores, ['p1']);
});
test('desempate sem acerto: depois de 3 cartas, vitória dividida', () => {
  const m = new Mesa(2); m.e.jogadores.p0.pos = m.e.jogadores.p1.pos = 90;
  for (let c = 0; m.e.fase !== 'podio'; c++) { assert.ok(c < 6); m.ate('dica'); for (let i = 1; i <= 10; i++) m.dica(); const n = m.e.cartas; while (m.e.cartas === n && m.e.fase !== 'podio') m.passa(); }
  assert.deepEqual(m.e.vencedores, ['p0', 'p1']); assert.equal(m.e.cartas, 4);
});
test('quedas: quem caiu não segura; sozinho pausa e volta com o tempo que faltava', () => {
  const m = new Mesa(3); m.faz('passar', 'p0'); m.faz('passar', 'p1');
  m.faz('conexao', 'p2', { ligado: false }); assert.equal(m.e.carta.k, 2);
  m.agora += 10_000; m.faz('conexao', 'p1', { ligado: false }); assert.equal(m.e.pausa.motivo, 'sozinho'); assert.equal(m.e.prazo, null);
  m.agora += 500_000; m.faz('conexao', 'p1', { ligado: true }); assert.equal(m.e.fase, 'dica'); assert.equal(m.e.prazo - m.agora, 21_200);
});
test('quem chega no meio entra na próxima carta na casa do último; quem sai e volta não ganha casas', () => {
  const m = new Mesa(3); m.e.jogadores.p0.pos = 12; m.e.jogadores.p1.pos = 7; m.e.jogadores.p2.pos = 3;
  m.faz('entrar', 'novo', { nome: 'N' }); m.faz('conexao', 'novo', { ligado: true });
  m.faz('sair', 'p2'); m.faz('entrar', 'p2b', { nome: 'V', antes: 'p2' }); m.faz('conexao', 'p2b', { ligado: true });
  assert.equal(m.faz('passar', 'novo'), 'nao_e_voce');
  m.ids = ['p0', 'p1']; m.dica({ p0: 'certo', p1: 'certo' }); m.ate('dica');
  assert.equal(m.e.jogadores.novo.pos, 17); assert.equal(m.e.jogadores.p2b.pos, 3);
});
test('sair no meio de tudo não trava: alvo pendente, finalista e última pessoa que faltava', () => {
  const m = new Mesa(3); m.faz('passar', 'p0'); m.faz('passar', 'p1'); m.faz('sair', 'p2'); assert.equal(m.e.carta.k, 2);
  const a = new Mesa(3); a.e.carta.especial = 'troca'; a.e.jogadores.p1.pos = 15; a.dica({ p0: 'certo' }); a.passa(); a.dica(); a.passa(); a.faz('sair', 'p0'); assert.equal(a.e.fase, 'fim_carta');
  const d = new Mesa(3); d.e.jogadores.p0.pos = d.e.jogadores.p1.pos = 90; for (let i = 1; i <= 10; i++) d.dica(); d.ate('dica'); d.faz('sair', 'p0'); d.faz('sair', 'p1'); assert.notEqual(d.e.fase, 'dica');
});
test('nunca a mesma animação de porta duas vezes seguidas', () => {
  const m = new Mesa(2); let antes = null;
  for (let i = 1; i < 10; i++) { m.dica({ p0: 'errado' }); const c = m.e.carta.rodada.cena; if (antes) { assert.notEqual(c.erro, antes.erro); assert.notEqual(c.acerto, antes.acerto); } assert.ok(c.erro < VALORES.cenas && c.erro >= 0); antes = c; m.passa(); }
});
test('começar pede duas pessoas ligadas; sala cheia com 12; toque atrasado não vale', () => {
  let e = novoEstado(); const s = semente(1), f = (tipo, quem, x) => { const r = aplicar(e, { tipo, quem, ...x }, 0, s, baralho); e = r.estado; return r.erro; };
  f('entrar', 'a', { nome: 'a' }); f('conexao', 'a', { ligado: true }); assert.equal(f('comecar', 'tv'), 'precisa_de_duas_pessoas');
  for (let i = 1; i < 12; i++) assert.equal(f('entrar', 'x' + i, { nome: 'x' }), undefined);
  assert.equal(f('entrar', 'y', { nome: 'y' }), 'sala_cheia');
  const m = new Mesa(2); assert.equal(m.faz('passar', 'p0', { fase: 1 }), 'atrasado');
});
test('as faixas escolhidas valem, e as idades se alternam', () => {
  const m = new Mesa(2); assert.equal(new Set(baralho.map((c) => c.faixa)).size, 4);
  let e = novoEstado({ faixas: ['ate7', '8a10'] }); const s = semente(3); let t = 0;
  const f = (tipo, quem, x) => { const r = aplicar(e, { tipo, quem, fase: e.faseId, ...x }, t, s, baralho); e = r.estado; };
  for (const q of ['a', 'b']) { f('entrar', q, { nome: q }); f('conexao', q, { ligado: true }); }
  f('comecar', 'tv'); f('pular', 'tv'); let antes = null;
  for (let i = 0; i < 400 && e.fase !== 'podio' && e.cartas < 10; i++) { if (e.fase === 'tema') { const x = baralho.find((c) => c.id === e.carta.id).faixa; assert.ok(['ate7', '8a10'].includes(x)); assert.notEqual(x, antes); antes = x; } t = e.prazo; e = tique(e, t, s, baralho).estado; }
  assert.ok(m);
});
test('reinício do servidor guarda palpites e o tempo', () => {
  const m = new Mesa(2); m.faz('palpite', 'p0', { texto: 'certa' });
  const r = restaurar(JSON.parse(JSON.stringify(m.e)), 9e9, 12_000); assert.equal(r.fase, 'pausada');
  m.e = r; m.agora = 9e9; m.faz('conexao', 'p0', { ligado: true }); m.faz('conexao', 'p1', { ligado: true });
  assert.equal(m.e.fase, 'dica'); assert.equal(m.e.carta.respostas.p0.certo, true);
  m.faz('passar', 'p1'); assert.deepEqual(m.e.carta.rodada.certos, ['p0']);
});
test('tabuleiro cabe em todas as durações', () => {
  for (const l of Object.values(CASAS)) for (const fim of l) { const t = montaTabuleiro(fim, semente(fim)); for (const p of Object.keys(t.casas)) assert.ok(p > 0 && p <= fim - VALORES.casasSemSurpresa); assert.ok(t.saidas.every((x) => x < fim)); }
});

test('desistir: fora até a próxima carta, sem custo; se todos desistem, ninguém anda nem volta', () => {
  const m = new Mesa(3);
  assert.equal(m.faz('desistir', 'p0'), undefined);
  assert.equal(m.faz('palpite', 'p0', { texto: 'certa' }), 'nao_e_voce');
  assert.deepEqual(visao(m.e, 'tv', baralho, m.agora).desistiram, ['p0']);
  m.faz('passar', 'p1'); m.faz('passar', 'p2');
  assert.equal(m.e.carta.k, 2); // quem desistiu não segura a mesa
  m.e.jogadores.p1.pos = 7;
  m.faz('palpite', 'p1', { texto: 'x' }); m.faz('passar', 'p2'); m.passa();
  m.faz('palpite', 'p1', { texto: 'x' }); m.faz('passar', 'p2'); m.passa();
  assert.equal(m.e.jogadores.p1.deve, 1);
  m.faz('desistir', 'p1'); assert.equal(m.e.fase, 'dica');
  m.faz('desistir', 'p2'); assert.equal(m.e.fase, 'revelada');
  const v = visao(m.e, 'tv', baralho, m.agora);
  assert.equal(v.largada, true); assert.ok(v.resposta); assert.deepEqual(m.pos(), [0, 7, 0]);
  m.ate('dica'); assert.deepEqual(visao(m.e, 'tv', baralho, m.agora).desistiram, []); assert.equal(visao(m.e, 'tv', baralho, m.agora).faltam.length, 3);
});
test('desistir: com acerto na carta, os erros contam e quem acertou anda', () => {
  const m = new Mesa(3); m.e.jogadores.p1.pos = 5; m.e.jogadores.p1.erros = 1;
  m.dica({ p0: 'certo', p1: 'errado' }); m.passa();
  m.faz('desistir', 'p1'); m.faz('desistir', 'p2');
  assert.equal(m.e.fase, 'revelada'); assert.equal(m.e.carta.largada, false); assert.deepEqual(m.pos(), [10, 4, 0]);
});
test('desistir: quem caiu não segura a carta; partida salva antes desta regra continua', () => {
  const m = new Mesa(3); m.faz('conexao', 'p2', { ligado: false });
  delete m.e.carta.desistiu; visao(m.e, 'tv', baralho, m.agora);
  m.faz('desistir', 'p0'); m.faz('desistir', 'p1'); assert.equal(m.e.fase, 'revelada'); assert.equal(m.e.carta.largada, true);
});
