// Regras do "Adivinha Aí!". Puro: sem rede, sem relógio e sem sorteio próprios.
// Hora (ms) e sorteio (() => [0,1)) entram por parâmetro, para dar para testar.
// O estado guarda só o id da carta e a ordem dos 20 itens, nunca os textos.

// ───────── tudo o que se ajusta fica aqui ─────────
export const VALORES = {
  numeros: 20, dicas: 15,
  escolha: 10_000, contagem: 10_000, tolerancia: 2_000, ficha: 10_000,
  confirmar: 3_000, confirmarAcerto: 5_000, finalistas: 120_000, julgar: 10_000, alvo: 10_000, revelada: 8_000, fimCarta: 6_000,
  abrir: 45_000, abrirAviso: 15_000, explica: 10000, porSurpresa: 4000, porEscolha: 1500, leitorCaiu: 20_000,
  pontosBase: 21, acertoMinimo: 5, leitorMaximo: 10, leitorSemAcerto: 5, avanceEvento: 3, voltarEvento: 5,
  maxFichas: 2, maxJogadores: 12, desempateCartas: 3,
  casasSemSurpresa: 8, umaOcultaACada: 5, umaVisivelACada: 15, saidaTunelACada: 8,
  carona: 3, mala: 4, vento: 5, presente: 3, maisPalpiteEmDupla: 2,
};

export const EVENTOS = ['trocar', 'voltar', 'avancar', 'perder', 'palpite'];

// peso de cada surpresa no sorteio do tabuleiro
export const SURPRESAS = {
  palpite: 10, carona: 10, mala: 10, vento: 10, ima: 8, tunel: 8, passaporte: 8, dado: 12, dobro: 10, presente: 10,
};

// casas por duração e número de pessoas (calculado em adivinha/teste/simulador.mjs)
export const CASAS = {
  rapida: [40, 40, 40, 35, 30, 30, 30, 30, 30, 30, 30, 30, 30], // nunca menos de 30: com 20, um acerto já venceria
  normal: [80, 80, 80, 65, 55, 45, 45, 40, 40, 40, 40, 35, 35],
  longa: [125, 125, 125, 95, 80, 70, 60, 55, 50, 45, 45, 45, 45],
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

export function novoEstado(cfg = {}) {
  return {
    fase: 'sala', faseId: 1, prazo: null,
    cfg: { duracao: 'normal', faixas: FAIXAS.slice(), ...cfg },
    jogadores: {}, ordem: [], vistas: [], feitos: [],
    tabuleiro: null, carta: null, cartas: 0, leitor: null, vez: null,
  };
}

const lista = (e) => e.ordem.map((id) => e.jogadores[id]);
const jogando = (e) => lista(e).filter((j) => !j.espera);
const presentes = (e) => jogando(e).filter((j) => j.conectado);
const dicasAbertas = (e) => e.carta ? e.carta.abertas.filter((n) => e.carta.itens[n - 1].dica !== undefined).length : 0;
const fechados = (e) => e.carta.itens.map((_, i) => i + 1).filter((n) => !e.carta.abertas.includes(n));

function fase(e, nome, agora, dura) {
  e.fase = nome; e.faseId++; e.prazo = dura == null ? null : agora + dura;
}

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
  const c = um(sorteio, novas);
  e.vistas.push(c.id); // quem lê vê a resposta agora: a carta conta como vista mesmo se for descartada
  return c;
}

// a roda é a ordem de jogo (embaralhada a cada partida); `ordem` é a de chegada na sala
const roda = (e) => e.roda || e.ordem;
function depoisDe(e, id, serve) {
  const r = roda(e), i = r.indexOf(id);
  for (let k = 1; k <= r.length; k++) {
    const j = e.jogadores[r[(i + k) % r.length]];
    if (j && serve(j)) return j.id;
  }
  return null;
}

function proximoLeitor(e, sorteio) {
  const querem = presentes(e).filter((j) => !j.naoLe);
  const base = querem.length ? querem : presentes(e);
  if (!base.length) return null;
  if (!e.ultimoLeitor) return um(sorteio, base).id;
  return depoisDe(e, e.ultimoLeitor, (j) => base.includes(j));
}

const podeSerVez = (e) => (j) => j.id !== e.leitor && !j.espera && j.conectado && (!e.desempate || e.desempate.empatados.includes(j.id));

// a casa de quem está em último conta só quem está ligado
function ultimaCasa(e) {
  const l = presentes(e).length ? presentes(e) : jogando(e);
  return l.length ? Math.min(...l.map((j) => j.pos)) : 0;
}
// quem esperava (entrou no meio, ou estava desligado) entra na casa do último,
// e quem saiu e voltou (`teto`) nunca entra à frente de onde estava
function entraQuemEspera(e) {
  const min = ultimaCasa(e);
  for (const j of lista(e)) {
    if (!j.espera || !j.conectado) continue;
    j.espera = false; j.pos = j.teto == null ? min : Math.min(min, j.teto);
    delete j.teto;
  }
}
// os empatados saíram: fica com quem sobrou deles, ou com quem estiver mais longe
function vencedoresQueFicaram(e) {
  const d = e.desempate.empatados.filter((id) => e.jogadores[id]);
  if (d.length) return d;
  const l = jogando(e).length ? jogando(e) : lista(e);
  const max = Math.max(...l.map((j) => j.pos));
  return l.filter((j) => j.pos === max).map((j) => j.id);
}

