// Partidas ao acaso, com gente entrando, saindo, caindo e tocando em qualquer coisa: ninguém pode ficar preso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAIXAS, novoEstado, aplicar, tique, visao, restaurar } from '../servidor/regras.mjs';

const PARTIDAS = Number(process.env.PARTIDAS) || 400, DE = Number(process.env.DE) || 1; // DE: outras partidas, para rodar em paralelo
function semente(n) { return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const baralho = Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, faixa: FAIXAS[i % 4], tipo: 'T', resposta: 'Certa', dicas: Array.from({ length: 15 }, (_, d) => ({ t: 'd' + d, facil: d > 12 })) }));

test(`${PARTIDAS} partidas ao acaso: ninguém fica preso`, () => {
  for (let p = DE; p < DE + PARTIDAS; p++) {
    const s = semente(p); let e = novoEstado({ duracao: 'rapida' }), agora = 0, nasceu = 0;
    const faz = (tipo, quem, x) => { e = aplicar(e, { tipo, quem, fase: e.faseId, ...x }, agora, s, baralho).estado; };
    const entra = () => { const id = 'j' + nasceu++; faz('entrar', id, { nome: id }); faz('conexao', id, { ligado: true }); };
    for (let i = 0; i < 2 + p % 11; i++) entra();
    faz('comecar', 'tv');
    for (let passo = 0; e.fase !== 'podio'; passo++) {
      assert.ok(passo < 6000, `partida ${p} presa em ${e.fase} (${e.pausa?.motivo})`);
      const r = s(), id = e.ordem[Math.floor(s() * e.ordem.length)];
      if (passo < 400) {
        if (r < 0.01) faz('sair', id); else if (r < 0.02) entra(); else if (r < 0.04) faz('conexao', id, { ligado: false });
        else if (r < 0.045) { e = restaurar(JSON.parse(JSON.stringify(e)), agora, 5000); }
      }
      if (r > 0.9 || e.prazo == null) for (const j of Object.values(e.jogadores)) if (!j.conectado && s() < 0.6) faz('conexao', j.id, { ligado: true });
      while (e.ordem.length < 2) entra();
      if (e.fase === 'dica' && s() < 0.93) faz(s() < 0.08 ? 'desistir' : s() < 0.5 ? 'passar' : 'palpite', id, { texto: s() < 0.12 ? 'certa' : 'nada' });
      else if (e.fase === 'alvo' && s() < 0.6) faz('alvo', e.pendencia.quem, { alvo: e.pendencia.opcoes[0] });
      else if (e.prazo != null) { agora = Math.max(agora, e.prazo); e = tique(e, agora, s, baralho).estado; }
      for (const j of Object.values(e.jogadores)) assert.ok(Number.isInteger(j.pos) && j.pos >= 0);
      visao(e, 'tv', baralho, agora); if (e.jogadores[id]) visao(e, id, baralho, agora);
    }
    assert.ok(e.vencedores.length >= 1 && e.vencedores.every((id) => e.jogadores[id]), `partida ${p} sem vencedor`);
  }
});
