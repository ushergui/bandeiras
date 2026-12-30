// Milhares de partidas com as próprias regras.
//   node adivinha/teste/simulador.mjs [partidas]            mede as casas gravadas em regras.mjs
//   node adivinha/teste/simulador.mjs [partidas] calibrar   procura as casas de cada duração
import { VALORES, CASAS, FAIXAS, novoEstado, aplicar, tique, montaTabuleiro } from '../servidor/regras.mjs';

// ───────── suposições (estimativas, em segundos) ─────────
export const TEMPO = {
  escolher: 4, lerEmVozAlta: 8, lerEvento: 6, palpiteFalado: 7, chanceDeSilencio: 0.3,
  alvo: 5, rolar: 4,
  conversaPorCarta: 40, // comentar a resposta, passar a vez de ler, distração
};
// chance de um palpite acertar com k dicas abertas, para alguém de habilidade 1
export const chance = (k, habilidade = 1) => Math.min(0.9, 0.02 * k * habilidade);
const HABILIDADES = [1.5, 0.6]; // o melhor e o pior; os demais se espalham entre os dois
const DURACOES = { rapida: 20, normal: 40, longa: 60 };

function semente(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const baralho = Array.from({ length: 40 }, (_, i) => ({ id: 's' + i, faixa: FAIXAS[i % 4], tipo: 'Coisa', resposta: 'x', dicas: Array.from({ length: VALORES.dicas }, () => ({ t: 'x' })) }));

export function partida({ n, casas, seed, acaso = true }) {
  const s = semente(seed);
  let e = novoEstado(), agora = 0;
  const manda = (c) => { const r = aplicar(e, c, agora, s, baralho); if (r.erro) throw new Error(`${c.tipo}: ${r.erro} em ${e.fase}`); e = r.estado; return r; };
  const joga = (tipo, quem, mais) => manda({ tipo, quem, fase: e.faseId, ...mais });
  const passa = (seg) => { agora += seg * 1000; };
  const vence = () => { agora = Math.max(agora, e.prazo); e = tique(e, agora, s, baralho).estado; };

  const ids = Array.from({ length: n }, (_, i) => 'p' + i);
  // quem é o melhor muda de partida para partida, para a ordem da sala não pesar
  const habil = ids.map((_, i) => HABILIDADES[0] - (HABILIDADES[0] - HABILIDADES[1]) * (n === 1 ? 0 : i / (n - 1)));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(s() * (i + 1)); [habil[i], habil[j]] = [habil[j], habil[i]]; }
  for (const id of ids) { manda({ tipo: 'entrar', quem: id, nome: id }); manda({ tipo: 'conexao', quem: id, ligado: true }); }
  manda({ tipo: 'comecar', quem: 'tv' });
  joga('pular', 'tv'); // o prazo da escolha começa aqui: o relógio não anda
  e.tabuleiro = montaTabuleiro(casas, s);
  if (!acaso) e.tabuleiro.casas = {};

  let carta = 0, tentado = -1, conversa = VALORES.explica / 1000, ultimo = null; // a conversa conta no total, sem gastar o prazo da fase
  for (let passos = 0; e.fase !== 'podio'; passos++) {
    if (passos > 30_000) throw new Error('partida sem fim na fase ' + e.fase);
    if (e.resultado) ultimo = e.resultado;
    if (e.cartas !== carta) {
      carta = e.cartas; conversa += TEMPO.conversaPorCarta;
      // sem acaso: os 5 eventos viram dicas
      if (!acaso) e.carta.itens = e.carta.itens.map((x, i) => (x.evento ? { dica: i % VALORES.dicas } : x));
    }
    const dicas = e.carta ? e.carta.abertas.filter((x) => e.carta.itens[x - 1].dica !== undefined).length : 0;
    const acerta = (id) => s() < chance(dicas, habil[ids.indexOf(id)]);
    switch (e.fase) {
      case 'escolha': {
        // quem tem ficha e já viu bastante dica arrisca antes de a pessoa escolher
        const dono = ids.find((id) => id !== e.leitor && e.jogadores[id].fichas && dicas >= 6 && !e.desempate);
        if (dono && tentado !== e.faseId && s() < 0.3) { joga('ficha', dono); break; }
        const fechados = e.carta.itens.map((_, i) => i + 1).filter((x) => !e.carta.abertas.includes(x));
        passa(TEMPO.escolher); joga('escolher', e.vez, { numero: fechados[Math.floor(s() * fechados.length)] });
        break;
      }
      case 'leitura': passa(e.carta.itens[e.carta.lendo - 1].evento ? TEMPO.lerEvento : TEMPO.lerEmVozAlta); joga('abrir', e.leitor); break;
      case 'contagem':
        if (s() < TEMPO.chanceDeSilencio) { vence(); vence(); break; }
        passa(TEMPO.palpiteFalado); joga(acerta(e.vez) ? 'acertou' : 'errou', e.leitor);
        break;
      case 'ficha': passa(TEMPO.palpiteFalado); tentado = e.faseId; joga(acerta(e.juiz.quem) ? 'acertou' : 'errou', e.leitor); tentado = e.faseId; break;
      case 'alvo': {
        passa(TEMPO.alvo);
        // mira em quem está na frente; carona e presente, ao acaso
        const p = e.pendencia, ruim = p.tipo === 'voltar' || p.tipo === 'trocar';
        const alvo = ruim ? p.opcoes.slice().sort((a, b) => e.jogadores[b].pos - e.jogadores[a].pos)[0] : p.opcoes[Math.floor(s() * p.opcoes.length)];
        joga('alvo', p.quem, { alvo });
        break;
      }
      case 'dado': passa(TEMPO.rolar); joga('rolar', e.pendencia.quem); break;
      default: vence();
    }
  }
  const melhor = ids[habil.indexOf(Math.max(...habil))], pior = ids[habil.indexOf(Math.min(...habil))];
  return { minutos: agora / 60_000 + conversa / 60, cartas: e.cartas, melhor: e.vencedores.includes(melhor), pior: e.vencedores.includes(pior),
    // a última carta foi acertada e quem venceu foi quem leu (sem contar quem também acertou)
    leu: !!ultimo?.acertou && e.vencedores.includes(ultimo.leitor) && !e.vencedores.includes(ultimo.acertou) };
}