function novaCarta(e, agora, sorteio, baralho) {
  entraQuemEspera(e);
  e.fila = []; e.pendencia = null; e.desfaz = null; e.juiz = null; e.resultado = null; e.descartada = false;

  const d = e.desempate;
  if (d) {
    d.empatados = d.empatados.filter((id) => e.jogadores[id]);
    if (d.empatados.length < 2) return encerra(e, vencedoresQueFicaram(e), agora);
    const fora = presentes(e).filter((j) => !d.empatados.includes(j.id));
    d.pontua = !fora.length;
    const querem = fora.filter((j) => !j.naoLe);
    const base = fora.length ? (querem.length ? querem : fora) : presentes(e).filter((j) => !j.naoLe);
    let podem = base.length ? base : presentes(e);
    if (podem.length > 1) podem = podem.filter((j) => j.id !== d.leu); // outra pessoa lendo
    e.leitor = d.leu = um(sorteio, podem).id;
  } else {
    e.leitor = proximoLeitor(e, sorteio);
    e.ultimoLeitor = e.leitor;
  }
  const c = sorteiaCarta(e, sorteio, baralho);
  const dicas = c.dicas.map((_, i) => ({ dica: i }));
  e.carta = {
    id: c.id, abertas: [], lendo: null,
    itens: embaralha(sorteio, d ? dicas : dicas.concat(EVENTOS.map((ev) => ({ evento: ev })))),
  };
  e.cartas++;
  // a vez continua de onde parou; na primeira carta, começa depois de quem lê
  e.vez = e.ultimaVez && e.jogadores[e.ultimaVez] ? e.ultimaVez : e.leitor;
  passaVez(e, agora, sorteio);
}

function passaVez(e, agora, sorteio) {
  e.juiz = null; e.pendencia = null; e.carta.lendo = null;
  if (!fechados(e).length) return ninguem(e, agora);
  const prox = depoisDe(e, e.vez, podeSerVez(e));
  if (!prox) return descarta(e, agora, sorteio); // ninguém para jogar
  e.vez = prox;
  const j = e.jogadores[prox];
  e.restam = j.dobro && !e.desempate ? 2 : 1;
  j.dobro = false;
  e.palpites = 1;
  fase(e, 'escolha', agora, VALORES.escolha);
}

function abreEscolha(e, n, agora) {
  e.ultimaVez = e.vez;
  e.carta.lendo = n;
  fase(e, 'leitura', agora, VALORES.abrir);
}

function abre(e, agora, sorteio) {
  const n = e.carta.lendo, item = e.carta.itens[n - 1];
  e.carta.lendo = null;
  e.desfaz = null; // o desfazer vale até o próximo número abrir
  e.carta.abertas.push(n);
  e.restam--;
  if (item.dica !== undefined) return depoisDoItem(e, agora, sorteio);
  evento(e, item.evento, agora, sorteio);
}

function depoisDoItem(e, agora, sorteio) {
  if (e.restam > 0 && fechados(e).length) return fase(e, 'escolha', agora, VALORES.escolha);
  if (!dicasAbertas(e)) { // sem dica na mesa não há o que palpitar
    aviso(e, { tipo: 'nada', motivo: 'sem_dica' });
    return passaVez(e, agora, sorteio);
  }
  fase(e, 'contagem', agora, VALORES.contagem);
}

// ───────── eventos da carta ─────────
function anda(j, n) { j.pos = Math.max(0, j.pos + n); }
const aviso = (e, o) => { e.avisos.push(o); };

// conta para as telas quem andou e de onde para onde, na ordem em que aconteceu
function mexe(e, causa, fn) {
  const antes = lista(e).map((j) => [j, j.pos]);
  const r = fn();
  const passos = antes.filter(([j, de]) => j.pos !== de).map(([j, de]) => ({ id: j.id, de, ate: j.pos }));
  if (passos.length) aviso(e, { tipo: 'anda', causa, passos });
  return r;
}

// devolve true se a proteção segurou (e foi gasta)
function protegido(e, alvo) {
  if (!alvo.protegido) return false;
  alvo.protegido = false;
  aviso(e, { tipo: 'protegido', quem: alvo.id });
  return true;
}

function outros(e, id) { return presentes(e).filter((j) => j.id !== id); }

function evento(e, nome, agora, sorteio) {
  const eu = e.jogadores[e.vez];
  aviso(e, { tipo: 'evento', evento: nome, quem: eu.id });
  if (nome === 'avancar') { mexe(e, 'avancar', () => anda(eu, VALORES.avanceEvento)); return depoisDoItem(e, agora, sorteio); }
  if (nome === 'perder') return passaVez(e, agora, sorteio);
  if (nome === 'palpite') {
    if (jogando(e).length > 2) eu.fichas = Math.min(VALORES.maxFichas, eu.fichas + 1);
    else e.palpites = 2;
    return depoisDoItem(e, agora, sorteio);
  }
  let alvos = outros(e, eu.id);
  if (nome === 'trocar') {
    const primeiro = eu.pos >= Math.max(...jogando(e).map((j) => j.pos));
    const diferentes = alvos.filter((j) => (primeiro ? j.pos < eu.pos : j.pos !== eu.pos));
    if (!diferentes.length) { aviso(e, { tipo: 'nada', motivo: 'troca_mesma_casa' }); return depoisDoItem(e, agora, sorteio); }
    alvos = diferentes;
  }
  pedeAlvo(e, { tipo: nome, quem: eu.id, opcoes: alvos.map((j) => j.id), origem: 'evento' }, agora, sorteio);
}

