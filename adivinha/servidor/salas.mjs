// Salas: segredos, conexões, o relógio e o envio a cada um do que lhe cabe.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { VALORES, aplicar, tique, restaurar, visao, novoEstado, narra } from './regras.mjs';

export const LIMITES = {
  salas: 200, salaParada: 3 * 3600_000, sinalDeVida: 15_000, quedaGraca: 4_000,
  telasPorSala: 3, antigos: 40, atrasoMaximo: 64 * 1024, nome: 16, emotes: 8, entreEmotes: 600,
};

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const resumo = (segredo) => createHash('sha256').update(String(segredo)).digest('base64url');
const aleatorio = () => randomBytes(18).toString('base64url');
export const sorteioSeguro = () => randomInt(2 ** 32) / 2 ** 32;

export function limpaNome(n) {
  const s = String(n ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}<>]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, LIMITES.nome).join('').trim();
}
const limpaBicho = (b) => (/^[a-z0-9_-]{1,24}$/i.test(String(b ?? '')) ? String(b) : '');

export function criarSalas({ banco, baralho, agora = Date.now, sorteio = sorteioSeguro, agendar = setTimeout, cancelar = clearTimeout }) {
  const salas = new Map();

  function grava(sala, resultado) {
    const e = sala.estado;
    const vistas = e.vistas.join() === sala.vistas ? null : e.vistas;
    banco.salvar({
      codigo: sala.codigo, mexida: agora(), familia: sala.familia, vistas, resultado,
      dados: { familia: sala.familia, tv: sala.tv, donos: sala.donos, antes: sala.antes, estado: e, falta: e.prazo == null ? null : e.prazo - agora() },
    });
    if (vistas) sala.vistas = vistas.join();
  }

  function arma(sala) {
    cancelar(sala.relogio);
    const p = sala.estado.prazo;
    if (p == null) return;
    sala.relogio = agendar(() => protege(sala, () => {
      const r = tique(sala.estado, agora(), sorteio, baralho);
      if (r.estado === sala.estado) return arma(sala); // acordou cedo
      muda(sala, r);
    }), Math.max(10, p - agora()));
  }
  // um erro numa sala não derruba o servidor
  function protege(sala, fn) {
    try { fn(); } catch (e) { console.error('Adivinha: erro na sala', e.name); }
  }

  // tira da lista antes de encerrar: escrever numa resposta já encerrada dá erro
  function encerra(sala, c) {
    sala.conexoes.delete(c);
    c.res.end();
  }

  // a conexão substituída precisa saber, senão ela religa e derruba a nova, sem fim
  function troca(sala, c) {
    c.res.write('event: trocada\ndata: 1\n\n');
    encerra(sala, c);
  }

  // Narradora. Cada áudio ganha um endereço aleatório, só na memória, que vale para a carta atual.
  // n é o número da dica já aberta, ou 'r' para a resposta já revelada.
  function endereco(sala, n) {
    const e = sala.estado, carta = e.cartas + ':' + e.carta.id;
    if (sala.voz?.carta !== carta) sala.voz = { carta, fichas: new Map() };
    let ficha = [...sala.voz.fichas].find(([, x]) => x === n)?.[0];
    if (!ficha) { ficha = aleatorio(); sala.voz.fichas.set(ficha, n); }
    return `/adivinha/api/voz?codigo=${sala.codigo}&t=${ficha}`;
  }
  function falas(sala) {
    const e = sala.estado, k = e.carta;
    if (!k || !narra(e) || e.fase === 'sala' || e.fase === 'podio' || e.fase === 'pausada') return undefined;
    if (e.fase === 'dica') return k.leitura ? { dica: endereco(sala, k.k) } : undefined;
    return k.mostrada && baralho.find((x) => x.id === k.id)?.voz?.resposta ? { resposta: endereco(sala, 'r') } : undefined;
  }
  // caminho do arquivo, ou nada. O pedido só escolhe entre o que o servidor já liberou.
  function audio(sala, ficha) {
    const e = sala.estado, k = e.carta, n = sala.voz?.fichas.get(ficha);
    if (n === undefined || !k || sala.voz.carta !== e.cartas + ':' + k.id) return null;
    const voz = baralho.find((x) => x.id === k.id)?.voz;
    if (!voz) return null;
    if (n === 'r') return k.mostrada ? voz.arquivoResposta : null;
    return n <= k.k ? voz.arquivos[k.ordem[n - 1]] : null;
  }

  function manda(sala, c, avisos) {
    if (c.res.writableLength > LIMITES.atrasoMaximo) return c.res.destroy(); // parou de ler
    const v = { codigo: sala.codigo, ...visao(sala.estado, c.quem, baralho, agora()) };
    if (c.quem === 'tv') v.voz = falas(sala); // o celular nunca recebe endereço de voz
    c.res.write(`data: ${JSON.stringify({ t: 'estado', v, avisos })}\n\n`);
  }

  // grava antes de contar para alguém
  function muda(sala, r) {
    if (r.estado === sala.estado) return;
    const terminou = r.estado.fase === 'podio' && sala.estado.fase !== 'podio';
    sala.estado = r.estado;
    sala.mexida = agora();
    grava(sala, terminou ? {
      vencedores: r.estado.vencedores, cartas: r.estado.cartas,
      jogadores: r.estado.ordem.map((id) => { const j = r.estado.jogadores[id]; return { nome: j.nome, pos: j.pos }; }),
    } : null);
    for (const c of sala.conexoes) manda(sala, c, r.avisos);
    arma(sala);
  }

  function pede(sala, comando) {
    const r = aplicar(sala.estado, comando, agora(), sorteio, baralho);
    muda(sala, r); // mesmo recusado, um prazo pode ter vencido nesse meio tempo
    return r.erro ? { erro: r.erro } : { ok: true };
  }

  function nova(familia) {
    if (salas.size >= LIMITES.salas) {
      // cheio: sai a sala sem ninguém ligado há mais tempo, para quem cria à toa não travar a família
      const vazia = [...salas.values()].filter((x) => !x.conexoes.size).sort((a, b) => a.mexida - b.mexida)[0];
      if (!vazia) return { erro: 'muitas_salas' };
      apaga(vazia);
    }
    let codigo;
    do codigo = Array.from({ length: 4 }, () => LETRAS[randomInt(LETRAS.length)]).join(''); while (salas.has(codigo));
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(familia || '')) familia = aleatorio();
    const segredo = aleatorio();
    const estado = novoEstado();
    estado.vistas = banco.vistas(familia);
    const sala = { codigo, familia, tv: resumo(segredo), donos: {}, antes: {}, estado, vistas: estado.vistas.join(), conexoes: new Set(), graca: new Map(), emotes: new Map(), mexida: agora() };
    salas.set(codigo, sala);
    grava(sala);
    return { codigo, segredo, familia };
  }

  const acha = (codigo) => salas.get(String(codigo ?? '').toUpperCase());
  function quemE(sala, segredo) {
    if (typeof segredo !== 'string' || !segredo) return null;
    const h = resumo(segredo);
    if (h === sala.tv) return 'tv';
    return Object.hasOwn(sala.donos, h) ? sala.donos[h] : null;
  }

  function entrar(sala, { nome, bicho, segredo, antigo }) {
    nome = limpaNome(nome); bicho = limpaBicho(bicho);
    const ja = quemE(sala, segredo);
    if (ja && ja !== 'tv') {
      pede(sala, { tipo: 'perfil', quem: ja, nome, bicho });
      return { id: ja, segredo };
    }
    if (!nome) return { erro: 'nome' };
    const id = 'j' + randomBytes(6).toString('base64url'), novo = aleatorio();
    sala.donos[resumo(novo)] = id;
    // o aparelho que saiu e volta mostra o segredo antigo, que não vale para mais nada
    const h = typeof antigo === 'string' && antigo ? resumo(antigo) : '';
    const antes = Object.hasOwn(sala.antes, h) ? sala.antes[h] : undefined;
    const r = pede(sala, { tipo: 'entrar', quem: id, nome, bicho, antes });
    if (r.erro) { delete sala.donos[resumo(novo)]; return r; }
    return { id, segredo: novo };
  }

  function acao(sala, quem, comando) {
    const r = pede(sala, { ...comando, quem });
    if (r.ok && comando.tipo === 'sair') {
      for (const [h, id] of Object.entries(sala.donos)) {
        if (id !== quem) continue;
        delete sala.donos[h];
        sala.antes[h] = id;
      }
      for (const h of Object.keys(sala.antes).slice(0, -LIMITES.antigos)) delete sala.antes[h];
      for (const c of [...sala.conexoes]) if (c.quem === quem) encerra(sala, c);
      grava(sala);
    }
    return r;
  }

  // reação: vai direto para a TV, sem mexer na partida nem ser gravada
  function emote(sala, quem, e) {
    if (!Number.isInteger(e) || e < 0 || e >= LIMITES.emotes) return { erro: 'pedido' };
    const t = agora();
    if (t - (sala.emotes.get(quem) ?? -Infinity) < LIMITES.entreEmotes) return { ok: true }; // rápido demais: some em silêncio
    sala.emotes.set(quem, t);
    for (const c of sala.conexoes) if (c.quem === 'tv' && c.res.writableLength <= LIMITES.atrasoMaximo) c.res.write(`event: emote\ndata: ${JSON.stringify({ quem, e })}\n\n`);
    return { ok: true };
  }

  function conecta(sala, quem, res) {
    // a conexão nova manda: derruba a antiga do mesmo aparelho (ou a tela mais velha)
    const minhas = [...sala.conexoes].filter((c) => c.quem === quem);
    while (minhas.length >= (quem === 'tv' ? LIMITES.telasPorSala : 1)) {
      troca(sala, minhas.shift());
    }
    const c = { quem, res };
    sala.conexoes.add(c);
    res.on('error', () => {});
    cancelar(sala.graca.get(quem));
    res.on('close', () => {
      sala.conexoes.delete(c);
      if ([...sala.conexoes].some((x) => x.quem === quem) || (quem === 'tv' && !sala.estado.tvSom)) return;
      // uma piscada da internet não passa a vez
      sala.graca.set(quem, agendar(() => protege(sala, () => {
        if (salas.get(sala.codigo) === sala && (quem === 'tv' || sala.estado.jogadores[quem]) && ![...sala.conexoes].some((x) => x.quem === quem)) pede(sala, { tipo: 'conexao', quem, ligado: false });
      }), LIMITES.quedaGraca));
    });
    const j = sala.estado.jogadores[quem];
    if (j && !j.conectado) pede(sala, { tipo: 'conexao', quem, ligado: true });
    manda(sala, c, []);
  }

  function apaga(sala) {
    cancelar(sala.relogio);
    for (const t of sala.graca.values()) cancelar(t);
    salas.delete(sala.codigo);
    for (const c of [...sala.conexoes]) encerra(sala, c);
    banco.apagar(sala.codigo);
  }

  // depois de um reinício: todos voltam para onde estavam
  for (const { codigo, mexida, dados } of banco.salas()) {
    const sala = { codigo, familia: dados.familia, tv: dados.tv, donos: dados.donos, antes: dados.antes || {}, vistas: dados.estado.vistas.join(), conexoes: new Set(), graca: new Map(), emotes: new Map(), mexida };
    const c = dados.estado.carta;
    if (agora() - mexida > LIMITES.salaParada || (c && !baralho.some((x) => x.id === c.id))) { banco.apagar(codigo); continue; }
    protege(sala, () => {
      sala.estado = restaurar(dados.estado, agora(), dados.falta);
      salas.set(codigo, sala);
      arma(sala);
    });
  }

  const vida = setInterval(() => {
    for (const sala of salas.values()) {
      for (const c of sala.conexoes) c.res.write('event: vivo\ndata: 1\n\n');
      if (!sala.conexoes.size && agora() - sala.mexida > LIMITES.salaParada) protege(sala, () => apaga(sala));
    }
  }, LIMITES.sinalDeVida);
  vida.unref();

  function fechar() {
    clearInterval(vida);
    for (const sala of salas.values()) {
      cancelar(sala.relogio);
      for (const t of sala.graca.values()) cancelar(t);
      for (const c of sala.conexoes) c.res.destroy();
    }
    salas.clear();
  }

  return { nova, acha, quemE, entrar, acao, emote, conecta, audio, fechar, VALORES };
}
