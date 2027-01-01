// Milhares de partidas com as próprias regras.
//   node adivinha/teste/simulador.mjs [partidas]            mede as casas gravadas em regras.mjs
//   node adivinha/teste/simulador.mjs [partidas] calibrar   procura as casas de cada duração
import { CASAS, FAIXAS, novoEstado, aplicar, tique, montaTabuleiro } from '../servidor/regras.mjs';

// ───────── suposições (estimativas) ─────────
const PENSA = [6, 26]; // segundos até passar ou responder; quem demora mais segura a mesa
const CONVERSA = 12;   // por carta: comentar a resposta, esperar alguém
const HABILIDADES = [1.4, 0.65]; // o melhor e o pior; os demais se espalham entre os dois
// chance de saber a resposta quando sai a k-ésima dica (de difícil para fácil)
const sabe = (k, h) => Math.min(0.75, (0.015 + 0.0035 * k * k) * h);
const chuta = 0.22; // chance de arriscar um palpite errado numa dica
const DURACOES = { rapida: 20, normal: 40, longa: 60 };

const semente = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const baralho = Array.from({ length: 40 }, (_, i) => ({ id: 's' + i, faixa: FAIXAS[i % 4], tipo: 'Coisa', resposta: 'certa', dicas: Array.from({ length: 15 }, (_, d) => ({ t: 'd', facil: d > 12 })) }));

export function partida({ n, casas, seed }) {
  const s = semente(seed);
  let e = novoEstado(), agora = 0;
  const manda = (tipo, quem, mais) => { const r = aplicar(e, { tipo, quem, fase: e.faseId, ...mais }, agora, s, baralho); if (r.erro) throw new Error(`${tipo}: ${r.erro} em ${e.fase}`); e = r.estado; };
  const ids = Array.from({ length: n }, (_, i) => 'p' + i);
  const habil = ids.map((_, i) => HABILIDADES[0] - (HABILIDADES[0] - HABILIDADES[1]) * i / Math.max(1, n - 1));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(s() * (i + 1)); [habil[i], habil[j]] = [habil[j], habil[i]]; }
  for (const id of ids) { manda('entrar', id, { nome: id }); manda('conexao', id, { ligado: true }); }
  manda('comecar', 'tv');
  e.tabuleiro = montaTabuleiro(casas, s);
  let meio = null, carta = 0, conversa = 0, trocas = 0;
  while (e.fase !== 'podio') {
    if (e.cartas !== carta) {
      carta = e.cartas; conversa += CONVERSA;
      const m = Math.max(...ids.map((id) => e.jogadores[id].pos));
      if (meio == null && m >= casas / 2) meio = ids.filter((id) => e.jogadores[id].pos === m);
    }
    if (e.fase === 'dica') {
      const devem = ids.filter((id) => !(id in e.carta.acertos) && (!e.desempate || e.desempate.empatados.includes(id)));
      const ordem = devem.map((id) => [PENSA[0] + s() * (PENSA[1] - PENSA[0]) * (e.carta.especial === 'rapida' ? 0.5 : 1), id]).sort((a, b) => a[0] - b[0]);
      const inicio = agora;
      for (const [t, id] of ordem) {
        agora = inicio + t * 1000;
        if (s() < sabe(e.carta.k, habil[ids.indexOf(id)])) manda('palpite', id, { texto: 'certa' });
        else if (s() < chuta) manda('palpite', id, { texto: 'nada' }); else manda('passar', id);
      }
    } else { agora = e.prazo; e = tique(e, agora, s, baralho).estado; }
  }
  const nota = (id) => habil[ids.indexOf(id)];
  return { min: agora / 60000 + conversa / 60, cartas: e.cartas, melhor: e.vencedores.some((id) => nota(id) === Math.max(...habil)), virou: !meio || !meio.some((id) => e.vencedores.includes(id)), pior: e.vencedores.some((id) => nota(id) === Math.min(...habil)) };
}
export function mede(n, casas, quantas, base = 1) {
  const l = Array.from({ length: quantas }, (_, i) => partida({ n, casas, seed: base + i })), media = (f) => l.reduce((a, x) => a + f(x), 0) / quantas;
  const t = l.map((x) => x.min).sort((a, b) => a - b);
  return { min: media((x) => x.min), p10: t[Math.floor(quantas * 0.1)], p90: t[Math.floor(quantas * 0.9)], cartas: media((x) => x.cartas), melhor: media((x) => x.melhor), pior: media((x) => x.pior), virou: media((x) => x.virou) };
}

const quantas = Number(process.argv[2]) || 200;
for (const [dur, alvo] of Object.entries(DURACOES)) {
  if (process.argv[4] && process.argv[4] !== dur) continue;
  if (process.argv[3] === 'calibrar') {
    const linha = [];
    for (const n of [2, 3, 4, 6, 8, 10, 12]) {
      // o tempo cresce quase em linha reta com as casas: duas correções bastam
      let b = CASAS[dur][n];
      for (const base of [1, 7000]) b = Math.round(b * (1 + (alvo / mede(n, b, quantas, base).min - 1) * 0.9));
      linha.push(`${n}:${b}`);
    }
    console.log(dur, linha.join(' '));
  } else for (const n of [2, 4, 8, 12]) {
    const r = mede(n, CASAS[dur][n], quantas, 5000);
    console.log(`${dur} ${n}p ${CASAS[dur][n]} casas: ${r.min.toFixed(0)} min (${r.p10.toFixed(0)} a ${r.p90.toFixed(0)}), ${r.cartas.toFixed(1)} cartas; vence o melhor ${(r.melhor * 100).toFixed(0)}%, o pior ${(r.pior * 100).toFixed(0)}%; virada depois da metade ${(r.virou * 100).toFixed(0)}%`);
  }
}