function pedeAlvo(e, p, agora, sorteio) {
  e.pendencia = p;
  fase(e, p.tipo === 'dado' ? 'dado' : 'alvo', agora, VALORES.alvo);
  const j = e.jogadores[p.quem];
  if (!j.conectado) resolve(e, null, agora, sorteio);
}

// alvo null = o servidor sorteia
function resolve(e, alvoId, agora, sorteio) {
  const p = e.pendencia, eu = e.jogadores[p.quem];
  e.pendencia = null;
  if (!eu) { /* saiu: nada a fazer */ }
  else if (p.tipo === 'dado') {
    const n = 1 + inteiro(sorteio, 6);
    aviso(e, { tipo: 'dado', quem: eu.id, valor: n });
    mexe(e, 'dado', () => anda(eu, n));
  } else {
    const validos = p.opcoes.filter((id) => e.jogadores[id]);
    const alvo = e.jogadores[alvoId || um(sorteio, validos)];
    if (alvo) {
      aviso(e, { tipo: 'alvo', acao: p.tipo, quem: eu.id, alvo: alvo.id, sorteado: !alvoId });
      mexe(e, p.tipo, () => {
        if (p.tipo === 'trocar') { if (!(alvo.pos > eu.pos && protegido(e, alvo))) [eu.pos, alvo.pos] = [alvo.pos, eu.pos]; }
        else if (p.tipo === 'voltar') { if (!protegido(e, alvo)) anda(alvo, -VALORES.voltarEvento); }
        else if (p.tipo === 'carona') { anda(eu, VALORES.carona); anda(alvo, VALORES.carona); }
        else if (p.tipo === 'presente') anda(alvo, VALORES.presente);
      });
    }
  }
  if (p.origem === 'evento') return depoisDoItem(e, agora, sorteio);
  surpresas(e, agora, sorteio);
}

// ───────── casas com surpresa ─────────
function surpresas(e, agora, sorteio) {
  while (e.fila.length) {
    // vale a casa em que parou pelos pontos, mesmo que outra surpresa já tenha mexido na pessoa
    const { id, casa: onde } = e.fila.shift();
    const eu = e.jogadores[id];
    if (!eu) continue;
    const casa = e.tabuleiro.casas[onde];
    if (!casa) continue;
    casa.vista = true;
    const t = casa.tipo;
    aviso(e, { tipo: 'surpresa', surpresa: t, quem: eu.id, casa: onde });
    if (t === 'palpite') {
      if (jogando(e).length > 2) eu.fichas = Math.min(VALORES.maxFichas, eu.fichas + 1);
      else mexe(e, t, () => anda(eu, VALORES.maisPalpiteEmDupla));
    } else if (t === 'mala') mexe(e, t, () => anda(eu, -VALORES.mala));
    else if (t === 'vento') {
      const min = ultimaCasa(e);
      mexe(e, t, () => (presentes(e).length ? presentes(e) : jogando(e)).filter((j) => j.pos === min).forEach((j) => anda(j, VALORES.vento)));
    } else if (t === 'ima') {
      const longe = outros(e, eu.id).filter((j) => j.pos !== eu.pos);
      if (!longe.length) { aviso(e, { tipo: 'nada', motivo: 'ima_sem_alvo' }); continue; }
      const d = Math.min(...longe.map((j) => Math.abs(j.pos - eu.pos)));
      const alvo = um(sorteio, longe.filter((j) => Math.abs(j.pos - eu.pos) === d));
      aviso(e, { tipo: 'alvo', acao: 'ima', quem: eu.id, alvo: alvo.id, sorteado: false });
      if (!(alvo.pos > eu.pos && protegido(e, alvo))) mexe(e, t, () => { alvo.pos = eu.pos; }); // só é ruim para quem volta
    } else if (t === 'tunel') {
      const saida = e.tabuleiro.saidas.find((p) => p > eu.pos);
      if (saida) mexe(e, t, () => { eu.pos = saida; }); else aviso(e, { tipo: 'nada', motivo: 'tunel_sem_saida' });
    } else if (t === 'passaporte') eu.protegido = true;
    else if (t === 'dobro') eu.dobro = true;
    else if (t === 'dado') return pedeAlvo(e, { tipo: 'dado', quem: eu.id, opcoes: [], origem: 'casa' }, agora, sorteio);
    else {
      const alvos = outros(e, eu.id);
      if (!alvos.length) continue;
      return pedeAlvo(e, { tipo: t, quem: eu.id, opcoes: alvos.map((j) => j.id), origem: 'casa' }, agora, sorteio);
    }
  }
  fimDaCarta(e, agora);
}

