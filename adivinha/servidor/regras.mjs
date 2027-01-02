// Regras do "Adivinha Aí!". Puro: sem rede, sem relógio e sem sorteio próprios.
// Programa de auditório: todos respondem juntos, em segredo, dica por dica.
// O estado guarda só o id da carta e a ordem das dicas, nunca os textos delas.
import { julga, vocabulario } from './palpite.mjs';
import { PALAVRAS } from './palavras.mjs';

// ───────── tudo o que se ajusta fica aqui ─────────
export const VALORES = {
  dicas: 10, dica: 20_000, dicaMuda: 30_000, // dicaMuda: sem a narradora, a pessoa ainda precisa ler
  folga: 1_200, // a folga espera o palpite que o celular manda sozinho no fim do tempo
  tema: 5_500, temaEspecial: 3_000, portas: 7_000, lerPalpites: 4_000, porErrado: 250, revelada: 8_000, voltam: 1_500, fimCarta: 3_500, porSurpresa: 4_000, alvo: 12_000, explica: 16_000,
  errosPorCasa: 2, maxJogadores: 12, desempateCartas: 3, finalistas: 120_000, texto: 60,
  casasSemSurpresa: 5, umaOcultaACada: 5, umaVisivelACada: 12, saidaTunelACada: 8,
  carona: 3, mala: 4, vento: 5, presente: 3, cenas: 4,
  // narradora: pausa entre "dica número X" e a dica, folga para a TV baixar o áudio,
  // duração da fala da última tentativa (uma pessoa acertou, mais de uma) e o momento em que a roleta do tema para
  pausaLeitura: 500, folgaLeitura: 400, falaChance: [4_776, 5_208], roleta: 3_500,
};
// só há leitura com a narradora ligada na sala e uma TV que avisou que o som funciona
export const narra = (e) => !!e.tvSom && e.cfg.narradora !== false;
export const ESPECIAIS = ['dobro', 'troca'];

// peso de cada surpresa no sorteio do tabuleiro
export const SURPRESAS = { carona: 10, mala: 10, vento: 12, ima: 8, tunel: 8, passaporte: 8, dobro: 10, presente: 10 };

// casas por duração e número de pessoas (calculado em adivinha/teste/simulador.mjs)
export const CASAS = {
  rapida: [25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25],
  normal: [52, 52, 52, 48, 46, 45, 44, 43, 42, 42, 41, 41, 41],
  longa: [74, 74, 74, 71, 68, 66, 64, 63, 62, 61, 60, 58, 57],
};
export const FAIXAS = ['ate7', '8a10', '11a15', '16mais'];