export function varias(opcoes, quantas, seed = 1) {
  const r = { minutos: 0, cartas: 0, melhor: 0, pior: 0, leu: 0 };
  const tempos = [];
  for (let i = 0; i < quantas; i++) {
    const p = partida({ ...opcoes, seed: seed * 100_003 + i });
    tempos.push(p.minutos); r.cartas += p.cartas; r.melhor += p.melhor; r.pior += p.pior; r.leu += p.leu;
  }
  tempos.sort((a, b) => a - b);
  return { minutos: tempos.reduce((a, b) => a + b) / quantas, curta: tempos[Math.floor(quantas * 0.1)], longa: tempos[Math.floor(quantas * 0.9)], cartas: r.cartas / quantas, melhor: r.melhor / quantas, pior: r.pior / quantas, leu: r.leu / quantas };
}

function calibra(n, minutos) {
  let casas = 60;
  for (let i = 0; i < 4; i++) casas = Math.max(20, Math.round((casas * minutos) / varias({ n, casas }, 120, i + 2).minutos / 5) * 5);
  return casas;
}

if (process.argv[1]?.endsWith('simulador.mjs')) {
  const quantas = Number(process.argv[2]) || 600, calibrar = process.argv[3] === 'calibrar';
  const pct = (x) => Math.round(x * 100) + '%';
  console.log('Suposições:', JSON.stringify(TEMPO), '\nchance por palpite = 2% x dicas abertas x habilidade (de', HABILIDADES[1], 'a', HABILIDADES[0] + ')\n');
  console.log('| Pessoas | Rápida (casas / cartas / min) | Normal | Longa |\n|---|---|---|---|');
  const casas = { rapida: [], normal: [], longa: [] }, linhasAcaso = [], linhasLeu = [];
  for (let n = 2; n <= 12; n++) {
    const col = [];
    for (const [nome, alvo] of Object.entries(DURACOES)) {
      const c = calibrar ? Math.max(30, calibra(n, alvo)) : CASAS[nome][n], r = varias({ n, casas: c }, quantas);
      casas[nome][n] = c;
      (linhasLeu[n] ||= []).push(pct(r.leu));
      col.push(`${c} / ${r.cartas.toFixed(1)} / ${Math.round(r.minutos)} (${Math.round(r.curta)}–${Math.round(r.longa)})`);
      if (nome === 'normal') {
        const sem = varias({ n, casas: c, acaso: false }, quantas);
        linhasAcaso.push(`| ${n} | ${pct(1 / n)} | ${pct(sem.melhor)} | ${pct(r.melhor)} | ${pct(sem.pior)} | ${pct(r.pior)} |`);
      }
    }
    console.log(`| ${n} | ${col.join(' | ')} |`);
  }
  console.log('\nÚltima carta acertada e quem vence é quem leu\n\n| Pessoas | Rápida | Normal | Longa |\n|---|---|---|---|');
  linhasLeu.forEach((l, n) => console.log(`| ${n} | ${l.join(' | ')} |`));
  console.log('\nPeso do acaso (partida normal). "Sem" = sem eventos nem casas de surpresa.\n');
  console.log('| Pessoas | Sorte pura | Melhor vence, sem | Melhor vence, com | Pior vence, sem | Pior vence, com |\n|---|---|---|---|---|---|');
  console.log(linhasAcaso.join('\n'));
  if (calibrar) for (const k of Object.keys(casas)) { casas[k][0] = casas[k][1] = casas[k][2]; console.log(`  ${k}: [${casas[k].join(', ')}],`); }
}