// ───────── fim de carta e de partida ─────────
const valeAcertar = (abertos) => Math.max(VALORES.acertoMinimo, VALORES.pontosBase - abertos);
function acerto(e, pid, agora) {
  const n = e.carta.abertas.length, quem = e.jogadores[pid], leitor = e.jogadores[e.leitor];
  e.juiz = null; e.desfaz = null; e.pendencia = null; e.carta.lendo = null;
  const pontua = !e.desempate || e.desempate.pontua;
  const pts = pontua ? valeAcertar(n) : 0, ptsLeitor = pontua ? Math.min(VALORES.leitorMaximo, n) : 0;
  mexe(e, 'pontos', () => { anda(quem, pts); anda(leitor, ptsLeitor); });
  e.resultado = { acertou: pid, pontos: pts, leitor: e.leitor, pontosLeitor: ptsLeitor, abertos: n };
  e.fila = e.desempate ? [] : [quem, leitor].map((j) => ({ id: j.id, casa: j.pos }));
  fase(e, 'revelada', agora, VALORES.revelada);
}

function ninguem(e, agora) {
  const leitor = e.jogadores[e.leitor], d = e.desempate;
  e.juiz = null; e.desfaz = null; e.carta.lendo = null;
  // na carta final ninguém anda por ter lido: só um acerto decide
  const pts = d ? 0 : VALORES.leitorSemAcerto;
  mexe(e, 'pontos', () => anda(leitor, pts));
  e.resultado = { acertou: null, pontos: 0, leitor: e.leitor, pontosLeitor: pts, abertos: e.carta.abertas.length };
  e.fila = d ? [] : [{ id: leitor.id, casa: leitor.pos }];
  fase(e, 'revelada', agora, VALORES.revelada);
}

// cada surpresa mostrada nesta mensagem precisa de tempo na tela antes da carta seguinte
function fimDaCarta(e, agora) {
  const conta = (tipos) => e.avisos.filter((a) => tipos.includes(a.tipo)).length;
  fase(e, 'fim_carta', agora, VALORES.fimCarta + conta(['surpresa']) * VALORES.porSurpresa + conta(['alvo', 'dado']) * VALORES.porEscolha);
}

function encerra(e, vencedores, agora) {
  fase(e, 'podio', agora, null);
  e.vencedores = vencedores; e.desempate = null; e.carta = null; e.resultado = null; e.leitor = null; e.vez = null;
}

const semEmpatado = (e) => !!e.desempate && !e.desempate.empatados.some((id) => e.jogadores[id]?.conectado);

function proximaCarta(e, agora, sorteio, baralho) {
  if (e.contado) { e.contado = false; return novaCarta(e, agora, sorteio, baralho); }
  const d = e.desempate;
  if (d && !e.descartada) {
    const r = e.resultado;
    if (r.acertou) return encerra(e, [r.acertou], agora);
    if (++d.semAcerto >= VALORES.desempateCartas) return encerra(e, d.empatados, agora);
  } else if (!d) {
    const passaram = jogando(e).filter((j) => j.pos >= e.tabuleiro.fim);
    if (passaram.length) {
      const max = Math.max(...passaram.map((j) => j.pos));
      const melhores = passaram.filter((j) => j.pos === max).map((j) => j.id);
      if (melhores.length === 1) return encerra(e, melhores, agora);
      e.desempate = { empatados: melhores, pontua: false, semAcerto: 0 };
    }
  }
  if (semEmpatado(e)) { // o resultado desta carta já foi contado; a próxima espera
    e.contado = true;
    return fase(e, 'fim_carta', agora, VALORES.fimCarta);
  }
  novaCarta(e, agora, sorteio, baralho);
}

// a carta some sem mostrar a resposta (quem lê caiu ou saiu)
function descarta(e, agora, sorteio) {
  e.descartada = true; e.juiz = null; e.pendencia = null; e.desfaz = null; e.resultado = null; e.fila = [];
  e.carta.lendo = null;
  aviso(e, { tipo: 'carta_descartada' });
  fase(e, 'fim_carta', agora, VALORES.fimCarta);
}

// ───────── julgamento ─────────
const JULGANDO = ['contagem', 'tolerancia', 'ficha', 'ficha_tolerancia', 'julgar'];
const DA_PARA_DESFAZER = ['confirmando', 'escolha', 'leitura', 'contagem', 'tolerancia', 'ficha', 'ficha_tolerancia'];
const quemResponde = (e) => e.juiz ? e.juiz.quem : e.vez;

function acertou(e, agora) {
  const de = e.fase, restante = e.prazo - agora;
  e.confirma = { veredito: 'acertou', quem: quemResponde(e), de, restante };
  fase(e, 'confirmando', agora, VALORES.confirmarAcerto);
}

function voltaDaFicha(e, agora) {
  const v = e.juiz.volta;
  e.juiz = null;
  fase(e, v.fase, agora, Math.max(1000, v.restante));
}