// ───────── utilidades ─────────
const copia = (x) => structuredClone(x);
const inteiro = (sorteio, n) => Math.floor(sorteio() * n);
const um = (sorteio, l) => l[inteiro(sorteio, l.length)];
export function embaralha(sorteio, l) {
  l = l.slice();
  for (let i = l.length - 1; i > 0; i--) { const j = inteiro(sorteio, i + 1); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
class Recusa extends Error {}
const recusa = (motivo) => { throw new Recusa(motivo); };
const vocabularios = new WeakMap();
function palavras(baralho) {
  if (!vocabularios.has(baralho)) vocabularios.set(baralho, vocabulario(baralho, PALAVRAS));
  return vocabularios.get(baralho);
}

export function novoEstado(cfg = {}) {
  return {
    fase: 'sala', faseId: 1, prazo: null, cfg: { duracao: 'normal', faixas: FAIXAS.slice(), ...cfg },
    jogadores: {}, ordem: [], vistas: [], feitos: [], tabuleiro: null, carta: null, cartas: 0,
  };
}
const lista = (e) => e.ordem.map((id) => e.jogadores[id]);
const jogando = (e) => lista(e).filter((j) => !j.espera);
const presentes = (e) => jogando(e).filter((j) => j.conectado);
const outros = (e, id) => presentes(e).filter((j) => j.id !== id);
const maior = (l) => Math.max(0, ...l.map((j) => j.pos));
const aviso = (e, a) => { e.avisos.push(a); };
function fase(e, nome, agora, dura) { e.fase = nome; e.faseId++; e.prazo = dura == null ? null : agora + dura; }

// ───────── tabuleiro ─────────
export function montaTabuleiro(fim, sorteio) {
  const ultima = fim - VALORES.casasSemSurpresa;
  const posicoes = embaralha(sorteio, Array.from({ length: Math.max(0, ultima) }, (_, i) => i + 1));
  const ocultas = Math.round(ultima / VALORES.umaOcultaACada), visiveis = Math.round(ultima / VALORES.umaVisivelACada);
  const total = Object.values(SURPRESAS).reduce((a, b) => a + b, 0);
  const casas = {};
  posicoes.slice(0, ocultas + visiveis).forEach((p, i) => {
    let r = sorteio() * total, tipo;
    for (tipo of Object.keys(SURPRESAS)) if ((r -= SURPRESAS[tipo]) < 0) break;
    casas[p] = { tipo, vista: i >= ocultas };
  });
  const saidas = [];
  for (let p = VALORES.saidaTunelACada; p < ultima; p += VALORES.saidaTunelACada) saidas.push(p);
  if (ultima > 0) saidas.push(ultima);
  return { fim, casas, saidas };
}

// move e conta para a tela quem andou
function mexe(e, causa, fn) {
  const antes = Object.fromEntries(lista(e).map((j) => [j.id, j.pos]));
  fn();
  const passos = [];
  for (const j of lista(e)) { j.pos = Math.max(0, j.pos); if (j.pos !== antes[j.id]) passos.push({ id: j.id, de: antes[j.id], ate: j.pos }); }
  if (passos.length) aviso(e, { tipo: 'anda', causa, passos });
}
function protegido(e, j) {
  if (!j.protegido) return false;
  j.protegido = false;
  aviso(e, { tipo: 'protegido', quem: j.id });
  return true;
}
function ultimaCasa(e) {
  const l = presentes(e).length ? presentes(e) : jogando(e);
  return l.length ? Math.min(...l.map((j) => j.pos)) : 0;
}
// quem entrou no meio começa na casa do último; quem saiu e voltou nunca passa de onde estava
function entraQuemEspera(e) {
  const min = ultimaCasa(e);
  for (const j of lista(e)) {
    if (!j.espera || !j.conectado) continue;
    j.espera = false; j.pos = j.teto == null ? min : Math.min(min, j.teto);
    delete j.teto;
  }
}

// ───────── cartas ─────────
function sorteiaCarta(e, sorteio, baralho) {
  let base = baralho.filter((c) => e.cfg.faixas.includes(c.faixa));
  if (!base.length) base = baralho;
  let novas = base.filter((c) => !e.vistas.includes(c.id));
  if (!novas.length) {
    const ids = new Set(base.map((c) => c.id));
    e.vistas = e.vistas.filter((id) => !ids.has(id));
    novas = base.length > 1 && e.carta ? base.filter((c) => c.id !== e.carta.id) : base;
  }
  // primeiro a idade, depois a carta: todas as idades saem na mesma medida
  const faixas = [...new Set(novas.map((c) => c.faixa))].filter((f) => faixas_ok(e, f, novas));
  const f = um(sorteio, faixas);
  const c = um(sorteio, novas.filter((x) => x.faixa === f));
  e.vistas.push(c.id);
  return c;
}
// não repete a idade da carta anterior quando há outra
function faixas_ok(e, f, novas) { return f !== e.faixaAntes || novas.every((c) => c.faixa === f); }

const dureza = (d) => d.forca ?? (d.facil ? 9 : 5); // 1 = mais difícil, 9 = mais fácil
function ordemDasDicas(c, sorteio) {
  const todas = embaralha(sorteio, c.dicas.map((_, i) => i)).sort((a, b) => dureza(c.dicas[a]) - dureza(c.dicas[b]));
  const faceis = todas.filter((i) => dureza(c.dicas[i]) >= 8).slice(-2), resto = todas.filter((i) => !faceis.includes(i));
  const saem = new Set(embaralha(sorteio, resto).slice(0, VALORES.dicas - faceis.length));
  return resto.filter((i) => saem.has(i)).concat(faceis);
}

function sorteiaEspecial(e, sorteio) {
  if (e.desempate) return null;
  if (e.ateEspecial == null) e.ateEspecial = 3 + inteiro(sorteio, 2);
  if (--e.ateEspecial > 0) return null;
  e.ateEspecial = 3 + inteiro(sorteio, 2);
  // trocar de lugar perto do fim decidiria a partida sozinha: só na primeira metade
  const pode = ESPECIAIS.filter((x) => x !== e.especialAntes && (x !== 'troca' || (maior(jogando(e)) > 0 && maior(jogando(e)) < e.tabuleiro.fim / 2)));
  return (e.especialAntes = pode.length ? um(sorteio, pode) : null); // nunca a mesma duas vezes seguidas
}

function novaCarta(e, agora, sorteio, baralho) {
  entraQuemEspera(e);
  const c = sorteiaCarta(e, sorteio, baralho);
  e.cartas++;
  e.faixaAntes = c.faixa;
  e.carta = { id: c.id, ordem: ordemDasDicas(c, sorteio), k: 0, ultima: false, vale: 0, especial: sorteiaEspecial(e, sorteio), desistiu: {}, respostas: {}, acertos: {}, primeiros: [], palpites: [], rodada: null, mostrada: false };
  e.fila = []; e.pendencia = null;
  // só durações: nem texto, nem nome de arquivo
  if (c.voz) e.carta.voz = { antes: c.voz.antes, tema: c.voz.tema, dicas: e.carta.ordem.map((i) => c.voz.dicas[i]) };
  const dura = VALORES.tema + (e.carta.especial || e.desempate ? VALORES.temaEspecial : 0);
  // o tema só é dito depois que a roleta para
  const fala = narra(e) && e.carta.voz?.tema;
  fase(e, 'tema', agora, fala ? Math.max(dura, VALORES.roleta + fala + VALORES.folgaLeitura) : dura);
}

const valor = (e, k) => (VALORES.dicas + 1 - k) * (e.carta.especial === 'dobro' ? 2 : 1);
const largou = (e, j) => !!e.carta.desistiu?.[j.id]; // desistiu desta carta
const participa = (e, j) => !j.espera && !(j.id in e.carta.acertos) && !largou(e, j) && (!e.desempate || e.desempate.empatados.includes(j.id));
const devem = (e) => presentes(e).filter((j) => participa(e, j) && !e.carta.respostas[j.id]);

function abreDica(e, agora) {
  const c = e.carta;
  c.k++; c.respostas = {}; c.rodada = null;
  c.vale = c.ultima ? Math.ceil(c.vale / 2) : valor(e, c.k);
  // o relógio da dica só começa depois da leitura
  c.leitura = tempoDeLeitura(c);
  c.tempo = narra(e) && c.leitura ? VALORES.dica : VALORES.dicaMuda;
  fase(e, 'dica', agora, (narra(e) ? c.leitura : 0) + c.tempo + VALORES.folga);
}
function tempoDeLeitura(c) {
  const ms = c.voz?.dicas[c.k - 1];
  if (!ms) return 0; // sem o áudio da dica não se anuncia nada
  return (c.ultima ? VALORES.falaChance[Object.keys(c.acertos).length > 1 ? 1 : 0] : 0) + c.voz.antes[c.k >= VALORES.dicas ? 'ultima' : c.k] + VALORES.pausaLeitura + ms + VALORES.folgaLeitura;
}

// todos responderam ou o tempo acabou: suspense e portas
function fechaDica(e, agora, sorteio) {
  const c = e.carta, certos = [], errados = [], passaram = [];
  for (const j of jogando(e)) {
    if (!participa(e, j)) continue;
    const r = c.respostas[j.id];
    if (!r || r.passou) { passaram.push(j.id); continue; }
    if (r.certo) { certos.push(j.id); continue; }
    errados.push({ id: j.id, texto: r.texto });
    c.palpites.push({ id: j.id, texto: r.texto, k: c.k });
    j.erros++;
    if (j.erros % VALORES.errosPorCasa === 0) { j.erros = 0; j.deve = (j.deve || 0) + 1; }
  }
  for (const id of certos) c.acertos[id] = c.vale;
  if (certos.length && !c.primeiros.length) c.primeiros = certos;
  const cena = (qual) => { // nunca a mesma animação duas vezes seguidas
    e.cenas ||= {};
    let n = inteiro(sorteio, VALORES.cenas - 1);
    if (e.cenas[qual] != null && n >= e.cenas[qual]) n++;
    return (e.cenas[qual] = n);
  };
  // com desistência, quem caiu não segura a carta: só conta quem está ligado
  const sobrou = (Object.keys(c.desistiu || {}).length ? presentes(e) : jogando(e)).some((j) => participa(e, j));
  const acaba = c.ultima || c.k >= VALORES.dicas || !sobrou || (certos.length > 0 && !!e.desempate);
  c.rodada = { certos, errados, passaram, vale: c.vale, cena: { erro: cena('erro'), acerto: cena('acerto') }, acaba, chance: !acaba && certos.length > 0 };
  // ninguém arriscou: não há o que mostrar nas portas
  if (!certos.length && !errados.length) return acaba ? revela(e, agora) : abreDica(e, agora);
  fase(e, 'portas', agora, VALORES.portas + (errados.length ? VALORES.lerPalpites : 0) + VALORES.porErrado * errados.length);
}
function depoisDasPortas(e, agora) {
  const r = e.carta.rodada;
  if (r.acaba) return revela(e, agora);
  if (r.chance) e.carta.ultima = true;
  abreDica(e, agora);
}

function revela(e, agora) {
  const c = e.carta, chegaram = [];
  c.mostrada = true;
  // ninguém acertou e todos os ligados desistiram: a carta não custa casa a ninguém
  c.largada = !Object.keys(c.acertos).length && presentes(e).some((j) => largou(e, j)) && !presentes(e).some((j) => participa(e, j));
  if (c.largada) for (const j of lista(e)) j.deve = 0;
  const voltam = !e.desempate && jogando(e).some((j) => j.deve);
  if (!e.desempate) {
    mexe(e, 'erros', () => { for (const j of jogando(e)) { if (j.deve && !protegido(e, j)) j.pos -= j.deve; j.deve = 0; } });
    mexe(e, 'pontos', () => {
      for (const [id, casas] of Object.entries(c.acertos)) {
        const j = e.jogadores[id];
        if (!j) continue;
        c.acertos[id] = casas * (j.dobro ? 2 : 1); j.dobro = false;
        j.pos += c.acertos[id]; chegaram.push(j.id);
      }
    });
    // quem já chegou não precisa de surpresa
    e.fila = chegaram.map((id) => ({ id, casa: e.jogadores[id].pos })).filter((x) => x.casa < e.tabuleiro.fim);
    if (c.especial === 'troca') e.troca = true;
  } else for (const j of lista(e)) j.deve = 0;
  e.demora = 0;
  fase(e, 'revelada', agora, VALORES.revelada + (voltam ? VALORES.voltam : 0)); // tempo de ler quem volta
}

// ───────── surpresas ─────────
function pedeAlvo(e, p, agora, sorteio) {
  e.pendencia = p;
  fase(e, 'alvo', agora, VALORES.alvo);
  if (!e.jogadores[p.quem]?.conectado) resolve(e, null, agora, sorteio);
}
// alvo null = o servidor escolhe
function resolve(e, alvoId, agora, sorteio) {
  const p = e.pendencia, eu = e.jogadores[p.quem];
  e.pendencia = null;
  const validos = p.opcoes.filter((id) => e.jogadores[id]);
  if (eu && validos.length) {
    const longe = () => validos.slice().sort((a, b) => e.jogadores[b].pos - e.jogadores[a].pos)[0];
    const alvo = e.jogadores[alvoId || (p.tipo === 'trocar' ? longe() : um(sorteio, validos))];
    aviso(e, { tipo: 'alvo', acao: p.tipo, quem: eu.id, alvo: alvo.id, sorteado: !alvoId });
    mexe(e, p.tipo, () => {
      if (p.tipo === 'trocar') { if (!protegido(e, alvo)) [eu.pos, alvo.pos] = [alvo.pos, eu.pos]; }
      else if (p.tipo === 'carona') { eu.pos += VALORES.carona; alvo.pos += VALORES.carona; }
      else alvo.pos += VALORES.presente;
    });
    e.demora += 2000;
  }
  surpresas(e, agora, sorteio);
}

function surpresas(e, agora, sorteio) {
  if (e.troca) {
    e.troca = false;
    const quem = e.carta.primeiros.filter((id) => e.jogadores[id]);
    if (quem.length) {
      const eu = e.jogadores[um(sorteio, quem)], alvos = outros(e, eu.id).filter((j) => j.pos > eu.pos);
      if (alvos.length) return pedeAlvo(e, { tipo: 'trocar', quem: eu.id, opcoes: alvos.map((j) => j.id) }, agora, sorteio);
      aviso(e, { tipo: 'nada', motivo: 'troca_lider', quem: eu.id });
    }
  }
  while (e.fila.length) {
    // vale a casa em que parou pelos pontos, mesmo que outra surpresa já tenha mexido na pessoa
    const { id, casa: onde } = e.fila.shift(), eu = e.jogadores[id], casa = e.tabuleiro.casas[onde];
    if (!eu || !casa) continue;
    casa.vista = true;
    const t = casa.tipo;
    aviso(e, { tipo: 'surpresa', surpresa: t, quem: id, casa: onde });
    e.demora += VALORES.porSurpresa;
    if (t === 'mala') { if (!protegido(e, eu)) mexe(e, t, () => { eu.pos -= VALORES.mala; }); }
    else if (t === 'vento') {
      const min = ultimaCasa(e);
      mexe(e, t, () => presentes(e).filter((j) => j.pos === min).forEach((j) => { j.pos += VALORES.vento; }));
    } else if (t === 'ima') {
      const longe = outros(e, id).filter((j) => j.pos !== eu.pos);
      if (!longe.length) { aviso(e, { tipo: 'nada', motivo: 'ima_sem_alvo' }); continue; }
      const d = Math.min(...longe.map((j) => Math.abs(j.pos - eu.pos)));
      const alvo = um(sorteio, longe.filter((j) => Math.abs(j.pos - eu.pos) === d));
      aviso(e, { tipo: 'alvo', acao: 'ima', quem: id, alvo: alvo.id, sorteado: false });
      if (!(alvo.pos > eu.pos && protegido(e, alvo))) mexe(e, t, () => { alvo.pos = eu.pos; });
    } else if (t === 'tunel') {
      const saida = e.tabuleiro.saidas.find((p) => p > eu.pos);
      if (saida) mexe(e, t, () => { eu.pos = saida; }); else aviso(e, { tipo: 'nada', motivo: 'tunel_sem_saida' });
    } else if (t === 'passaporte') eu.protegido = true;
    else if (t === 'dobro') eu.dobro = true;
    else {
      const alvos = outros(e, id);
      if (alvos.length) return pedeAlvo(e, { tipo: t, quem: id, opcoes: alvos.map((j) => j.id) }, agora, sorteio);
    }
  }
  fase(e, 'fim_carta', agora, VALORES.fimCarta + e.demora);
}

// ───────── fim ─────────
function encerra(e, ids, agora) {
  e.vencedores = ids; e.desempate = null; e.pendencia = null; e.pausa = null;
  fase(e, 'podio', agora, null);
}
function lideres(e, l = jogando(e).length ? jogando(e) : lista(e)) { const m = maior(l); return l.filter((j) => j.pos === m).map((j) => j.id); }

function proximaCarta(e, agora, sorteio, baralho) {
  if (e.desempate) {
    const d = e.desempate, certos = e.carta.primeiros.filter((id) => e.jogadores[id]);
    d.empatados = d.empatados.filter((id) => e.jogadores[id]);
    if (certos.length) d.empatados = certos; // só quem acertou na mesma dica continua
    if (d.empatados.length <= 1 || ++d.cartas >= VALORES.desempateCartas) return encerra(e, d.empatados.length ? d.empatados : lideres(e), agora);
  } else if (maior(jogando(e)) >= e.tabuleiro.fim) {
    const l = lideres(e);
    if (l.length === 1) return encerra(e, l, agora);
    e.desempate = { empatados: l, cartas: 0 };
  }
  novaCarta(e, agora, sorteio, baralho);
}

// ───────── o tempo e as quedas ─────────
function venceu(e, agora, sorteio, baralho) {
  switch (e.fase) {
    case 'explica': return novaCarta(e, agora, sorteio, baralho);
    case 'tema': return abreDica(e, agora);
    case 'dica': return fechaDica(e, agora, sorteio);
    case 'portas': return depoisDasPortas(e, agora);
    case 'revelada': return surpresas(e, agora, sorteio);
    case 'alvo': return resolve(e, null, agora, sorteio);
    case 'fim_carta': return proximaCarta(e, agora, sorteio, baralho);
    case 'pausada': return encerra(e, e.desempate.empatados.filter((id) => e.jogadores[id]), agora); // finalistas sumidos
    default: e.prazo = null;
  }
}

function confereQuedas(e, agora, sorteio) {
  if (e.fase === 'sala' || e.fase === 'podio') return;
  // quem esperava destrava a partida que ficaria com uma pessoa só
  if (presentes(e).length < 2) entraQuemEspera(e);
  const finalistas = e.desempate && !presentes(e).some((j) => e.desempate.empatados.includes(j.id));
  const motivo = presentes(e).length < 2 ? 'sozinho' : finalistas ? 'empatados' : null;
  if (motivo) {
    const espera = motivo === 'empatados' ? VALORES.finalistas : null;
    if (e.fase !== 'pausada') e.pausa = { fase: e.fase, restante: e.prazo == null ? null : Math.max(1000, e.prazo - agora), motivo };
    else if (e.pausa.motivo === motivo) return;
    e.pausa.motivo = motivo;
    return fase(e, 'pausada', agora, espera);
  }
  if (e.fase === 'pausada') {
    const p = e.pausa;
    e.pausa = null;
    // leitura cortada no meio recomeça inteira; depois dela, o relógio segue de onde parou
    const cortada = p.fase === 'dica' && e.carta.leitura && p.restante > e.carta.tempo + VALORES.folga;
    fase(e, p.fase, agora, cortada ? (narra(e) ? e.carta.leitura : 0) + e.carta.tempo + VALORES.folga : p.restante);
  }
  if (e.pendencia && !e.jogadores[e.pendencia.quem]?.conectado) return resolve(e, null, agora, sorteio);
  if (e.fase === 'dica' && !devem(e).length) fechaDica(e, agora, sorteio);
}

// ───────── pedidos ─────────
const ZERADO = { pos: 0, erros: 0, deve: 0, protegido: false, dobro: false };
function comando(e, c, agora, sorteio, baralho) {
  const eu = c.quem === 'tv' ? null : e.jogadores[c.quem];
  switch (c.tipo) {
    case 'entrar': {
      if (e.ordem.length >= VALORES.maxJogadores) recusa('sala_cheia');
      const meio = e.fase !== 'sala';
      e.jogadores[c.quem] = { id: c.quem, nome: c.nome, bicho: c.bicho, ...ZERADO, conectado: false, espera: meio };
      // `antes` é o id que este aparelho tinha; quem descobre é o servidor, não o nome
      const teto = meio && c.antes ? e.sairam?.[c.antes] : undefined;
      if (teto != null) { e.jogadores[c.quem].teto = teto; delete e.sairam[c.antes]; }
      e.ordem.push(c.quem);
      return;
    }
    case 'conexao':
      if (eu) eu.conectado = !!c.ligado;
      else if (c.quem === 'tv' && !c.ligado) e.tvSom = false;
      return;
    case 'som': // a TV conta se o som dela funciona
      if (c.quem !== 'tv') recusa('quem');
      e.tvSom = c.ligado === true;
      return;
    case 'perfil': {
      if (!eu) recusa('quem');
      if (c.nome) eu.nome = c.nome;
      if (c.bicho) eu.bicho = c.bicho;
      return;
    }
    case 'sair': {
      if (!eu) recusa('quem');
      const onde = eu.espera ? eu.teto : eu.pos;
      e.ordem.splice(e.ordem.indexOf(eu.id), 1);
      delete e.jogadores[eu.id];
      if (e.fase === 'sala' || e.fase === 'podio') return;
      if (onde != null) (e.sairam ||= {})[eu.id] = onde;
      if (e.fila) e.fila = e.fila.filter((x) => x.id !== eu.id);
      if (e.desempate) {
        e.desempate.empatados = e.desempate.empatados.filter((id) => e.jogadores[id]);
        if (!e.desempate.empatados.length) return encerra(e, lideres(e), agora);
      }
      return;
    }
    case 'config': {
      if (e.fase !== 'sala') recusa('fora_da_sala');
      if (Object.hasOwn(CASAS, c.duracao)) e.cfg.duracao = c.duracao;
      if (typeof c.narradora === 'boolean') e.cfg.narradora = c.narradora;
      if (Array.isArray(c.faixas)) { const f = FAIXAS.filter((x) => c.faixas.includes(x)); if (f.length) e.cfg.faixas = f; }
      return;
    }
    case 'comecar': {
      if (e.fase !== 'sala') recusa('fora_da_sala');
      const n = lista(e).filter((j) => j.conectado).length;
      if (n < 2) recusa('precisa_de_duas_pessoas');
      for (const j of lista(e)) { Object.assign(j, ZERADO, { espera: !j.conectado }); delete j.teto; }
      e.tabuleiro = montaTabuleiro(CASAS[e.cfg.duracao][n], sorteio);
      Object.assign(e, { cartas: 0, sairam: {}, desempate: null, vencedores: null, carta: null, pendencia: null, fila: [], troca: false, demora: 0, ateEspecial: null, especialAntes: null, cenas: {} });
      return fase(e, 'explica', agora, VALORES.explica);
    }
    case 'sala_de_novo': {
      if (e.fase !== 'podio') recusa('fora_do_podio');
      fase(e, 'sala', agora, null);
      e.tabuleiro = null; e.vencedores = null; e.carta = null;
      for (const j of lista(e)) Object.assign(j, ZERADO, { espera: false });
      return;
    }
  }
  // daqui para baixo são jogadas: precisam valer para a fase que está na tela
  if (!eu && !(c.quem === 'tv' && c.tipo === 'pular')) recusa('quem');
  if (c.fase !== e.faseId) recusa('atrasado');
  switch (c.tipo) {
    case 'pular':
      if (e.fase !== 'explica') recusa('fase');
      return novaCarta(e, agora, sorteio, baralho);
    case 'palpite': case 'passar': case 'desistir': {
      if (e.fase !== 'dica') recusa('fase');
      if (!participa(e, eu)) recusa('nao_e_voce');
      if (e.carta.respostas[eu.id]) recusa('ja_respondeu');
      if (c.tipo === 'desistir') { (e.carta.desistiu ||= {})[eu.id] = true; return; }
      if (c.tipo === 'passar') { e.carta.respostas[eu.id] = { passou: true }; return; }
      const texto = [...String(c.texto ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, VALORES.texto).join('');
      if (!/[\p{L}\p{N}]/u.test(texto)) recusa('vazio');
      e.carta.respostas[eu.id] = { texto, certo: julga(texto, baralho.find((x) => x.id === e.carta.id), palavras(baralho)) };
      return; // confereQuedas fecha a dica quando ninguém mais deve
    }
    case 'alvo':
      if (e.fase !== 'alvo') recusa('fase');
      if (e.pendencia.quem !== eu.id) recusa('nao_e_voce');
      if (!e.pendencia.opcoes.includes(c.alvo) || !e.jogadores[c.alvo]) recusa('alvo');
      return resolve(e, c.alvo, agora, sorteio);
  }
  recusa('pedido');
}

// { estado, avisos, erro? }. Nunca altera o estado recebido.
export function aplicar(estado, c, agora, sorteio, baralho) {
  const t = tique(estado, agora, sorteio, baralho);
  if (c.id && t.estado.feitos.includes(c.quem + ':' + c.id)) return t; // toque repetido
  const e = copia(t.estado);
  e.avisos = [];
  try {
    comando(e, c, agora, sorteio, baralho);
    confereQuedas(e, agora, sorteio);
  } catch (erro) {
    if (!(erro instanceof Recusa)) throw erro;
    return { estado: t.estado, avisos: t.avisos, erro: erro.message };
  }
  if (c.id) { e.feitos.push(c.quem + ':' + c.id); if (e.feitos.length > 200) e.feitos.shift(); }
  const avisos = t.avisos.concat(e.avisos);
  delete e.avisos;
  return { estado: e, avisos };
}

// chame quando o prazo vencer
export function tique(estado, agora, sorteio, baralho) {
  if (estado.prazo == null || agora < estado.prazo) return { estado, avisos: [] };
  const e = copia(estado);
  e.avisos = [];
  for (let i = 0; i < 20 && e.prazo != null && agora >= e.prazo; i++) { venceu(e, agora, sorteio, baralho); confereQuedas(e, agora, sorteio); }
  const avisos = e.avisos;
  delete e.avisos;
  return { estado: e, avisos };
}

// depois de o servidor reiniciar: todos caídos, e o tempo que faltava recomeça quando voltarem
export function restaurar(estado, agora, falta) {
  const e = copia(estado);
  for (const j of lista(e)) j.conectado = false;
  e.tvSom = false;
  if (e.prazo != null) e.prazo = agora + Math.max(1000, falta ?? 1000);
  e.avisos = [];
  confereQuedas(e, agora, () => 0);
  delete e.avisos;
  return e;
}

// ───────── o que cada um recebe ─────────
// Monta do zero, só com o permitido. Ninguém recebe a resposta, o texto de uma dica
// fechada nem o palpite de outra pessoa antes da hora; palpite certo nunca é escrito.
export function visao(e, quem, baralho, agora) {
  const eu = quem === 'tv' ? null : e.jogadores[quem];
  const c = e.carta && baralho.find((x) => x.id === e.carta.id), k = e.carta;
  const real = e.fase === 'pausada' ? e.pausa.fase : e.fase;
  const v = {
    fase: e.fase, faseId: e.faseId, restante: e.prazo == null ? null : Math.max(0, e.prazo - agora - (e.fase === 'dica' ? VALORES.folga : 0)),
    cfg: e.cfg, voce: eu ? eu.id : 'tv', cartas: e.cartas,
    jogadores: lista(e).map(({ id, nome, bicho, pos, erros, protegido, dobro, conectado, espera }) => ({ id, nome, bicho, pos, erros, protegido, dobro, conectado, espera })),
    pausa: e.fase === 'pausada' ? e.pausa.motivo : null,
    desempate: e.desempate ? { empatados: e.desempate.empatados } : null,
    vencedores: e.fase === 'podio' ? e.vencedores : null,
    tabuleiro: e.tabuleiro && {
      fim: e.tabuleiro.fim, saidas: e.tabuleiro.saidas,
      casas: Object.fromEntries(Object.entries(e.tabuleiro.casas).filter(([, x]) => x.vista).map(([p, x]) => [p, x.tipo])),
    },
  };
  v.temVoz = baralho.some((x) => x.voz);
  if (!eu) v.tvSom = !!e.tvSom;
  if (!k || !c || real === 'sala' || real === 'podio') return v;
  v.carta = { tipo: c.tipo, faixa: c.faixa, total: VALORES.dicas, k: k.k, vale: k.k ? k.vale : null, ultima: k.ultima, especial: ESPECIAIS.includes(k.especial) ? k.especial : null, dicas: k.ordem.slice(0, k.k).map((i) => c.dicas[i].t) };
  if (real === 'tema') v.temas = [...new Set(baralho.map((x) => x.tipo))].slice(0, 24);
  if (real === 'dica') {
    v.respondeu = Object.keys(k.respostas);
    v.faltam = devem(e).map((j) => j.id);
    // enquanto restante > tempo, a narradora está lendo
    v.tempo = k.tempo;
  }
  v.acertaram = Object.keys(k.acertos).filter((id) => e.jogadores[id]);
  v.desistiram = Object.keys(k.desistiu || {}).filter((id) => e.jogadores[id]);
  if (real === 'portas') v.portas = k.rodada;
  if (k.mostrada) { v.resposta = c.resposta; v.pontos = k.acertos; v.largada = !!k.largada; }
  if (e.pendencia) v.pendencia = { tipo: e.pendencia.tipo, quem: e.pendencia.quem, opcoes: e.pendencia.opcoes };
  if (eu && real === 'dica') { const r = k.respostas[eu.id]; v.meu = { joga: participa(e, eu), passou: !!r?.passou, texto: r?.texto || null }; }
  return v;
}
