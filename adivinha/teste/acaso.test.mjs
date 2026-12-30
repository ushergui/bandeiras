// Partidas ao acaso, com gente entrando, saindo, caindo e voltando a qualquer
// momento. Nenhuma pode travar, e a resposta continua secreta.
//   ACASO=20000 node --test adivinha/teste/acaso.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VALORES, novoEstado, aplicar, tique, visao } from '../servidor/regras.mjs';

const baralho = JSON.parse(readFileSync(new URL('./baralho-falso.json', import.meta.url), 'utf8'));
const PARTIDAS = Number(process.env.ACASO) || 600;
function semente(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function sala(semeia) {
  const s = semente(semeia);
  const m = { e: novoEstado({ duracao: 'rapida' }), agora: 1, s, novos: 0 };
  m.manda = (c) => { const r = aplicar(m.e, c, m.agora, s, baralho); m.e = r.estado; return r; };
  m.passa = (ms) => { m.agora += ms; m.e = tique(m.e, m.agora, s, baralho).estado; };
  m.entra = (nome) => { const id = 'p' + m.novos++; m.manda({ tipo: 'entrar', quem: id, nome: nome || id }); m.manda({ tipo: 'conexao', quem: id, ligado: true }); return id; };
  m.um = (l) => l[Math.floor(s() * l.length)];
  return m;
}

function confere(m, onde) {
  const e = m.e, ligados = Object.values(e.jogadores).filter((j) => j.conectado);
  if (e.fase === 'sala' || e.fase === 'podio') return;
  if (e.fase === 'pausada' && e.pausa.motivo === 'sozinho') {
    assert.ok(ligados.length < 2, `${onde}: pausa "sozinho" com ${ligados.length} pessoas ligadas`);
  } else {
    assert.ok(e.prazo != null, `${onde}: fase ${e.fase} ${e.pausa?.motivo || ''} sem prazo`);
    assert.ok(e.prazo > m.agora - 1, `${onde}: prazo parado no passado`);
  }
  for (const j of Object.values(e.jogadores)) assert.ok(Number.isInteger(j.pos) && j.pos >= 0 && j.fichas >= 0 && j.fichas <= VALORES.maxFichas, onde);
  assert.deepEqual([...e.roda].sort(), [...e.ordem].sort(), `${onde}: a roda e a sala têm gente diferente`);
  if (e.desempate) assert.ok(e.desempate.empatados.length >= 1, `${onde}: desempate sem ninguém`);
  if (e.carta) assert.equal(new Set(e.carta.abertas).size, e.carta.abertas.length, onde);
}

// quem não lê nunca recebe a resposta antes de ela ser mostrada
function segredo(m, onde) {
  const e = m.e;
  if (!e.carta || e.resultado) return;
  const c = baralho.find((x) => x.id === e.carta.id);
  for (const quem of ['tv', ...e.ordem]) {
    if (quem === e.leitor) continue;
    const v = visao(e, quem, baralho, m.agora);
    assert.ok(v.secreto === undefined && v.resposta === undefined, `${onde}: segredo para ${quem}`);
    assert.ok(!JSON.stringify(v).includes(c.resposta), `${onde}: a resposta vazou para ${quem}`);
  }
}

const JOGADAS = ['escolher', 'abrir', 'acertou', 'errou', 'errou', 'confirmar', 'desfazer', 'alvo', 'rolar', 'ficha', 'pular', 'nao_leio'];

test(`${PARTIDAS} partidas ao acaso: ninguém fica preso`, () => {
  const fins = { podio: 0, pausas: {} };
  for (let semeia = 1; semeia <= PARTIDAS; semeia++) {
    const m = sala(semeia), s = m.s;
    for (let i = 0, n = 2 + (semeia % 7); i < n; i++) m.entra();
    m.manda({ tipo: 'comecar', quem: 'tv' });
    const nomes = [];

    // bagunça
    for (let passo = 0; passo < 250 && m.e.fase !== 'podio'; passo++) {
      const onde = `partida ${semeia}, passo ${passo}`, e = m.e, ids = e.ordem, r = s();
      if (e.fase === 'sala') { while (Object.values(m.e.jogadores).filter((j) => j.conectado).length < 2) m.entra(); m.manda({ tipo: 'comecar', quem: 'tv' }); continue; }
      if (r < 0.04 && ids.length) { const q = m.um(ids); nomes.push(e.jogadores[q].nome); m.manda({ tipo: 'sair', quem: q }); }
      else if (r < 0.08) m.entra(s() < 0.5 ? nomes.pop() : undefined);
      else if (r < 0.2 && ids.length) { const q = m.um(ids); m.manda({ tipo: 'conexao', quem: q, ligado: s() < 0.5 }); }
      else if (r < 0.35) m.passa(s() < 0.1 ? 130_000 : Math.floor(s() * 12_000));
      else {
        m.passa(Math.floor(s() * 1500));
        const tipo = m.um(JOGADAS), at = m.e;
        const quem = ['abrir', 'acertou', 'errou', 'confirmar', 'desfazer'].includes(tipo) && at.leitor ? at.leitor
          : tipo === 'escolher' ? at.vez : ['alvo', 'rolar'].includes(tipo) && at.pendencia ? at.pendencia.quem : m.um(at.ordem);
        if (quem) m.manda({ tipo, quem, fase: at.faseId, numero: 1 + Math.floor(s() * 20), alvo: m.um(at.ordem), valor: s() < 0.5 });
      }
      confere(m, onde);
      if (passo % 7 === 0) segredo(m, onde);
      // toda pausa sem prazo tem saída: alguém novo entra e a partida anda
      if (m.e.fase === 'pausada' && m.e.prazo == null) {
        fins.pausas[m.e.pausa.motivo] = (fins.pausas[m.e.pausa.motivo] || 0) + 1;
        const antes = [structuredClone(m.e), m.novos];
        if (!Object.values(m.e.jogadores).some((j) => j.conectado)) m.entra();
        m.entra();
        assert.ok(m.e.fase !== 'pausada' || m.e.prazo != null, `${onde}: entrar não destrava (${m.e.pausa?.motivo})`);
        [m.e, m.novos] = antes;
      }
    }

    // acaba a bagunça: quem ficou religa, e a partida segue sozinha até o fim
    for (const q of m.e.ordem.slice()) m.manda({ tipo: 'conexao', quem: q, ligado: true });
    while (m.e.ordem.length < 2) m.entra();
    for (let passos = 0; m.e.fase !== 'podio' && m.e.fase !== 'sala'; passos++) {
      assert.ok(passos < 4000, `partida ${semeia} não termina (fase ${m.e.fase} ${m.e.pausa?.motivo || ''})`);
      assert.ok(m.e.prazo != null, `partida ${semeia} presa em ${m.e.fase} ${m.e.pausa?.motivo || ''}`);
      // de vez em quando alguém acerta, como numa partida de verdade
      if (m.e.fase === 'contagem' && s() < 0.3) m.manda({ tipo: 'acertou', quem: m.e.leitor, fase: m.e.faseId });
      else m.passa(Math.max(1, m.e.prazo - m.agora));
      confere(m, `partida ${semeia}, fim`);
    }
    fins.podio++;
  }
  assert.equal(fins.podio, PARTIDAS);
  assert.ok(fins.pausas.sozinho > 0, 'o acaso precisa passar pelas pausas');
});