function errou(e, agora, sorteio) {
  const quem = quemResponde(e);
  if (e.juiz) { // ficha: perde só a ficha
    e.desfaz = { juiz: copia(e.juiz), vez: e.vez, restam: e.restam, palpites: e.palpites };
    return voltaDaFicha(e, agora);
  }
  // o último número: confirmar antes, porque a resposta aparece para todos
  if (!fechados(e).length && e.palpites <= 1) {
    e.confirma = { veredito: 'ninguem', quem, de: e.fase, restante: (e.prazo || agora) - agora };
    return fase(e, 'confirmando', agora, VALORES.confirmar);
  }
  const desfaz = { juiz: null, vez: e.vez, restam: e.restam, palpites: e.palpites };
  if (e.palpites > 1) { e.palpites--; fase(e, 'contagem', agora, VALORES.contagem); }
  else {
    const prox = depoisDe(e, e.vez, podeSerVez(e));
    desfaz.dobro = prox ? { id: prox, valor: e.jogadores[prox].dobro } : null;
    passaVez(e, agora, sorteio);
  }
  e.desfaz = desfaz;
}

function desfaz(e, agora) {
  if (e.fase === 'confirmando') {
    const c = e.confirma;
    e.confirma = null;
    if (c.de === 'contagem' || c.de === 'ficha') return fase(e, c.de, agora, Math.max(1000, c.restante));
    return fase(e, 'julgar', agora, VALORES.julgar);
  }
  const d = e.desfaz;
  if (!d) recusa('nada_para_desfazer');
  e.desfaz = null;
  // a fase de agora é para onde se volta depois de julgar de novo
  let volta = { fase: e.fase, restante: e.prazo - agora };
  if (e.juiz) { // uma ficha em andamento é devolvida
    const dono = e.jogadores[e.juiz.quem];
    if (dono) dono.fichas = Math.min(VALORES.maxFichas, dono.fichas + 1);
    volta = e.juiz.volta;
    e.juiz = null;
  }
  if (d.juiz) {
    d.juiz.volta = volta;
    e.juiz = d.juiz;
  } else {
    if (d.dobro && e.jogadores[d.dobro.id]) e.jogadores[d.dobro.id].dobro = d.dobro.valor;
    e.vez = e.ultimaVez = d.vez; e.restam = d.restam; e.palpites = d.palpites;
    e.carta.lendo = null; // o número que estava sendo lido volta a ficar fechado
  }
  fase(e, 'julgar', agora, VALORES.julgar);
}

// ───────── tempo ─────────
function venceu(e, agora, sorteio, baralho) {
  switch (e.fase) {
    case 'escolha': return abreEscolha(e, um(sorteio, fechados(e)), agora);
    case 'leitura': return abre(e, agora, sorteio);
    case 'contagem': aviso(e, { tipo: 'alarme' }); return fase(e, 'tolerancia', agora, VALORES.tolerancia);
    case 'ficha': aviso(e, { tipo: 'alarme' }); return fase(e, 'ficha_tolerancia', agora, VALORES.tolerancia);
    case 'tolerancia': case 'ficha_tolerancia': case 'julgar': return errou(e, agora, sorteio);
    case 'confirmando': {
      const c = e.confirma;
      e.confirma = null;
      return c.veredito === 'acertou' ? acerto(e, c.quem, agora) : ninguem(e, agora);
    }
    case 'alvo': case 'dado': return resolve(e, null, agora, sorteio);
    case 'revelada': return surpresas(e, agora, sorteio);
    case 'explica': return novaCarta(e, agora, sorteio, baralho);
    case 'fim_carta': return proximaCarta(e, agora, sorteio, baralho);
    case 'pausada': { // têm prazo: quem lê caiu, a espera depois de um reinício e os finalistas sumidos
      if (e.pausa.motivo === 'empatados') { // não voltaram: dividem a vitória
        e.pausa = null;
        return encerra(e, vencedoresQueFicaram(e), agora);
      }
      if (e.pausa.motivo === 'volta') {
        e.voltando = null; // quem não voltou passa a contar como caído
        if (e.jogadores[e.leitor]?.conectado) { e.prazo = null; return; } // confereQuedas retoma
      }
      e.pausa = null;
      return descarta(e, agora, sorteio);
    }
    default: e.prazo = null;
  }
}

// pausa quando sobra uma pessoa ou quando quem lê cai; volta de onde parou
const PRECISA_LEITOR = ['escolha', 'leitura', 'contagem', 'tolerancia', 'ficha', 'ficha_tolerancia', 'julgar'];
function confereQuedas(e, agora, sorteio) {
  if (e.fase === 'sala' || e.fase === 'podio') return;
  // 1. quem esperava destrava a partida que ficaria com uma pessoa só
  if (presentes(e).length < 2) entraQuemEspera(e);
  const sozinho = presentes(e).length < 2;
  const leitor = e.jogadores[e.leitor];
  const semLeitor = !!e.carta && !e.descartada && (!leitor || !leitor.conectado);
  const faseReal = e.fase === 'pausada' ? e.pausa.fase : e.fase;
  // depois de um reinício, espera um pouco por quem estava jogando antes de dar como caído
  let volta = false;
  if (e.voltando && !sozinho) {
    const precisa = PRECISA_LEITOR.includes(faseReal) ? [e.leitor, e.vez, e.juiz?.quem] : [];
    volta = precisa.concat(e.pendencia?.quem).some((id) => e.voltando.includes(id) && !e.jogadores[id]?.conectado);
    if (!volta) e.voltando = null;
  }
  const motivo = sozinho ? 'sozinho' : semEmpatado(e) ? 'empatados' : volta ? 'volta' : semLeitor && PRECISA_LEITOR.includes(faseReal) ? 'leitor' : null;

  if (motivo) {
    const espera = motivo === 'sozinho' ? null : motivo === 'empatados' ? VALORES.finalistas : VALORES.leitorCaiu;
    if (e.fase !== 'pausada') {
      e.pausa = { fase: e.fase, restante: e.prazo == null ? null : Math.max(0, e.prazo - agora), motivo };
      fase(e, 'pausada', agora, espera);
    } else if (e.pausa.motivo !== motivo) {
      e.pausa.motivo = motivo;
      fase(e, 'pausada', agora, espera);
    }
    return;
  }
  if (e.fase === 'pausada') {
    const p = e.pausa;
    e.pausa = null;
    fase(e, p.fase, agora, p.restante);
  }
  // a pessoa da vez (ou quem escolhe um alvo, ou quem usou a ficha) caiu;
  // depois de cada saída, confere de novo, porque a fase mudou
  const caiu = (id) => !e.jogadores[id]?.conectado;
  if (e.pendencia && caiu(e.pendencia.quem)) resolve(e, null, agora, sorteio);
  else if (e.juiz && caiu(e.juiz.quem) && ['ficha', 'ficha_tolerancia', 'julgar'].includes(e.fase)) voltaDaFicha(e, agora);
  else if (e.fase === 'leitura' && caiu(e.vez)) abre(e, agora, sorteio); // o número já estava sendo lido: vale
  else if (['escolha', 'contagem', 'tolerancia'].includes(e.fase) && caiu(e.vez)) { e.desfaz = null; passaVez(e, agora, sorteio); }
  else return;
  confereQuedas(e, agora, sorteio);
}

// ───────── pedidos ─────────
function exigeSala(e) { if (e.fase !== 'sala') recusa('fora_da_sala'); }

function comando(e, c, agora, sorteio, baralho) {
  const eu = c.quem === 'tv' ? null : e.jogadores[c.quem];
  switch (c.tipo) {
    case 'entrar': {
      if (e.ordem.length >= VALORES.maxJogadores) recusa('sala_cheia');
      const meio = e.fase !== 'sala';
      e.jogadores[c.quem] = { id: c.quem, nome: c.nome, bicho: c.bicho, pos: 0, fichas: 0, protegido: false, dobro: false, naoLe: false, conectado: false, espera: meio };
      // `antes` é o id que este aparelho tinha; quem descobre é o servidor, não o nome
      const teto = meio && c.antes ? e.sairam?.[c.antes] : undefined;
      if (teto != null) { e.jogadores[c.quem].teto = teto; delete e.sairam[c.antes]; }
      e.ordem.push(c.quem);
      if (e.roda) e.roda.push(c.quem);
      return;
    }
    case 'conexao': { if (eu) eu.conectado = !!c.ligado; return; }
    case 'perfil': {
      if (!eu) recusa('quem');
      if (c.nome) eu.nome = c.nome;
      if (c.bicho) eu.bicho = c.bicho;
      return;
    }
    case 'nao_leio': { if (!eu) recusa('quem'); eu.naoLe = !!c.valor; return; }
    case 'sair': {
      if (!eu) recusa('quem');
      const real = () => (e.fase === 'pausada' ? e.pausa.fase : e.fase);
      // um "acertou" que já foi dito vale, mesmo que alguém saia na confirmação
      if (real() === 'confirmando' && e.confirma.veredito === 'acertou' && e.confirma.quem !== eu.id) {
        const quem = e.confirma.quem;
        e.confirma = null; e.pausa = null;
        acerto(e, quem, agora);
      }
      const aberta = !!e.carta && !e.resultado && !e.descartada && !['sala', 'podio', 'fim_carta'].includes(real());
      const eraLeitor = aberta && e.leitor === eu.id, eraVez = aberta && e.vez === eu.id;
      // guarda o lugar na roda para a vez e a leitura continuarem de onde estavam
      const r = roda(e), i = r.indexOf(eu.id), antes = r[(i - 1 + r.length) % r.length];
      const anterior = antes !== eu.id ? antes : null;
      // quem sai ainda esperando guarda o limite que já trazia
      const onde = eu.espera ? eu.teto : eu.pos;
      if (e.fase !== 'sala' && e.fase !== 'podio' && onde != null) (e.sairam ||= {})[eu.id] = onde;
      e.ordem.splice(e.ordem.indexOf(eu.id), 1);
      if (e.roda) e.roda.splice(e.roda.indexOf(eu.id), 1);
      delete e.jogadores[eu.id];
      if (e.ultimoLeitor === eu.id) e.ultimoLeitor = anterior;
      if (e.ultimaVez === eu.id) e.ultimaVez = anterior;
      if (e.fase === 'sala' || e.fase === 'podio') return;
      if (e.fila) e.fila = e.fila.filter((x) => x.id !== eu.id);
      e.desfaz = null;
      if (e.desempate) {
        e.desempate.empatados = e.desempate.empatados.filter((id) => e.jogadores[id]);
        if (!e.desempate.empatados.length) { e.pausa = null; e.confirma = null; e.pendencia = null; e.juiz = null; return encerra(e, vencedoresQueFicaram(e), agora); }
      }
      if (eraLeitor) { e.pausa = null; e.confirma = null; return descarta(e, agora, sorteio); }
      if (eraVez) { e.pausa = null; e.confirma = null; e.vez = antes; return passaVez(e, agora, sorteio); }
      if (e.confirma?.quem === eu.id) { e.confirma = null; return fase(e, 'julgar', agora, VALORES.julgar); }
      return; // alvo pendente de quem saiu é sorteado por confereQuedas
    }
    case 'config': {
      exigeSala(e);
      if (Object.hasOwn(CASAS, c.duracao)) e.cfg.duracao = c.duracao;
      if (Array.isArray(c.faixas)) {
        const f = FAIXAS.filter((x) => c.faixas.includes(x));
        if (f.length) e.cfg.faixas = f;
      }
      return;
    }
    case 'comecar': {
      exigeSala(e);
      const p = presentes(e);
      if (p.length < 2) recusa('precisa_de_duas_pessoas');
      if (!p.some((j) => !j.naoLe)) recusa('ninguem_quer_ler');
      for (const j of lista(e)) { Object.assign(j, { pos: 0, fichas: 0, protegido: false, dobro: false, espera: !j.conectado }); delete j.teto; }
      e.roda = embaralha(sorteio, e.ordem);
      e.sairam = {}; e.ultimaVez = null;
      e.tabuleiro = montaTabuleiro(CASAS[e.cfg.duracao][p.length], sorteio);
      e.cartas = 0; e.ultimoLeitor = null; e.desempate = null; e.vencedores = null;
      // a explicação vem antes da primeira carta, para os prazos dela não correrem por baixo
      Object.assign(e, { carta: null, leitor: null, vez: null, resultado: null, descartada: false, pendencia: null, juiz: null, confirma: null, desfaz: null, fila: [], contado: false });
      return fase(e, 'explica', agora, VALORES.explica);
    }
    case 'sala_de_novo': {
      if (e.fase !== 'podio') recusa('fora_do_podio');
      fase(e, 'sala', agora, null);
      e.tabuleiro = null; e.vencedores = null;
      for (const j of lista(e)) Object.assign(j, { pos: 0, fichas: 0, protegido: false, dobro: false, espera: false });
      return;
    }
  }

  // daqui para baixo são jogadas: precisam valer para a fase que está na tela
  if (c.tipo === 'pular') { // a TV também pode
    if (!eu && c.quem !== 'tv') recusa('quem');
    if (c.fase !== e.faseId) recusa('atrasado');
    if (e.fase !== 'explica') recusa('fase');
    return novaCarta(e, agora, sorteio, baralho);
  }
  if (!eu) recusa('quem');
  if (c.fase !== e.faseId) recusa('atrasado');
  const sou = (id) => { if (eu.id !== id) recusa('nao_e_voce'); };
  switch (c.tipo) {
    case 'escolher':
      if (e.fase !== 'escolha') recusa('fase');
      sou(e.vez);
      if (!fechados(e).includes(c.numero)) recusa('numero');
      return abreEscolha(e, c.numero, agora);
    case 'abrir':
      if (e.fase !== 'leitura') recusa('fase');
      sou(e.leitor);
      return abre(e, agora, sorteio);
    case 'acertou':
      if (!JULGANDO.includes(e.fase)) recusa('fase');
      sou(e.leitor);
      return acertou(e, agora);
    case 'errou':
      if (!JULGANDO.includes(e.fase)) recusa('fase');
      sou(e.leitor);
      return errou(e, agora, sorteio);
    case 'confirmar':
      if (e.fase !== 'confirmando') recusa('fase');
      sou(e.leitor);
      return venceu(e, agora, sorteio, baralho);
    case 'desfazer':
      if (!DA_PARA_DESFAZER.includes(e.fase)) recusa('fase');
      sou(e.leitor);
      return desfaz(e, agora);
    case 'alvo':
      if (e.fase !== 'alvo') recusa('fase');
      sou(e.pendencia.quem);
      if (!e.pendencia.opcoes.includes(c.alvo) || !e.jogadores[c.alvo]) recusa('alvo');
      return resolve(e, c.alvo, agora, sorteio);
    case 'rolar':
      if (e.fase !== 'dado') recusa('fase');
      sou(e.pendencia.quem);
      return resolve(e, null, agora, sorteio);
    case 'ficha': {
      if (!podeFicha(e, eu)) recusa('ficha');
      const volta = { fase: e.fase, restante: e.prazo - agora };
      eu.fichas--;
      e.juiz = { quem: eu.id, volta };
      aviso(e, { tipo: 'ficha', quem: eu.id });
      return fase(e, 'ficha', agora, VALORES.ficha);
    }
    default: recusa('pedido');
  }
}

export function podeFicha(e, j) {
  return !e.desempate && (e.fase === 'escolha' || e.fase === 'contagem') && j.fichas > 0 && j.id !== e.leitor && !j.espera && j.conectado && dicasAbertas(e) > 0;
}

// Aplica um pedido. O prazo que já venceu vale antes dele. Recusado: fica só o
// que o tempo fez, com o motivo em `erro`.
export function aplicar(estado, c, agora, sorteio, baralho) {
  if (c.id && estado.feitos.includes(c.quem + ':' + c.id)) return { estado, avisos: [], repetido: true };
  const t = tique(estado, agora, sorteio, baralho);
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

function avanca(e, agora, sorteio, baralho) {
  for (let i = 0; i < 20 && e.prazo != null && agora >= e.prazo; i++) {
    venceu(e, agora, sorteio, baralho);
    confereQuedas(e, agora, sorteio);
  }
}

// chame quando o prazo vencer
export function tique(estado, agora, sorteio, baralho) {
  if (estado.prazo == null || agora < estado.prazo) return { estado, avisos: [] };
  const e = copia(estado);
  e.avisos = [];
  avanca(e, agora, sorteio, baralho);
  const avisos = e.avisos;
  delete e.avisos;
  return { estado: e, avisos };
}

// depois de o servidor reiniciar: todos caídos, e o tempo que faltava recomeça
export function restaurar(estado, agora, falta) {
  const e = copia(estado);
  e.voltando = lista(e).filter((j) => j.conectado).map((j) => j.id);
  for (const j of lista(e)) j.conectado = false;
  if (e.prazo != null) e.prazo = agora + Math.max(1000, falta ?? 1000);
  e.avisos = [];
  confereQuedas(e, agora, () => 0);
  delete e.avisos;
  return e;
}

function faltam(e, eu) {
  const serve = podeSerVez(e);
  if (e.vez === eu.id || !serve(eu)) return null;
  for (let id = e.vez, n = 1; n <= VALORES.maxJogadores; n++) {
    id = depoisDe(e, id, serve);
    if (!id) return null;
    if (id === eu.id) return n;
  }
  return null;
}

// ───────── o que cada um recebe ─────────
// Monta do zero, só com o permitido: texto de dica fechada e resposta só para quem lê.
// a resposta desta carta já saiu (ou a carta foi embora)
const mostradaAgora = (e, real) => !!e.descartada || real === 'revelada' || !!e.resultado;

export function visao(e, quem, baralho, agora) {
  const eu = quem === 'tv' ? null : e.jogadores[quem];
  const souLeitor = !!eu && e.leitor === quem;
  const c = e.carta && baralho.find((x) => x.id === e.carta.id);
  const real = e.fase === 'pausada' ? e.pausa.fase : e.fase;
  const v = {
    fase: e.fase, faseId: e.faseId, restante: e.prazo == null ? null : Math.max(0, e.prazo - agora),
    cfg: e.cfg, voce: eu ? eu.id : 'tv', cartas: e.cartas,
    jogadores: lista(e).map(({ id, nome, bicho, pos, fichas, protegido, dobro, naoLe, conectado, espera }) =>
      ({ id, nome, bicho, pos, fichas, protegido, dobro, naoLe, conectado, espera })),
    leitor: e.leitor, vez: e.vez, respondendo: e.juiz ? e.juiz.quem : e.vez,
    pausa: e.fase === 'pausada' ? e.pausa.motivo : null,
    desempate: e.desempate ? { empatados: e.desempate.empatados, pontua: e.desempate.pontua } : null,
    vencedores: e.fase === 'podio' ? e.vencedores : null,
    tabuleiro: e.tabuleiro && {
      fim: e.tabuleiro.fim, saidas: e.tabuleiro.saidas,
      casas: Object.fromEntries(Object.entries(e.tabuleiro.casas).filter(([, x]) => x.vista).map(([p, x]) => [p, x.tipo])),
    },
  };
  if (!e.carta || !c) return v;
  const item = (n) => {
    const i = e.carta.itens[n - 1];
    return i.dica !== undefined ? { n, tipo: 'dica', texto: c.dicas[i.dica].t } : { n, tipo: 'evento', evento: i.evento };
  };
  v.carta = { tipo: c.tipo, faixa: c.faixa, total: e.carta.itens.length, abertas: e.carta.abertas.map(item), escolhido: e.carta.lendo };
  // quanto anda quem acertar agora (nada antes da 1ª dica, nem na carta final que não pontua)
  const pontua = !e.desempate || e.desempate.pontua;
  v.carta.vale = !mostradaAgora(e, real) && pontua && e.carta.abertas.length ? valeAcertar(e.carta.abertas.length) : null;
  if (e.pendencia) v.pendencia = { tipo: e.pendencia.tipo, quem: e.pendencia.quem, opcoes: e.pendencia.opcoes };
  if (real === 'confirmando') v.confirma = { quem: e.confirma.quem, veredito: e.confirma.veredito };
  const mostrada = !e.descartada && (real === 'revelada' || e.resultado);
  if (mostrada) { v.resposta = c.resposta; v.resultado = e.resultado; }
  if (e.descartada) v.descartada = true;
  if (souLeitor) {
    v.secreto = { resposta: c.resposta, aceitas: c.aceitas || [] };
    if (e.carta.lendo) v.secreto.lendo = item(e.carta.lendo);
    if (real === 'leitura') v.secreto.avisoEm = v.restante == null ? null : Math.max(0, v.restante - VALORES.abrirAviso);
    v.secreto.podeDesfazer = real === 'confirmando' || (!!e.desfaz && DA_PARA_DESFAZER.includes(real));
  }
  if (eu) { v.podeFicha = podeFicha(e, eu); v.faltam = faltam(e, eu); }
  return v;
}
