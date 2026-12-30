/* Telão da TV: a TV é a dona da partida. Mostra a pergunta, recebe as respostas
   dos celulares e conta os pontos. Não usa login nem grava nada no banco: só o
   canal de tempo real da sala.
   ES5 de propósito — navegador da LG (webOS) é um Chrome bem antigo. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var C = window.DG_CONFIG || {};
  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0, 1
  var MODOS = { // o que dá para escolher na sala
    Misturada: 'Misturada',
    NomePorBandeira: 'De que país é a bandeira?', BandeiraPorPais: 'Qual é a bandeira?',
    Mapa: 'De que país é o formato?', PaisPorCapital: 'Capitais', ContinentePorPais: 'Continentes'
  };
  var COMO = {
    NomePorBandeira: 'A bandeira aparece aqui. Toque no nome do país no celular!', BandeiraPorPais: 'O país aparece aqui. Ache a bandeira dele no celular!',
    Mapa: 'Olhe o contorno e descubra o país!', PaisPorCapital: 'De qual país é esta capital?', ContinentePorPais: 'Em qual continente fica o país?'
  };
  // jogos que só aparecem na Misturada
  var NOMES = { Pedacos: 'Bandeira aos poucos', Pintar: 'Pinte a bandeira', Cabo: 'Cabo de guerra', Desenho: 'Desenhe e adivinhem', Forca: 'Forca', Bomba: 'Bomba-relógio', Intrusa: 'Ache a intrusa', Memoria: 'Memória', Leilao: 'Leilão de pistas', Falsa: 'Certa ou falsificada?', Carimbo: 'Carimbo certeiro', TudoNada: 'Tudo ou nada' };
  var COMO_MIX = {
    Misturada: 'Cada rodada é um jogo diferente. No final, tudo ou nada!',
    Pedacos: 'A bandeira aparece aos poucos. Quem descobre antes ganha mais!', Pintar: 'Pinte de memória no celular. Cada parte certa vale pontos!',
    Cabo: 'Toque na bandeira do seu time, o mais rápido que der!', Desenho: 'Um desenha a bandeira, os outros descobrem o país!', Forca: 'Cada um na sua vez: escolha uma letra ou arrisque o país!', Bomba: 'Escreva um país do continente e passe a bomba. Ela pode explodir a qualquer hora!',
    Intrusa: 'Uma das quatro bandeiras é de outro continente. Toque nela!', Memoria: 'Decore as cartas. Na sua vez, vire duas no celular e ache os pares!',
    Leilao: 'Peça pistas no celular e escreva o país. Quanto menos pistas, mais pontos!', Falsa: 'As cores estão certas ou alguém trocou?', Carimbo: 'As bandeiras passam no celular. Carimbe só a que a TV pedir!',
    TudoNada: 'Última pergunta: aposte seus pontos. Acertou, ganha. Errou, perde!'
  };
  var QUIZ = ['NomePorBandeira', 'BandeiraPorPais', 'Mapa', 'PaisPorCapital', 'ContinentePorPais'], NOVOS = ['Pedacos', 'Pintar', 'Cabo', 'Desenho', 'Forca', 'Bomba', 'Intrusa', 'Memoria', 'Leilao', 'Falsa', 'Carimbo'];
  var TEMPO = { Pedacos: 14, Pintar: 30, Cabo: 15, Desenho: 60, Forca: 15, Bomba: 60, Memoria: 12, Leilao: 60, Carimbo: 23 }, APOSTA_MS = 15000, k0;
  for (k0 in COMO_MIX) COMO[k0] = COMO_MIX[k0];
  for (k0 in MODOS) NOMES[k0] = MODOS[k0];
  var P = window.DG_PINTA, N = window.DG_NOMES;
  var PODERES = { borrao: 'gosma', sabonete: 'sabonete', congela: 'gelo' }; // desenhos em js/arte.js
  var A = window.DG_ARTE;
  var B = window.DG_BICHOS, MAX_TELA = 12;
  var SEM_CONTORNO = ['mh', 'fm', 'tv', 'ug'];     // sem desenho em assets/shapes
  var IGUAIS = { id: 'mc', mc: 'id', td: 'ro', ro: 'td' }; // bandeiras que ninguém distingue
  var REVELA_MS = 2500, PLACAR_MS = 3000, CARTELA_MS = 3600, SABOTA_MS = 12000, ESPERA_VAZIA = 90000;
  // acertou = 100; na hora ganha mais 50, que vão caindo até o tempo acabar
  var PONTOS = 100, RAPIDEZ = 50;
  var FOLGA_MS = 400, ATRASO_MAX = 1500; // resposta a caminho / o quanto a internet pode atrasar

  // jogos = o que pode ser sorteado na Misturada; final = Tudo ou nada no fim
  var EM_GRUPO = ['Cabo', 'Desenho', 'Bomba']; // sozinho não dá
  var cfg = { mode: 'Misturada', difficulty: 2, rounds: 10, secs: 10, sab: false, jogos: NOVOS.concat(QUIZ), final: true };
  var jogadores = {}, ordem = 0, fase = 'sala', partida = '', rodada = 0;
  var perguntas = [], atual = null, enviada = null, respostas = {}, jogadas = {}, sabotados = {}, usados = {};
  var t0 = 0, relogio = null, espera = null, vazio = null, chefe = null, codigo, corTela = 'petroleo';

  // ───────── utilidades ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function sorteia(l) {
    l = l.slice();
    for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
    return l;
  }
  function sorteiaCodigo() { var s = ''; for (var i = 0; i < 4; i++) s += LETRAS.charAt(Math.floor(Math.random() * LETRAS.length)); return s; }
  function lista() { return Object.keys(jogadores).map(function (k) { return jogadores[k]; }).sort(function (a, b) { return a.ordem - b.ordem; }); }
  function presentes() { return lista().filter(function (p) { return p.on; }); }
  // manda na sala quem recebeu a liderança; sem isso, quem entrou primeiro
  function dono() { if (chefe && jogadores[chefe] && jogadores[chefe].on) return chefe; var p = presentes()[0]; return p ? p.pid : null; }
  function resumo(p) { return { pid: p.pid, name: p.name, avatar: p.avatar, score: p.score, bicho: p.bicho, cara: p.cara || 0 }; }
  function cara(p) { return '<i class="cara">' + B.svg(p.bicho, p.foto) + '</i>'; }
  function fig(n) { return '<i class="fig">' + A.fig(n) + '</i>'; }
  function tema(cor) { corTela = cor; document.body.className = cor + (A.CLARAS[cor] ? ' claro' : ''); }
  // título em letras recortadas, do tamanho que couber
  function titulo(id, texto, larg, alt) { $(id).innerHTML = A.letras(texto, corTela); A.cabe($(id), window.innerWidth * (larg || 0.88), alt && window.innerHeight * alt); }
  function ficha(p, extra) { return cara(p) + ' ' + esc(p.name) + (extra || ''); }
  function classificacao() {
    var l = lista().map(resumo).sort(function (a, b) { return b.score - a.score; });
    l.forEach(function (p, i) { p.place = i && l[i - 1].score === p.score ? l[i - 1].place : i + 1; }); // empate divide a posição
    return l;
  }
  function mostra(id) {
    ['t-carregando', 't-sala', 't-cartela', 't-jogo', 't-placar'].forEach(function (t) { $(t).className = 'tela' + (t === id ? '' : ' some'); });
  }
  var avisou = null;
  function depois(fn, ms) { clearTimeout(espera); espera = setTimeout(fn, ms); }
  function conta(ms, fim) { // barra de tempo
    clearInterval(relogio); t0 = Date.now();
    relogio = setInterval(function () {
      var falta = Math.max(0, ms - (Date.now() - t0));
      $('tempo').style.transform = 'translateX(' + ((1 - falta / ms) * 100).toFixed(1) + '%)'; // o avião voa até o destino
      var sg = String(Math.ceil(falta / 1000));
      if ($('segundos').textContent !== sg) { $('segundos').textContent = sg; $('segundos').className = falta <= 3000 ? 'pouco' : ''; }
      if (fase === 'pergunta' && atual.jogo === 'Desenho' && avisou !== atual && falta < 10000) { avisou = atual; narra('ultimos'); }
      if (!falta) { clearInterval(relogio); fim(); }
    }, 100);
  }
  function segundos(ms) { return (ms / 1000).toFixed(1).replace('.', ',') + ' s'; }
  // o celular mede desde que a pergunta apareceu NELE (internet lenta não tira
  // ponto); a TV só aceita um tempo que combine com a hora em que chegou
  function tempoJusto(ms) {
    var chegou = Date.now() - t0;
    ms = typeof ms === 'number' && isFinite(ms) ? ms : chegou;
    return Math.min(atual.secs * 1000, Math.max(0, chegou - ATRASO_MAX, Math.min(ms, chegou)));
  }
  // ───────── som ─────────
  // A LG só aguenta UM <audio> por vez (vários brigam pelo decodificador e a voz
  // some); por isso tudo toca pela Web Audio, e o <audio> fica só de reserva.
  // https://webostv.developer.lge.com/develop/guides/multi-sound-playback
  var AC = window.AudioContext || window.webkitAudioContext, ctx = null, sons = {}, tocando = {}, pedido = {}, tag = null;
  try { ctx = AC ? new AC() : null; } catch (e) {}
  // LG antiga não informa ctx.state: só está barrado quando o navegador diz que está
  function barrado() { return !!ctx && !!ctx.state && ctx.state !== 'running'; }
  function avisaSom(barrado) { $('som').className = (barrado ? '' : 'some ') + 'botao-coral'; }
  function baixa(src, pronto) {
    var s = sons[src];
    if (s && s.buf) { if (pronto) pronto(s.buf); return; }
    if (s) { if (pronto) s.fila.push(pronto); return; }
    s = sons[src] = { buf: null, fila: pronto ? [pronto] : [] };
    function falhou() { delete sons[src]; }
    var x = new XMLHttpRequest();
    x.open('GET', '/assets/audio/' + src); x.responseType = 'arraybuffer';
    x.onerror = falhou;
    x.onload = function () {
      if (x.status !== 200 || !ctx) { falhou(); return; }
      ctx.decodeAudioData(x.response, function (buf) {
        s.buf = buf;
        s.fila.forEach(function (f) { f(buf); }); s.fila = [];
      }, falhou);
    };
    x.send();
  }
  function para(canal) {
    pedido[canal] = (pedido[canal] || 0) + 1; // cancela também o que ainda está baixando
    if (canal === 'voz' && tag) tag.pause();
    if (tocando[canal]) { try { tocando[canal].stop(); } catch (e) {} tocando[canal] = null; }
  }
  // voz mais alta que os efeitos, com um limitador para não estourar
  var limite = null;
  function saida(canal) {
    if (canal !== 'voz' || !ctx.createDynamicsCompressor) return ctx.destination;
    if (!limite) { limite = ctx.createDynamicsCompressor(); limite.connect(ctx.destination); }
    return limite;
  }
  function toca(canal, src, vol, comecou, acabou) {
    para(canal);
    if (!ctx) { tocaTag(canal, src, vol); return; }
    var meu = pedido[canal], quando = Date.now();
    baixa(src, function (buf) {
      // barrado: não enfileira, senão tudo tocaria junto quando o som fosse liberado
      if (meu !== pedido[canal] || Date.now() - quando > 3000 || !ctx || barrado()) return;
      var n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = buf; g.gain.value = canal === 'efeito' && tocando.voz ? vol * 0.35 : vol; n.connect(g); g.connect(saida(canal));
      tocando[canal] = n; n.start(0);
      n.onended = function () { if (tocando[canal] === n) tocando[canal] = null; if (acabou && meu === pedido[canal]) acabou(); };
      if (comecou) comecou(buf.duration * 1000);
    });
  }
  function tocaTag(canal, src, vol) {
    try {
      if (!tag) tag = new Audio();
      if (canal !== 'voz' && tag.src && !tag.paused && !tag.ended) return; // a voz tem preferência
      tag.src = '/assets/audio/' + src; tag.volume = Math.min(1, vol);
      var p = tag.play();
      if (p && p.then) p.then(function () { avisaSom(false); }, function (e) { if (e && e.name === 'NotAllowedError') avisaSom(true); });
    } catch (e) {}
  }
  function som(nome, vol) { toca('efeito', 'effects/' + nome + '.mp3', vol || 0.6); }
  function arquivo(pasta, nome) { return pasta + '/' + encodeURIComponent(nome.toLowerCase().replace(/ /g, '_').replace(/\./g, '')) + '.mp3'; }
  function fala(pasta, nome) { toca('voz', arquivo(pasta, nome), 2.4); }
  // narração da competição (tools/gerar_tv_audios.py): só regra, clima e placar, nunca a resposta
  var VARIAS = { comeco: 2, tem: 3, nao: 3, virada: 2, ninguem: 2, todos: 2, fim: 2, bum: 2 }, ultimaVez = {};
  function narra(n, comecou, acabou) {
    var k = VARIAS[n];
    if (k) { ultimaVez[n] = ((ultimaVez[n] === undefined ? Math.floor(Math.random() * k) : ultimaVez[n]) + 1) % k; n += ultimaVez[n] + 1; } // reveza as frases
    toca('voz', 'tv/' + n + '.mp3', 1, comecou, acabou);
  }
  // sem ctx.state, o jeito de saber se o som anda é ver o relógio dele andar
  function confereRelogio(vez) {
    var antes = ctx.currentTime;
    toque();
    setTimeout(function () {
      if (!ctx || ctx.currentTime !== antes) return;
      if (vez < 5) confereRelogio(vez + 1); else ctx = null; // parado há uns 8 s: usa o tocador comum
    }, 1500);
  }
  function toque() { var n = ctx.createBufferSource(); n.buffer = ctx.createBuffer(1, 1, 22050); n.connect(ctx.destination); n.start(0); }
  function liberaSom() {
    if ($('som').className.indexOf('some') === 0) return;
    if (!ctx) { som('sfx/coin', 0.6); return; }
    try {
      if (ctx.resume) ctx.resume();
      toque();
    } catch (e) {}
    setTimeout(function () {
      if (!ctx) return;
      if (barrado()) { ctx = null; som('sfx/coin', 0.6); } // não destravou: usa o tocador comum
      else avisaSom(false);
    }, 800);
  }
  // só lê a pergunta quando ela não entrega a resposta
  function falaPergunta() {
    var c = atual.pais;
    if (atual.modo === 'BandeiraPorPais') fala('bandeiras', c.nome);
    else if (atual.modo === 'PaisPorCapital') fala('capitais', c.capital);
    else if (atual.modo === 'ContinentePorPais') fala('continente_do_pais', c.nome);
    else if (atual.jogo === 'Pintar' || atual.jogo === 'Carimbo') fala('nomes_paises', c.nome);
    else {
      var q = { NomePorBandeira: 'q_bandeira', Mapa: 'q_mapa', Pedacos: 'q_pedacos', Desenho: 'q_desenho', Cabo: 'q_cabo', Forca: 'q_forca', Bomba: 'b_' + semAcento(atual.tema || '').toLowerCase(), Intrusa: 'i_' + semAcento(atual.tema || '').toLowerCase(), Memoria: 'q_memoria', Leilao: 'q_leilao', Falsa: 'q_falsa' }[atual.tudo ? atual.modo : atual.jogo];
      if (q && (rodada === 1 || cfg.mode === 'Misturada' || atual.tema)) narra(q); else para('voz'); // no modo de um jogo só, não repete toda rodada
    }
    if (ctx && atual.modo !== 'ContinentePorPais') baixa(arquivo('nomes_paises', c.nome)); // já deixa pronto para a resposta
  }

  // ───────── conexão (Supabase Realtime, direto no WebSocket) ─────────
  var ws = null, ref = 0, entrou = false, batida = null, semEco = 0, presencas = {};
  function topico() { return 'realtime:party-' + codigo; }
  function manda(evento, dados, topic) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: topic || topico(), event: evento, payload: dados, ref: String(++ref), join_ref: topic ? null : '1' }));
  }
  function envia(evento, dados) { if (entrou) manda('broadcast', { type: 'broadcast', event: evento, payload: dados || {} }); }
  function conecta() {
    ref = 0; semEco = 0;
    var s = ws = new WebSocket(C.SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(C.SUPABASE_ANON_KEY) + '&vsn=1.0.0');
    s.onopen = function () {
      manda('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: 'tv', enabled: true }, postgres_changes: [], 'private': false } });
      clearInterval(batida);
      batida = setInterval(function () {
        if (++semEco > 2) { s.close(); return; } // a rede caiu sem avisar
        manda('heartbeat', {}, 'phoenix');
      }, 20000);
    };
    s.onmessage = function (m) { if (s === ws) recebe(JSON.parse(m.data)); };
    s.onclose = function () {
      if (s !== ws) return;
      entrou = false; clearInterval(batida);
      $('aviso').textContent = 'Sem conexão. Tentando de novo…'; $('aviso').style.display = 'block';
      setTimeout(conecta, 2000);
    };
  }
  function recebe(m) {
    var p = m.payload || {};
    if (m.topic === 'phoenix') { semEco = 0; return; }
    if (m.event === 'phx_reply' && m.ref === '1') {
      if (p.status !== 'ok') { ws.close(); return; }
      entrou = true; $('aviso').style.display = 'none';
      // canal que só a TV escuta: toque do cabo de guerra não vai para os outros
      // celulares (o plano do Supabase conta cada aparelho que recebe)
      ws.send(JSON.stringify({ topic: topico() + '-tv', event: 'phx_join', payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], 'private': false } }, ref: 'tv', join_ref: 'tv' }));
      manda('presence', { type: 'presence', event: 'track', payload: { name: 'TV', role: 'host', pid: 'tv' } });
      if ($('t-carregando').className === 'tela') mostra('t-sala');
      avisaSala();
    } else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close();
    else if (m.event === 'presence_state') { presencas = p; confere(); }
    else if (m.event === 'presence_diff') {
      Object.keys(p.joins || {}).forEach(function (k) {
        presencas[k] = { metas: ((presencas[k] || {}).metas || []).concat(p.joins[k].metas) };
      });
      Object.keys(p.leaves || {}).forEach(function (k) {
        var foi = p.leaves[k].metas.map(function (x) { return x.phx_ref; });
        var ficou = ((presencas[k] || {}).metas || []).filter(function (x) { return foi.indexOf(x.phx_ref) < 0; });
        if (ficou.length) presencas[k] = { metas: ficou }; else delete presencas[k];
      });
      confere();
    } else if (m.event === 'broadcast') ouve(p.event, p.payload || {});
  }

  // quem está na sala
  function confere() {
    var chegou = false;
    Object.keys(presencas).forEach(function (pid) {
      var x = presencas[pid].metas[presencas[pid].metas.length - 1] || {};
      if (x.role !== 'player') return;
      var j = jogadores[pid];
      if (!j) j = jogadores[pid] = { pid: pid, score: 0, antes: 0, ordem: ordem++, bicho: B.padrao(pid) };
      var refs = presencas[pid].metas.map(function (m) { return m.phx_ref; });
      if (!j.on || refs.some(function (r) { return (j.refs || []).indexOf(r) < 0; })) chegou = true; // recarregou o celular: também conta
      j.refs = refs;
      j.name = String(x.name || 'jogador').slice(0, 20); j.avatar = String(x.avatar || '🙂').slice(0, 8);
    });
    Object.keys(jogadores).forEach(function (pid) {
      if (jogadores[pid].on && !presencas[pid]) jogadores[pid].saiuEm = Date.now();
      jogadores[pid].on = !!presencas[pid];
      if (!presencas[pid] && fase === 'sala') delete jogadores[pid]; // no meio do jogo guarda os pontos
    });
    // todo mundo saiu: a partida espera um pouco; depois a TV volta para a sala
    if (fase === 'sala' || presentes().length) { clearTimeout(vazio); vazio = null; }
    else if (!vazio) vazio = setTimeout(function () { vazio = null; if (fase !== 'sala' && !presentes().length) voltaSala(); }, fase === 'podio' ? 4000 : ESPERA_VAZIA);
    avisaVazia();
    pintaSala(); avisaSala();
    // entrou ou voltou no meio: recebe a pergunta que está na tela
    if (fase === 'pergunta') {
      if (esp().chegouGente) esp().chegouGente();
      if (chegou) { envia('question', enviada); if (esp().evento) envia(esp().evento, enviada[esp().evento]); }
      if (fase === 'pergunta') { pintaRespostas(); todosResponderam(); }
    }
    if (fase === 'aposta') { if (chegou) mandaAposta(); pintaRespostas(); todosApostaram(); }
    if (fase === 'sabotagem') todosSabotaram();
  }
  function avisaVazia() {
    if (!entrou) return; // o aviso de sem conexão tem preferência
    var v = fase !== 'sala' && fase !== 'podio' && !presentes().length;
    if (v) $('aviso').innerHTML = 'Todo mundo saiu. Para continuar, abra o jogo no celular e toque em <b>Voltar à sala ' + codigo + '</b>';
    $('aviso').style.display = v ? 'block' : 'none';
  }
  function avisaSala() { envia('lobby', { players: presentes().map(resumo), phase: fase === 'sala' ? 'lobby' : fase, leader: dono(), cfg: cfg }); }

  function ouve(ev, p) {
    var j = jogadores[p.pid];
    if (!j) return;
    if (ev === 'answer') {
      if (fase !== 'pergunta' || atual.especial || respostas[p.pid] || (p.round && p.round !== rodada)) return;
      respostas[p.pid] = { choice: p.choice, ms: tempoJusto(p.ms) };
      pintaRespostas(); todosResponderam();
    } else if (ev === 'palpite') { palpite(j, p);
    } else if (ev === 'pintura' || ev === 'puxa' || ev === 'traco' || ev === 'letra' || ev === 'passa' || ev === 'vira' || ev === 'lance' || ev === 'carimba') {
      // só vale para a rodada que está na tela: toque atrasado não vaza para a próxima
      if (fase === 'pergunta' && p.round === rodada && p.game === partida && esp().ouve === ev) esp().recebe(j, p);
    } else if (ev === 'bet') {
      if (fase !== 'aposta' || p.round !== rodada || apostas[p.pid] || [0, 25, 50, 100].indexOf(p.parte) < 0) return;
      apostas[p.pid] = { valor: p.parte ? Math.max(p.parte, Math.round(j.score * p.parte / 100)) : 0 }; // quem tem pouco também pode virar
      pintaRespostas(); todosApostaram();
    } else if (ev === 'sabotage-cast') {
      if (fase !== 'sabotagem' || jogadas[p.pid]) return;
      jogadas[p.pid] = p.target && jogadores[p.target] && PODERES[p.power] ? { alvo: p.target, poder: p.power } : {};
      todosSabotaram();
    } else if (ev === 'face') { // bichinho e foto: ficam só na memória desta página
      if (B.lista.indexOf(p.bicho) >= 0) j.bicho = p.bicho;
      j.foto = B.fotoOk(p.foto) ? p.foto : null; j.cara = +p.v || 0;
      pintaSala(); if (fase === 'sala') avisaSala();
    } else if (ev === 'pula') { pulo(j);
    } else if (ev === 'emote') { emote(j, p.e | 0);
    } else if (p.pid === dono()) {
      if (ev === 'config' && fase === 'sala') { ajusta(p.cfg || {}); pintaSala(); avisaSala(); }
      else if (ev === 'go') { if (fase === 'sala' || fase === 'podio') comeca(); }
      else if (ev === 'room') { if (fase === 'podio') voltaSala(); }
      else if (ev === 'lead' && jogadores[p.to] && jogadores[p.to].on) { chefe = p.to; pintaSala(); avisaSala(); }
    }
  }
  function ajusta(n) {
    if (MODOS[n.mode]) cfg.mode = n.mode;
    if (n.difficulty >= 1 && n.difficulty <= 5) cfg.difficulty = +n.difficulty;
    if ([5, 10, 15, 20].indexOf(+n.rounds) >= 0) cfg.rounds = +n.rounds;
    if ([10, 15, 20, 30].indexOf(+n.secs) >= 0) cfg.secs = +n.secs;
    cfg.sab = !!n.sab;
    if (Array.isArray(n.jogos)) {
      var j = NOVOS.concat(QUIZ).filter(function (x) { return n.jogos.indexOf(x) >= 0; });
      if (j.length) cfg.jogos = j;
    }
    if (Array.isArray(n.sabe)) NOVOS.concat(QUIZ).forEach(function (x) { if (n.sabe.indexOf(x) < 0 && cfg.jogos.indexOf(x) < 0) cfg.jogos.push(x); }); // minigame novo nasce ligado
    if (n['final'] !== undefined) cfg['final'] = !!n['final'];
    cfg.sabe = NOVOS.concat(QUIZ);
    try { localStorage.setItem('dg_tv_cfg', JSON.stringify(cfg)); } catch (e) {} // a TV lembra da última escolha
  }

  // ───────── sala ─────────
  var naTela = {}; // quem já entrou pulando
  function pintaSala() {
    if (fase !== 'sala') return;
    var l = lista(), d = jogadores[dono()];
    $('jogadores').className = l.length > 6 ? 'muitos' : '';
    $('jogadores').innerHTML = l.map(function (p) {
      var nova = !naTela[p.pid]; naTela[p.pid] = 1;
      return '<span class="gente' + (nova ? ' chega' : '') + '" data-pid="' + esc(p.pid) + '">' + (p === d ? '<span class="coroinha">' + A.fig('coroa') + '</span>' : '') + cara(p) + '<b>' + esc(p.name) + '</b></span>';
    }).join('');
    var bs = $('modos').children;
    for (var i = 0; i < bs.length; i++) bs[i].className = bs[i].getAttribute('data-m') === cfg.mode ? 'sel botao-manga' : 'botao-creme';
    $('cfg').textContent = 'Nível ' + cfg.difficulty + ' · ' + cfg.rounds + ' rodadas' + (cfg.mode === 'Misturada' && cfg.jogos.length < NOVOS.length + QUIZ.length ? ' · ' + cfg.jogos.length + (cfg.jogos.length > 1 ? ' minigames' : ' minigame') : '') + (cfg.sab ? ' · com sabotagem' : '');
    var b = $('comecar'), eraDesligado = b.disabled;
    b.disabled = !l.length;
    b.textContent = l.length ? 'Começar' : 'Esperando jogadores';
    if (l.length && eraDesligado) b.focus(); // o OK do controle já começa
    if (d) $('cfg').textContent += ' · ' + d.name + ' escolhe no celular';
  }
  function voltaSala() {
    clearTimeout(espera); clearInterval(relogio); clearInterval(pecas); clearTimeout(vazio); vazio = null; para('voz');
    fase = 'sala'; $('fim').className = 'some'; $('confete').innerHTML = '';
    Object.keys(jogadores).forEach(function (k) { if (!jogadores[k].on) delete jogadores[k]; });
    $('comecar').disabled = true;
    avisaVazia(); tema('petroleo'); naTela = {}; mostra('t-sala'); pintaSala(); avisaSala();
  }

  // ───────── perguntas ─────────
  // a ordem dos jogos da partida
  function roteiro() {
    var n = cfg.rounds, l = [], lote, i, t, ok;
    if (window.DG_TV.roteiro) return window.DG_TV.roteiro.slice(); // testes
    if (cfg.mode !== 'Misturada') { for (i = 0; i < n; i++) l.push(cfg.mode); return l; }
    var fim = cfg['final'], m = n - (fim ? 1 : 0), novos = NOVOS.filter(escolhido), quiz = QUIZ.filter(escolhido), prev = null, resta;
    // não cabem todos: os minigames têm preferência sobre as perguntas
    if (m < cfg.jogos.length) l = sorteia(novos).concat(sorteia(quiz)).slice(0, m);
    else while (l.length < m) l = l.concat(sorteia(cfg.jogos)).slice(0, m);
    // em dupla os dois desenham o mesmo tanto de vezes
    if (presentes().length === 2 && l.filter(function (x) { return x === 'Desenho'; }).length % 2) {
      for (i = m - 1; i >= 0 && l[i] === 'Desenho'; i--);
      if (i >= 0) l[i] = 'Desenho';
    }
    // espalha: o mesmo jogo nunca duas vezes seguidas, se der
    lote = [];
    while (l.length) {
      resta = {}; l.forEach(function (x) { resta[x] = (resta[x] || 0) + 1; });
      ok = sorteia(Object.keys(resta).filter(function (x) { return x !== prev; }));
      t = ok.filter(function (x) { return resta[x] * 2 > l.length; })[0] || ok[0] || prev;
      l.splice(l.indexOf(t), 1); lote.push(prev = t);
    }
    return fim ? lote.concat('TudoNada') : lote;
  }
  function escolhido(x) { return cfg.jogos.indexOf(x) >= 0; }
  var nesta = {}; // países desta partida
  function sorteiaPais(jogo) {
    var base = countries.filter(function (c) {
      return (jogo !== 'Forca' || c.nome.length <= 18) && ((jogo !== 'Mapa' && jogo !== 'Leilao') || SEM_CONTORNO.indexOf(c.codigo) < 0) && ((jogo !== 'Pintar' && jogo !== 'Desenho' && jogo !== 'Falsa') || P.lista[c.codigo]) && (jogo !== 'Intrusa' || !N.duplo(c.codigo));
    });
    var livres = base.filter(function (c) { return !nesta[c.codigo]; });
    if (livres.length) base = livres; // acabaram todos (partida longa de um jogo só): repete
    var pool = base.filter(function (c) { return c.nivel === cfg.difficulty; });
    if (pool.length < 6) pool = base.filter(function (c) { return c.nivel <= Math.max(2, cfg.difficulty); });
    if (!pool.length) pool = base;
    var novos = pool.filter(function (c) { return !usados[c.codigo]; }); // não repete entre uma partida e outra
    if (!novos.length) { pool.forEach(function (c) { delete usados[c.codigo]; }); novos = pool; }
    var c = sorteia(novos)[0];
    usados[c.codigo] = nesta[c.codigo] = 1;
    return c;
  }
  function monta() { nesta = {}; return roteiro().map(faz); }
  // jogo = o que aparece na cartela; modo = o tipo da pergunta (Tudo ou nada usa um dos cinco)
  function faz(jogo) {
    var quiz = QUIZ.filter(escolhido);
    var modo = jogo === 'TudoNada' ? sorteia(quiz.length ? quiz : ['NomePorBandeira'])[0] : jogo === 'Pedacos' ? 'NomePorBandeira' : jogo;
    var c = sorteiaPais(modo), de = c.artigo + ' ' + c.nome;
    var q = { jogo: jogo, modo: modo, pais: c, certa: c.codigo, secs: TEMPO[jogo] || cfg.secs, especial: !!ESPECIAIS[jogo], tudo: jogo === 'TudoNada' };
    if (q.especial) { ESPECIAIS[jogo].prepara(q, de); return q; }
    if (modo === 'Intrusa') { intrusa(q); return q; }
    if (modo === 'Falsa') { falsa(q, de); return q; }
    if (modo === 'ContinentePorPais') {
      var conts = [];
      countries.forEach(function (x) { if (conts.indexOf(x.continente) < 0) conts.push(x.continente); });
      q.texto = 'Qual é o continente ' + de + '?'; q.certa = c.continente;
      q.opts = sorteia(conts.filter(function (x) { return x !== c.continente; })).slice(0, 3).concat(c.continente)
        .map(function (x) { return { k: x, label: x }; });
    } else {
      var outros = sorteia(countries.filter(function (x) { return x !== c && IGUAIS[c.codigo] !== x.codigo && (modo !== 'Mapa' || SEM_CONTORNO.indexOf(x.codigo) < 0); }));
      var perto = outros.filter(function (x) { return x.continente === c.continente; });
      var longe = outros.filter(function (x) { return x.continente !== c.continente; });
      q.opts = perto.concat(longe).slice(0, 3).concat(c).map(function (x) {
        return { k: x.codigo, label: x.nome, img: modo === 'BandeiraPorPais' ? 'assets/flags/' + x.codigo + '.png' : null };
      });
      if (modo === 'NomePorBandeira') { q.texto = 'De qual país é esta bandeira?'; q.img = '/assets/flags/' + c.codigo + '.png'; }
      else if (modo === 'Mapa') { q.texto = 'De qual país é este formato?'; q.img = '/assets/shapes/' + c.codigo + '.svg'; q.forma = true; }
      else if (modo === 'PaisPorCapital') q.texto = c.capital + ' é a capital de qual país?';
      else q.texto = 'Qual é a bandeira ' + de + '?';
    }
    q.opts = sorteia(q.opts);
    return q;
  }
  function conhecidos() { return countries.filter(function (x) { return x.nivel <= Math.max(2, cfg.difficulty); }); }
  function selinho(cod) { return '<div class="selo"><img alt="" src="/assets/flags/' + cod + '.png"></div>'; }
  // três bandeiras de um continente e uma de fora (países de dois continentes não entram)
  function intrusa(q) {
    var c = q.pais, meu = N.pega(c.codigo).cont, outros;
    q.tema = sorteia(['Europa', 'América', 'Ásia', 'África'].filter(function (t) { return t !== meu; }))[0];
    outros = sorteia(conhecidos().filter(function (x) { return !N.duplo(x.codigo) && IGUAIS[c.codigo] !== x.codigo && N.pega(x.codigo).cont === q.tema; })).slice(0, 3);
    q.opts = sorteia(outros.concat(c)).map(function (x) { return { k: x.codigo, label: x.nome, img: 'assets/flags/' + x.codigo + '.png' }; });
    q.texto = q.instr = 'Qual delas não é da ' + q.tema + '?';
    q.quadro = '<div class="quatro">' + q.opts.map(function (o) { return selinho(o.k); }).join('') + '</div>';
    q.fecho = 'Fica na ' + meu + '! ';
  }
  // metade das vezes uma cor é trocada; as duas versões usam o mesmo desenho, para não dar pista
  var PARECIDAS = { azul: 'celeste', celeste: 'azul', vermelho: 'laranja', laranja: 'vermelho amarelo', amarelo: 'laranja' };
  function falsa(q, de) {
    var cod = q.pais.codigo, r = P.lista[cod].r.map(function (x) { return x[0]; }), tem = r.filter(function (x, i) { return r.indexOf(x) === i; });
    var ok = Math.random() < 0.5, a = sorteia(tem)[0], b, troca;
    if (!ok) {
      b = tem.length > 1 && Math.random() < 0.5 ? sorteia(tem.filter(function (x) { return x !== a && (PARECIDAS[a] || '').indexOf(x) < 0; }))[0] : null;
      troca = !!b;
      if (!b) b = sorteia(Object.keys(P.TINTA).filter(function (x) { return tem.indexOf(x) < 0 && (PARECIDAS[a] || '').indexOf(x) < 0; }))[0];
      r = r.map(function (x) { return x === a ? b : troca && x === b ? a : x; });
    }
    q.img = 'data:image/svg+xml,' + encodeURIComponent(P.svg(cod, r));
    q.texto = 'Esta é a bandeira ' + de + '?'; q.instr = 'Olhe na TV: a bandeira ' + de + ' está certa?';
    q.certa = ok ? 'certa' : 'falsa'; q.opts = [{ k: 'certa', label: 'Certa!' }, { k: 'falsa', label: 'Falsificada!' }];
    q.fecho = ok ? 'Estava certinha! ' : 'Era falsificada! ';
    if (!ok) q.depois = '<div class="dupla"><div class="selo falso"><img alt="" src="' + q.img + '"><i class="visto">' + A.fig('errado') + '</i></div> ' + selinho(cod).replace('</div>', '<i class="visto">' + A.fig('certo') + '</i></div>') + '</div>';
  }
  function carrega(src, pronto) { // o tempo só corre com a figura na tela
    if (!src) { pronto(null); return; }
    var img = new Image(), feito = false;
    function vai() { if (!feito) { feito = true; pronto(img); } }
    img.onload = vai; img.onerror = vai; img.src = src;
    setTimeout(vai, 4000);
  }

  // ───────── partida ─────────
  function comeca() {
    if (!presentes().length) return;
    partida = codigo + '-' + Date.now().toString(36);
    lista().forEach(function (p) { if (p.on) p.score = p.antes = p.desenhos = 0; else delete jogadores[p.pid]; });
    $('fim').className = 'some'; $('confete').innerHTML = '';
    for (var k in sons) if (sons[k].buf && k.indexOf('effects/') && k.indexOf('tv/')) delete sons[k]; // solta as vozes da partida anterior
    clearInterval(pecas); perguntas = monta(); rodada = 0; sabotados = {}; apostas = {}; ultimaSab = 0; atual = null;
    adianta(perguntas[0]);
    envia('start', { mode: cfg.mode, rounds: perguntas.length, game: partida, how: COMO[cfg.mode] });
    cartela();
  }
  // abertura: o nome do jogo em letras recortadas, na cor dele
  function cartela(jogo, segue, ms) {
    jogo = jogo || cfg.mode;
    fase = 'cartela'; clearInterval(relogio);
    tema(A.TEMA[jogo]);
    $('cartela-icone').innerHTML = A.fig(A.ICONE[jogo]);
    $('cartela-como').textContent = COMO[jogo];
    $('cartela-quem').className = presentes().length > 8 ? 'cheia' : '';
    $('cartela-quem').innerHTML = presentes().slice(0, MAX_TELA).map(cara).join('');
    mostra('t-cartela'); titulo('cartela-titulo', NOMES[jogo], 0.86, 0.36);
    som('sfx/whoosh', 0.6);
    var fim = Date.now() + (ms || CARTELA_MS), esta = segue || proxima;
    depois(esta, ms || CARTELA_MS);
    // a cartela espera a narradora terminar
    narra(segue || cfg.mode !== 'Misturada' ? 'g_' + jogo : 'comeco', function (dur) {
      if (fase === 'cartela') depois(esta, Math.max(fim - Date.now(), Math.min(dur, 6000) + 300));
    });
  }
  var ultimaSab = 0, vistos = {}, ultimo = {};
  function proxima() {
    if (!presentes().length) { depois(proxima, 1000); return; } // ninguém na sala: não gasta rodada
    rodada++;
    if (rodada > perguntas.length) { podio(); return; }
    var q = perguntas[rodada - 1];
    // sozinho não dá para puxar corda nem adivinhar desenho
    if (EM_GRUPO.indexOf(q.jogo) >= 0 && presentes().length < 2) q = perguntas[rodada - 1] = faz(sorteia(cfg.jogos.filter(function (x) { return EM_GRUPO.indexOf(x) < 0; }))[0] || 'Pedacos');
    atual = q;
    if (cfg.mode !== 'Misturada') { entra(); return; }
    if (rodada === 1) vistos = {};
    envia('cartela', { jogo: q.jogo, round: rodada, total: perguntas.length });
    cartela(q.jogo, entra, vistos[q.jogo] || QUIZ.indexOf(q.jogo) >= 0 ? 2800 : 4500); // jogo novo: mais tempo para ler
    vistos[q.jogo] = 1;
  }
  function entra() {
    if (!presentes().length) { depois(entra, 1000); return; }
    var vez = cfg.mode === 'Misturada' ? rodada - ultimaSab >= 2 : rodada % 2 === 1;
    if (atual.tudo) aposta();
    else if (cfg.sab && !atual.especial && rodada >= (perguntas.length <= 5 && cfg.mode === 'Misturada' ? 2 : 3) && vez && presentes().length > 1) { ultimaSab = rodada; sabotagem(); }
    else pergunta();
  }
  function adianta(q) { // deixa baixadas as imagens da rodada que vem
    if (q) [q.img].concat((q.opts || []).map(function (o) { return o.img && '/' + o.img; }), (q.cartas || []).map(function (x) { return '/assets/flags/' + x.c.codigo + '.png'; }))
      .forEach(function (s) { if (s) new Image().src = s; });
  }
  function pergunta() {
    fase = 'preparando';
    var esta = atual = perguntas[rodada - 1], E = esp();
    carrega(atual.img, function (img) {
      if (fase !== 'preparando' || atual !== esta) return; // a sala fechou enquanto carregava
      respostas = {}; fase = 'pergunta'; clearInterval(pecas); solta();
      $('rodada').textContent = 'Rodada ' + rodada + ' de ' + perguntas.length;
      $('pergunta').textContent = atual.texto;
      $('pergunta').className = 'faixa-creme fita' + (atual.img || atual.quadro || E.mostra ? '' : ' sozinha'); // só texto: ocupa a tela
      $('figura').innerHTML = ''; $('certa').innerHTML = ''; $('certa').style.fontSize = ''; $('certa').className = ''; $('quem').innerHTML = ''; $('quem').className = 'fila';
      $('figura').className = atual.img ? '' : 'menor';
      tema(A.TEMA[atual.jogo]);
      mostra('t-jogo'); $('t-jogo').className = 'tela j-' + atual.jogo;
      // sem a imagem nem a resposta certa: o celular só leva as opções
      enviada = { game: partida, round: rodada, total: perguntas.length, instruction: atual.instr || 'Olhe para a TV', mode: atual.jogo, secs: atual.secs, opts: atual.opts, sabotages: sabotados };
      sabotados = {};
      if (E.mostra) E.mostra();
      else if (atual.quadro) $('figura').innerHTML = atual.quadro;
      else if (img) {
        var s = selo(img, atual.forma);
        if (atual.jogo === 'Pedacos') cobre(s);
        $('figura').appendChild(s);
      }
      envia('question', enviada);
      falaPergunta();
      if (E.turno) E.turno(true); // forca: o tempo é de cada vez
      else conta(atual.secs * 1000, function () { depois(revela, atual.especial ? 900 : FOLGA_MS); }); // toque ou pintura ainda a caminho
      pintaRespostas();
      encaixaJa();
    });
    adianta(perguntas[rodada]);
  }
  // a bandeira vira selo; o contorno do mapa, um recorte em cima do papel
  function selo(img, forma) {
    var d = document.createElement('div');
    d.className = forma ? 'carta bloco-creme' : 'selo';
    if (forma) img.className = 'forma';
    d.appendChild(img); return d;
  }
  // Chrome antigo não refaz a largura do selo quando a altura muda
  function remede() { var f = $('figura'); f.style.display = 'none'; f.offsetHeight; f.style.display = ''; f.offsetHeight; }
  // Se algo passa da tela (ou fica embaixo das fichas), abre espaço: primeiro as folgas,
  // depois a figura, só por último as letras. O que já cabe não muda.
  function solta() {
    ['pergunta', 'figura', 'certa'].forEach(function (id) { var s = $(id).style; s.height = s.marginTop = ''; });
    $('pergunta').style.fontSize = '';
    $('quem').className = $('quem').className.replace(/ ?aperto/, '');
  }
  function sobra() { // quantos px faltam
    var q = $('quem'), c = $('certa'), f = $('figura'), H = window.innerHeight, folga = H / 100;
    var preso = getComputedStyle(q).position === 'absolute', base = f.offsetTop + f.offsetHeight, x = c.lastChild;
    if (!preso && q.children.length) return q.offsetTop + q.offsetHeight + folga - H;
    if (x && x.offsetHeight && getComputedStyle(c).position !== 'absolute') base = Math.max(base, c.style.height ? c.offsetTop + c.offsetHeight : x.offsetTop + x.offsetHeight);
    // vale o topo da primeira ficha, não o da caixa (que tem espaço vazio)
    return q.children.length ? base + folga - q.offsetTop - (preso ? q.firstChild.offsetTop : 0) : base - H;
  }
  function encolheFigura(minimo) {
    var f = $('figura'), bomba = f.querySelector('.bomba'), mesa = f.querySelector('.mesa'), i, alt;
    if (f.querySelector('.forca')) return; // os balões têm tamanho fixo
    for (i = 0; i < 3 && sobra() > 0; i++) {
      alt = Math.max(window.innerHeight * minimo, f.offsetHeight - sobra());
      if (alt >= f.offsetHeight) return;
      f.style.height = alt + 'px';
      // bomba e cartas da memória não acompanham a altura sozinhas
      if (bomba) bomba.style.width = bomba.style.height = alt + 'px';
      if (mesa) mesa.style.transform = mesa.style.webkitTransform = 'scale(' + Math.min($('t-jogo').className.indexOf('r-') < 0 ? 1 : 0.68, alt / mesa.offsetHeight) + ')';
      remede();
    }
  }
  // depois que as letras ou as fichas diminuem, a figura recomeça do tamanho normal
  function refazFigura() {
    var f = $('figura'), bomba = f.querySelector('.bomba'), mesa = f.querySelector('.mesa');
    f.style.height = '';
    if (bomba) bomba.style.width = bomba.style.height = '';
    if (mesa) mesa.style.transform = mesa.style.webkitTransform = '';
    remede();
    encolheFigura(0.22);
  }
  function passou() { return sobra() > window.innerHeight / 50; } // margem vazia não conta
  function encaixa() {
    var c = $('certa');
    solta();
    if (!passou()) return;
    c.style.height = 'auto';
    c.style.marginTop = $('figura').querySelector('.visto') ? '1.4vh' : '.6vh'; // o selo de certo/errado passa um pouco da bandeira
    encolheFigura(0.22);
    if (sobra() > 0) { $('quem').className += ' aperto'; refazFigura(); }
    if (sobra() > 0) { $('pergunta').style.fontSize = '1.9rem'; refazFigura(); }
    encolheFigura(0.14);
  }
  // as pinturas das fichas só têm altura depois de carregar: confere de novo em seguida
  function encaixaJa() {
    var q = atual, f = fase;
    encaixa();
    [250, 1200].forEach(function (ms) { setTimeout(function () { if (atual === q && fase === f && passou()) encaixa(); }, ms); });
  }
  // embaixo da pergunta: cada um acende quando responde
  function pintaRespostas() {
    var l = presentes(), q = $('quem'), i, k;
    var tem = fase === 'aposta' ? apostas : respostas, verbo = fase === 'aposta' ? ' apostaram' : esp().verbo || ' responderam';
    if (fase === 'pergunta' && esp().joga) l = l.filter(esp().joga);
    $('respostas').textContent = verbo === '-' ? '' : l.filter(function (p) { return tem[p.pid]; }).length + ' de ' + l.length + verbo;
    if ((fase !== 'pergunta' && fase !== 'aposta') || esp().semFila) return;
    l = l.slice(0, MAX_TELA);
    q.className = 'fila' + (l.length > 8 || (fase === 'pergunta' && esp().filaBaixa) ? ' cheia' : '');
    k = l.map(function (p) { return p.pid; }).join();
    if (q.getAttribute('data-k') !== k || !q.children.length) { q.setAttribute('data-k', k); q.innerHTML = l.map(cara).join(''); }
    for (i = 0; i < l.length; i++) q.children[i].className = 'cara' + (tem[l[i].pid] ? ' pronto' : '');
  }
  var volta = null;
  function todosResponderam() {
    var p = presentes(), E = esp();
    if (E.semFim || fase !== 'pergunta') return;
    // alguém acabou de cair: segura a rodada uns segundos para dar tempo de voltar
    if (p.length && lista().some(function (x) { return !x.on && !respostas[x.pid] && Date.now() - x.saiuEm < 6000; })) {
      clearTimeout(volta); volta = setTimeout(todosResponderam, 1000); return;
    }
    if (E.joga) p = p.filter(E.joga);
    if (p.length && p.every(function (x) { return respostas[x.pid]; })) { clearInterval(relogio); fase = 'fechando'; depois(revela, 250); }
  }
  function nota(p, max) { // pontos de quem respondeu uma pergunta de opções
    var x = respostas[p.pid], ok = !!x && x.choice === atual.certa, pts = 0;
    if (atual.tudo) {
      var v = (apostas[p.pid] || {}).valor || 0;
      pts = ok ? v : -Math.min(v, p.score);
    } else if (ok) pts = atual.jogo === 'Pedacos' ? 50 + Math.round(100 * (1 - x.ms / max)) : PONTOS + Math.round(RAPIDEZ * (1 - x.ms / max));
    return { correct: ok, pts: pts, ms: x ? x.ms : null };
  }
  function sinal(n) { return n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : ''; }
  function revela() {
    if (fase !== 'pergunta' && fase !== 'fechando') return;
    fase = 'resposta'; clearInterval(relogio); clearInterval(pecas);
    var c, E = esp(), max = atual.secs * 1000, rapido = null;
    if (E.fecha) E.fecha();
    c = atual.pais;
    var res = lista().map(function (p) {
      var r = E.nota ? E.nota(p, max) : nota(p, max);
      p.antes = p.score; p.score = Math.max(0, p.score + r.pts);
      r.pid = p.pid; r.score = p.score;
      if (r.correct && r.ms != null && !r.fora && (!rapido || r.ms < rapido.ms)) rapido = r;
      return r;
    });
    if (rapido) rapido.first = true;
    res.sort(function (x, y) { return y.pts - x.pts; });
    // -1 = sem comentário. Na forca, ponto por letra não é acertar o país
    ultimo = { certos: atual.jogo === 'Cabo' || atual.jogo === 'Bomba' || atual.jogo === 'Memoria' || atual.jogo === 'Carimbo' || atual.saiu ? -1 : atual.jogo === 'Forca' ? (atual.f.quem ? -1 : 0) : res.filter(function (r) { return r.correct; }).length, total: res.length };
    envia('reveal', { correct: atual.certa, results: res, jogo: atual.jogo, round: rodada });
    $('t-jogo').className = 'tela r-' + atual.jogo + (res.length > 6 ? ' cheio' : '');
    remede();
    $('pergunta').className = 'faixa-creme fita';
    $('pergunta').textContent = E.frase ? E.frase(rapido, res) : (atual.fecho || '') + (rapido ? jogadores[rapido.pid].name + ' acertou primeiro: ' + segundos(rapido.ms) : atual.fecho ? 'Ninguém acertou' : 'Ninguém acertou desta vez');
    var bandeira = '<div class="selo"><img src="/assets/flags/' + c.codigo + '.png" alt=""></div>';
    if (E.revela) E.revela(bandeira);
    else if (atual.depois) $('figura').innerHTML = atual.depois;
    else if (atual.jogo === 'Falsa') { /* estava certa: fica como está */ }
    else if (atual.jogo === 'Pedacos') { var tp = document.querySelector('.tapa'); if (tp) tp.className = 'tapa abre'; }
    else if (!atual.img || atual.forma) $('figura').innerHTML = bandeira;
    if (E.semTitulo) $('certa').innerHTML = ''; else titulo('certa', atual.titulo || (atual.modo === 'ContinentePorPais' ? c.continente : c.nome), 0.86);
    $('quem').className = res.length > 10 ? 'muitos demais' : res.length > 6 ? 'muitos' : res.length > 3 ? 'meio' : '';
    $('quem').innerHTML = res.map(function (r) {
      var p = jogadores[r.pid];
      return '<span class="ficha ' + (r.first ? 'ok primeiro' : r.pts > 0 ? 'ok' : 'nao') + '">' + (E.obra ? E.obra(p) : '') + (r.first ? fig('raio') : '') + ficha(p, r.pts ? ' <b>' + sinal(r.pts) + '</b>' : '') + '</span>';
    }).join('');
    if (atual.jogo === 'Bomba' || atual.jogo === 'Memoria') { /* a última fala ainda está tocando */ }
    else if (atual.modo === 'ContinentePorPais' || atual.titulo) para('voz'); else fala('nomes_paises', c.nome);
    encaixaJa();
    depois(placar, atual.tudo ? 5500 : E.revelaMs || REVELA_MS);
  }

  // ───────── jogos da Misturada ─────────
  var apostas = {}, pecas = null;
  function esp() { return (atual && atual.especial && ESPECIAIS[atual.jogo]) || {}; }
  // Bandeira aos poucos: doze papéis tapam a bandeira e vão caindo
  function cobre(s) {
    var d = document.createElement('div'), h = '', i, cor = ['coral', 'manga', 'azul', 'verde', 'roxo', 'rosa'];
    for (i = 0; i < 12; i++) h += '<i class="bloco-' + cor[(i * 5 + (i >> 2)) % 6] + '" style="left:' + (i % 4 * 25 - 0.6) + '%;top:' + ((i >> 2) * 33.33 - 0.6) + '%"></i>';
    d.className = 'tapa'; d.innerHTML = h; s.appendChild(d);
    var fila = sorteia([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), n = 0;
    pecas = setInterval(function () {
      if (n >= 12) { clearInterval(pecas); return; }
      d.children[fila[n]].className += ' cai'; n++;
    }, atual.secs * 1000 * 0.85 / 12);
  }
  // Tudo ou nada: antes da última pergunta cada um aposta em segredo
  function aposta() {
    fase = 'aposta'; apostas = {}; solta();
    $('rodada').textContent = 'Última rodada'; tema('tinta');
    $('pergunta').className = 'faixa-creme fita'; $('pergunta').textContent = 'Quanto vocês apostam?';
    $('figura').className = ''; $('figura').innerHTML = A.fig('cofre'); $('quem').innerHTML = '';
    mostra('t-jogo'); $('t-jogo').className = 'tela j-Aposta'; titulo('certa', atual.modo === 'Mapa' ? 'Formato do país' : atual.modo === 'PaisPorCapital' || atual.modo === 'ContinentePorPais' ? NOMES[atual.modo] : 'Bandeiras');
    mandaAposta(); narra('aposta');
    conta(APOSTA_MS, fechaAposta); pintaRespostas();
  }
  function mandaAposta() { envia('aposta', { game: partida, round: rodada, tema: NOMES[atual.modo], pontos: presentes().map(function (p) { return { pid: p.pid, score: p.score }; }) }); }
  function todosApostaram() { if (presentes().length && presentes().every(function (p) { return apostas[p.pid]; })) fechaAposta(); }
  function fechaAposta() { if (fase !== 'aposta') return; fase = 'apostado'; clearInterval(relogio); depois(pergunta, 900); }

  function media(t) {
    var s = 0, n = 0;
    presentes().forEach(function (p) { if (atual.times[p.pid] === t) { n++; s += (atual.forca[p.pid] || {}).n || 0; } });
    return n ? s / n : 0;
  }
  var ESPECIAIS = {
    Pintar: {
      ouve: 'pintura', revelaMs: 6000, verbo: ' terminaram',
      prepara: function (q, de) { q.texto = 'Pintem a bandeira ' + de; },
      mostra: function () {
        atual.obras = {}; enviada.cod = atual.pais.codigo; enviada.nome = atual.pais.nome; enviada.tintas = P.tintas(atual.pais.codigo);
        $('figura').innerHTML = '<div class="selo">' + this.folha([]) + '</div>';
      },
      folha: function (cores) { return '<img alt="" src="data:image/svg+xml,' + encodeURIComponent(P.svg(atual.pais.codigo, cores, true)) + '">'; },
      recebe: function (j, p) {
        if (respostas[j.pid] || !Array.isArray(p.cores)) return;
        atual.obras[j.pid] = p.cores.slice(0, 12); // o rascunho também conta se o tempo acabar
        if (p.pronto) { respostas[j.pid] = { ms: tempoJusto(p.ms) }; pintaRespostas(); todosResponderam(); }
      },
      nota: function (p, max) {
        var a = P.acerto(atual.pais.codigo, atual.obras[p.pid]), x = respostas[p.pid];
        return { correct: a === 1, pts: Math.round(100 * a) + (a === 1 && x ? Math.round(50 * (1 - x.ms / max)) : 0), ms: x ? x.ms : null };
      },
      frase: function (r, res) { return r ? jogadores[r.pid].name + ' pintou certinho em ' + segundos(r.ms) : res[0] && res[0].correct ? 'Teve pintura perfeita!' : 'Olha como ficou!'; },
      revela: function (b) { $('figura').innerHTML = b; },
      obra: function (p) { return '<span class="obra">' + this.folha(atual.obras[p.pid] || []) + '</span>'; }
    },
    Cabo: {
      ouve: 'puxa', semFim: true, semFila: true, verbo: '-', revelaMs: 4000,
      prepara: function (q) {
        q.texto = 'Toquem na bandeira do seu time!';
        var o = sorteia(countries.filter(function (x) { return x.nivel <= Math.max(2, cfg.difficulty) && x !== q.pais && IGUAIS[x.codigo] !== q.pais.codigo; }));
        o = o.filter(function (x, i) { return !o.slice(0, i).some(function (y) { return IGUAIS[x.codigo] === y.codigo; }); }); // nunca duas iguais no celular
        q.lados = [q.pais, o[0]]; q.outras = [o[1].codigo, o[2].codigo];
      },
      mostra: function () {
        atual.times = {}; atual.forca = {}; atual.dif = 0;
        // reparte pela pontuação para equilibrar: 1º e 4º contra 2º e 3º
        classificacao().filter(function (p) { return jogadores[p.pid].on; }).forEach(function (p, i) { atual.times[p.pid] = (i % 4 === 0 || i % 4 === 3) ? 0 : 1; });
        enviada.times = atual.times; enviada.outras = atual.outras;
        enviada.lados = atual.lados.map(function (c) { return { cod: c.codigo, nome: c.nome }; });
        this.pinta();
      },
      chegouGente: function () {
        var n = [0, 0], novo = false, q = atual;
        presentes().forEach(function (p) { if (q.times[p.pid] !== undefined) n[q.times[p.pid]]++; });
        presentes().forEach(function (p) { if (q.times[p.pid] === undefined) { var t = n[0] <= n[1] ? 0 : 1; q.times[p.pid] = t; n[t]++; novo = true; } });
        this.pinta(novo);
        if (presentes().length < 2) { clearInterval(relogio); fase = 'fechando'; depois(revela, 250); }
      },
      pinta: function () {
        $('figura').innerHTML = '<div class="lados">' + atual.lados.map(function (c, i) { return '<div class="lado l' + i + '"><div class="selo"><img alt="" src="/assets/flags/' + c.codigo + '.png"></div><b>' + esc(c.nome) + '</b></div>'; }).join('') + '</div>' +
          '<div class="campo"><div class="risco"></div><div class="corda">' + [0, 1].map(function (t) {
            var g = presentes().filter(function (p) { return atual.times[p.pid] === t; });
            return '<div class="time t' + t + (g.length > 3 ? ' varios' : '') + '">' + g.slice(0, 6).map(cara).join('') + '</div>';
          }).join('') + '<div class="no">' + A.fig('corda') + '</div></div></div>';
        this.move();
      },
      move: function () {
        var c = document.querySelector('.corda');
        if (c) c.style.transform = 'translateX(' + (-Math.max(-1, Math.min(1, atual.dif / 8)) * 20) + 'vw)';
      },
      recebe: function (j, p) {
        var f = atual.forca[j.pid], teto = (Date.now() - t0) / 1000 * 5 + 4; // mais que 5 por segundo não é dedo
        if (atual.times[j.pid] === undefined || !(p.k > (f ? f.k : 0)) || typeof p.n !== 'number') return;
        atual.forca[j.pid] = { k: p.k, n: Math.max(0, Math.min(teto, p.n)) };
        atual.dif = media(0) - media(1); this.move();
        if (Math.abs(atual.dif) >= 8) { clearInterval(relogio); fase = 'fechando'; depois(revela, 700); }
      },
      fecha: function () {
        var g = atual.dif > 0 ? 0 : atual.dif < 0 ? 1 : -1;
        atual.ganhou = g; atual.certa = g;
        if (g < 0) atual.titulo = 'Empate!'; else atual.pais = atual.lados[g];
      },
      nota: function (p) {
        var t = atual.times[p.pid], mx = 0, k, n = (atual.forca[p.pid] || {}).n || 0;
        for (k in atual.forca) mx = Math.max(mx, atual.forca[k].n);
        if (t === undefined) return { correct: false, pts: 0, ms: null };
        return { correct: t === atual.ganhou, pts: n ? (t === atual.ganhou ? 100 : atual.ganhou < 0 ? 50 : 0) + Math.round(50 * n / mx) : 0, ms: null, n: Math.round(n) };
      },
      frase: function () { return atual.ganhou < 0 ? 'Ninguém arredou o pé' : 'O time ' + atual.pais.artigo + ' ' + atual.pais.nome + ' venceu!'; },
      revela: function (b) { $('figura').innerHTML = atual.ganhou < 0 ? A.fig('corda') : b; }
    },
    Desenho: {
      ouve: 'traco', filaBaixa: true, verbo: ' acertaram', revelaMs: 5000,
      prepara: function (q) { q.texto = ''; },
      joga: function (p) { return p.pid !== atual.artista; },
      mostra: function () {
        // desenha quem desenhou menos vezes
        var a = sorteia(presentes()).sort(function (x, y) { return (x.desenhos || 0) - (y.desenhos || 0); })[0];
        a.desenhos = (a.desenhos || 0) + 1; atual.artista = a.pid;
        enviada.artista = a.pid; enviada.quem = a.name; enviada.cod = atual.pais.codigo; enviada.nome = atual.pais.nome;
        $('pergunta').textContent = a.name + ' está desenhando. De que país é?';
        $('figura').innerHTML = '<div class="tela-papel"><canvas id="quadro" width="720" height="600"></canvas></div>';
        this.g = $('quadro').getContext('2d'); this.g.lineCap = this.g.lineJoin = 'round';
        this.limpa('#ffffff');
      },
      limpa: function (cor) { this.g.fillStyle = cor; this.g.fillRect(0, 0, 720, 600); },
      chegouGente: function () { // pode ser só a internet piscando: dá uns segundos antes de encerrar
        var q = atual;
        function foi() { return !jogadores[q.artista] || !jogadores[q.artista].on; }
        if (foi()) setTimeout(function () { if (atual === q && fase === 'pergunta' && foi()) { clearInterval(relogio); q.saiu = true; fase = 'fechando'; depois(revela, 250); } }, 5000);
      },
      recebe: function (j, p) {
        var g = this.g, eu = this;
        if (j.pid !== atual.artista || !Array.isArray(p.t)) return;
        p.t.slice(0, 40).forEach(function (o) {
          var cor = P.TINTA[o[1]] || '#1b1b1f', i;
          if (o[0] === 'x') eu.limpa('#ffffff');
          else if (o[0] === 'f') eu.limpa(cor);
          else if (o[0] === 'l') {
            g.strokeStyle = cor; g.lineWidth = Math.max(4, Math.min(120, +o[2] || 20)) * 0.72;
            g.beginPath(); g.moveTo(o[3] * 0.72, o[4] * 0.6);
            for (i = 5; i < o.length - 1; i += 2) g.lineTo(o[i] * 0.72, o[i + 1] * 0.6);
            if (o.length < 7) g.lineTo(o[3] * 0.72 + 0.1, o[4] * 0.6);
            g.stroke();
          }
        });
      },
      nota: function (p, max) {
        var x = respostas[p.pid], soma = 0, n = 0;
        function vale(r) { return r ? 100 + Math.round(50 * (1 - r.ms / max)) : 0; }
        if (p.pid === atual.artista) {
          // em dupla, metade de quem descobriu (os dois desenham o mesmo tanto de vezes);
          // com mais gente, a média dos outros: vale a pena desenhar para todo mundo entender
          lista().forEach(function (q) { if (q !== p && (q.on || respostas[q.pid])) { n++; soma += vale(respostas[q.pid]); } });
          return { correct: soma > 0, fora: true, artista: true, ms: null, pts: Math.round(soma / Math.max(2, n)) };
        }
        return { correct: !!x, ms: x ? x.ms : null, pts: vale(x) };
      },
      frase: function (r) { return atual.saiu ? 'Quem desenhava saiu da sala' : r ? jogadores[r.pid].name + ' descobriu em ' + segundos(r.ms) : 'Ninguém descobriu'; },
      revela: function (b) { var q = $('quadro'); $('figura').className = 'dupla'; $('figura').innerHTML = b; if (q) { var d = document.createElement('div'); d.className = 'tela-papel'; d.appendChild(q); $('figura').insertBefore(d, $('figura').firstChild); } }
    }
  };
  // Forca: seis balões seguram o cesto. Cada um na sua vez diz uma letra ou arrisca o país
  var BALOES = 6, VEZ_MS = 15000, LETRA = 20, FECHOU = 50;
  function semAcento(s) { return s.toLowerCase().split('').map(function (c) { var i = 'áàâãäéèêëíìîïóòôõöúùûüçñ'.indexOf(c); return i < 0 ? c : 'aaaaaeeeeiiiiooooouuuucn'.charAt(i); }).join('').toUpperCase(); }
  ESPECIAIS.Forca = {
    ouve: 'letra', evento: 'forca', semFim: true, semFila: true, verbo: '-', revelaMs: 5000,
    prepara: function (q) { q.texto = ''; },
    mostra: function () {
      var f = atual.f = { letras: semAcento(atual.pais.nome), usadas: [], erros: 0, n: 1, pts: {}, fim: null };
      f.ordem = sorteia(presentes()).sort(function (a, b) { return a.score - b.score; }).map(function (p) { return p.pid; }); // quem está atrás começa
      f.vez = f.ordem[0];
      $('figura').innerHTML = '<div class="forca"><div class="voo">' + A.baloes() + '<div class="cesto">' + A.cesto + '</div><div class="passageiro"></div></div><div class="dica"></div></div>';
      this.pinta();
    },
    faltam: function () { var f = atual.f, v = {}; f.letras.split('').forEach(function (c) { if (/[A-Z]/.test(c) && f.usadas.indexOf(c) < 0) v[c] = 1; }); return Object.keys(v).length; },
    pinta: function (l) {
      var f = atual.f, nome = atual.pais.nome, casas = f.letras.split('').map(function (c, i) { return !/[A-Z]/.test(c) || f.usadas.indexOf(c) >= 0 ? nome.charAt(i) : '_'; });
      enviada.forca = { game: partida, round: rodada, vez: f.vez, quem: (jogadores[f.vez] || {}).name, n: f.n, usadas: f.usadas, certas: f.usadas.filter(function (c) { return f.letras.indexOf(c) >= 0; }), casas: casas.join(''), erros: f.erros, baloes: BALOES, secs: VEZ_MS / 1000, fim: !!f.fim };
      if (!f.fim) $('pergunta').textContent = 'Fica na ' + atual.pais.continente + '. Vez de ' + enviada.forca.quem + '!';
      var bs = document.querySelectorAll('.voo > i'), i;
      for (i = 0; i < bs.length; i++) if (i < f.erros) bs[i].className = 'pop';
      document.querySelector('.voo').style.transform = 'translateY(' + f.erros * 0.8 + 'vh)';
      document.querySelector('.passageiro').innerHTML = jogadores[f.vez] ? cara(jogadores[f.vez]) : '';
      var d = document.querySelector('.dica');
      if (f.erros >= 4 && !d.firstChild) d.innerHTML = '<div class="selo"><img alt="" src="/assets/flags/' + atual.pais.codigo + '.png"></div>'; // quase no fim: ajuda
      $('certa').innerHTML = '<div class="casas" style="font-size:' + Math.min(7, 82 / casas.length).toFixed(2) + 'vh">' + casas.map(function (c, i) {
        return c === ' ' ? '<s></s>' : '<b class="' + (c === '_' ? '' : 'tem' + (l && f.letras.charAt(i) === l ? ' nova' : '')) + '">' + (c === '_' ? '' : esc(c)) + '</b>';
      }).join('') + '</div><div class="erradas">' + f.usadas.filter(function (c) { return f.letras.indexOf(c) < 0; }).join(' ') + '</div>';
      if (fase === 'pergunta') encaixa();
    },
    turno: function () {
      var q = atual, eu = this;
      conta(VEZ_MS, function () {
        if (atual !== q || fase !== 'pergunta' || q.f.fim) return;
        if (!presentes().length) { eu.turno(); return; }
        eu.erra(); // demorou: perde um balão e a vez
      });
    },
    passa: function (l) {
      var f = atual.f, k = f.ordem.indexOf(f.vez), i, pid;
      for (i = 1; i <= f.ordem.length; i++) { pid = f.ordem[(k + i) % f.ordem.length]; if (jogadores[pid] && jogadores[pid].on) break; }
      f.vez = pid; f.n++;
      this.pinta(l); envia('forca', enviada.forca); this.turno();
    },
    erra: function (letra) {
      var f = atual.f;
      f.erros++; som('sfx/ice_break', 0.6); narra(letra ? 'nao' : f.erros % 2 ? 'nao2' : 'nao3'); // "essa não tem" só vale para letra
      if (f.erros >= BALOES) this.acaba('caiu'); else this.passa();
    },
    acaba: function (como, l) {
      var f = atual.f;
      f.fim = como; clearInterval(relogio);
      if (como === 'fechou') { f.quem = f.vez; f.letras.split('').forEach(function (c) { if (f.usadas.indexOf(c) < 0) f.usadas.push(c); }); }
      this.pinta(l); envia('forca', enviada.forca);
      fase = 'fechando'; depois(revela, 1300);
    },
    ganha: function (pid, n) { atual.f.pts[pid] = (atual.f.pts[pid] || 0) + n; },
    recebe: function (j, p) {
      var f = atual.f, l = String(p.l || ''), falta;
      if (f.fim || j.pid !== f.vez || p.n !== f.n) return;
      if (p.cod) { // arriscou o país inteiro
        if (p.cod !== atual.certa) { this.erra(); return; }
        this.ganha(j.pid, FECHOU + this.faltam() * LETRA / 2); som('sfx/coin', 0.6); this.acaba('fechou'); return;
      }
      if (!/^[A-Z]$/.test(l) || f.usadas.indexOf(l) >= 0) return;
      f.usadas.push(l);
      if (f.letras.indexOf(l) < 0) { this.erra(true); return; }
      this.ganha(j.pid, LETRA); som('sfx/coin', 0.6); narra('tem');
      falta = this.faltam();
      if (!falta) { this.ganha(j.pid, FECHOU); this.acaba('fechou', l); } else this.passa(l);
    },
    chegouGente: function () {
      var f = atual.f, q = atual, n = f.n, eu = this;
      presentes().forEach(function (p) { if (f.ordem.indexOf(p.pid) < 0) f.ordem.push(p.pid); });
      this.pinta();
      // era a vez de quem saiu: espera um pouco e passa, sem perder balão
      if (jogadores[f.vez] && !jogadores[f.vez].on) setTimeout(function () { if (atual === q && fase === 'pergunta' && f.n === n && !jogadores[f.vez].on && presentes().length) eu.passa(); }, 4000);
    },
    nota: function (p) { var n = atual.f.pts[p.pid] || 0; return { correct: n > 0, pts: Math.min(200, n), ms: null, fechou: atual.f.quem === p.pid }; },
    frase: function () { var f = atual.f; return f.quem ? jogadores[f.quem].name + ' completou o nome!' : 'Os balões acabaram!'; },
    revela: function (b) { $('figura').innerHTML = b; }
  };
  // quem é o próximo da fila que ainda está na sala
  function seguinte(f) {
    var k = f.ordem.indexOf(f.vez), i, pid;
    for (i = 1; i <= f.ordem.length; i++) { pid = f.ordem[(k + i) % f.ordem.length]; if (jogadores[pid] && jogadores[pid].on) return pid; }
    return f.vez;
  }
  // Memória: seis pares na TV; o celular só tem os números. No nível 1 o par é a mesma
  // bandeira; do 2 em diante é a bandeira com o nome do país
  var DECORA_MS = 8000, VIRA_MS = 12000, PAR = 40;
  ESPECIAIS.Memoria = {
    ouve: 'vira', evento: 'memoria', semFim: true, semFila: true, semTitulo: true, verbo: '-', revelaMs: 5500,
    prepara: function (q) {
      var l = [q.pais], c;
      while (l.length < 6) { c = sorteiaPais('Memoria'); if (l.indexOf(c) < 0 && !l.some(function (x) { return IGUAIS[x.codigo] === c.codigo; })) l.push(c); }
      q.texto = '';
      q.cartas = sorteia(l.map(function (x) { return { c: x }; }).concat(l.map(function (x) { return { c: x, nome: cfg.difficulty >= 2 }; })));
    },
    mostra: function () {
      var f = atual.f = { ordem: sorteia(presentes()).sort(function (a, b) { return a.score - b.score; }).map(function (p) { return p.pid; }), n: 0, abertas: [], achou: {}, pares: {}, falta: 6, decora: true, seguidas: 0, limite: Date.now() + 105000 };
      f.vez = f.ordem[0];
      $('figura').innerHTML = '<div class="mesa">' + atual.cartas.map(function (x, i) {
        return '<div class="cm"><b class="costas">' + (i + 1) + '</b><i class="face">' + (x.nome ? '<u' + (x.c.nome.length > 13 ? ' class="longo"' : '') + '>' + esc(x.c.nome) + '</u>' : '<img alt="" src="/assets/flags/' + x.c.codigo + '.png">') + '</i></div>';
      }).join('') + '</div>';
      this.pinta();
    },
    pinta: function () {
      var f = atual.f, k = document.querySelectorAll('.cm'), i, d = jogadores[f.vez];
      for (i = 0; i < k.length; i++) k[i].className = 'cm' + (f.achou[i] ? ' achada' : f.decora || f.fim || f.abertas.indexOf(i) >= 0 ? ' aberta' : '');
      $('pergunta').innerHTML = f.fim ? '' : f.decora ? 'Decorem as cartas!' : '<span class="na-vez">' + cara(d) + '</span> Vez de ' + esc(d.name);
      enviada.memoria = { game: partida, round: rodada, vez: f.vez, quem: d.name, n: f.n, abertas: f.abertas, decora: f.decora, fim: !!f.fim, secs: (f.decora ? DECORA_MS : VIRA_MS) / 1000,
        achadas: Object.keys(f.achou).map(function (x) { return [+x, atual.cartas[x].c.codigo]; }) };
    },
    manda: function () { atual.f.n++; this.pinta(); envia('memoria', enviada.memoria); },
    turno: function (comeco) {
      var q = atual, f = q.f, eu = this;
      if (comeco) { conta(DECORA_MS, function () { if (atual === q && fase === 'pergunta') { f.decora = false; som('sfx/shuffle', 0.6); eu.manda(); eu.turno(); } }); return; }
      conta(VIRA_MS, function () {
        if (atual !== q || fase !== 'pergunta' || f.fim) return;
        if (!presentes().length) { eu.turno(); return; }
        eu.passa();
      });
    },
    passa: function () {
      var f = atual.f;
      f.abertas = []; f.trava = false; f.seguidas = 0;
      if (Date.now() > f.limite) { this.acaba(); return; }
      f.vez = seguinte(f); this.manda(); this.turno();
    },
    acaba: function () { var f = atual.f; f.fim = true; f.abertas = []; clearInterval(relogio); this.manda(); fase = 'fechando'; depois(revela, 900); },
    recebe: function (j, p) {
      var f = atual.f, q = atual, eu = this, a, b;
      if (f.fim || f.decora || f.trava || j.pid !== f.vez || p.n !== f.n || !atual.cartas[p.k] || f.achou[p.k] || f.abertas.indexOf(p.k) >= 0) return;
      f.abertas.push(p.k); som('sfx/sticker_paste', 0.5);
      if (f.abertas.length < 2) { this.manda(); return; }
      f.trava = true; clearInterval(relogio); this.manda();
      a = atual.cartas[f.abertas[0]].c; b = atual.cartas[f.abertas[1]].c;
      setTimeout(function () {
        if (atual !== q || f.fim || fase !== 'pergunta') return;
        if (a !== b) { eu.passa(); return; }
        f.abertas.forEach(function (k) { f.achou[k] = 1; });
        f.pares[j.pid] = (f.pares[j.pid] || 0) + 1; f.falta--; f.seguidas++;
        som('sfx/coin', 0.6); fala('nomes_paises', a.nome);
        if (!f.falta) { eu.acaba(); return; }
        // achou: joga de novo, se a turma for pequena (e no máximo dois pares seguidos)
        if (presentes().length === 1 || (presentes().length < 4 && f.seguidas < 2 && j.on)) { f.abertas = []; f.trava = false; eu.manda(); eu.turno(); } else eu.passa();
      }, a === b ? 700 : 1900);
    },
    chegouGente: function () {
      var f = atual.f, q = atual, eu = this;
      presentes().forEach(function (p) { if (f.ordem.indexOf(p.pid) < 0) f.ordem.push(p.pid); });
      if (jogadores[f.vez].on || f.decora) return;
      var vez = f.vez;
      setTimeout(function () { if (atual === q && fase === 'pergunta' && !f.trava && f.vez === vez && !jogadores[vez].on && presentes().length) eu.passa(); }, 4000);
    },
    nota: function (p) { var n = atual.f.pares[p.pid] || 0; return { correct: n > 0, pts: Math.min(160, n * PAR), ms: null, pares: n }; },
    frase: function (r, res) {
      var n = res[0].pares, l = res.filter(function (x) { return x.pares === n; });
      return !n ? 'Ninguém achou um par' : l.length > 1 ? 'Empate: ' + n + (n > 1 ? ' pares' : ' par') + ' cada!' : jogadores[res[0].pid].name + ' achou ' + n + (n > 1 ? ' pares!' : ' par!');
    },
    revela: function () {}
  };
  // o que cada um está fazendo, ao vivo, enquanto joga no próprio celular
  function aoVivo(texto) {
    $('certa').innerHTML = presentes().map(function (p) { return '<span class="ficha' + (respostas[p.pid] ? ' ok' : '') + '">' + cara(p) + ' ' + esc(p.name) + ' <b>' + texto(p) + '</b></span>'; }).join('');
    $('certa').className = presentes().length > 6 ? 'aperto' : '';
    if (fase === 'pergunta') encaixa();
  }
  // Leilão de pistas: as cinco pistas ficam no celular; quem pede menos ganha mais
  var VALE = [150, 120, 90, 60, 30];
  ESPECIAIS.Leilao = {
    ouve: 'lance', semFila: true, verbo: ' terminaram', revelaMs: 5500,
    prepara: function (q) { q.texto = 'Fica na ' + q.pais.continente + '. Que país é esse?'; },
    mostra: function () {
      atual.pistas = {}; enviada.cod = atual.pais.codigo; enviada.vale = VALE; enviada.pistas = atual.pistas; enviada.feitos = {};
      $('figura').innerHTML = '<div class="leilao">' + A.fig('martelo') + '</div><div class="precos">' + VALE.map(function (v, i) { return '<span><small>' + (i + 1) + (i ? ' pistas' : ' pista') + '</small>' + v + '</span>'; }).join('') + '</div>';
      this.chegouGente();
    },
    chegouGente: function () { aoVivo(function (p) { var n = atual.pistas[p.pid] || 1; return respostas[p.pid] ? 'pronto!' : n + (n > 1 ? ' pistas' : ' pista'); }); },
    recebe: function (j, p) {
      if (respostas[j.pid]) return;
      var n = atual.pistas[j.pid] = Math.max(atual.pistas[j.pid] || 1, Math.min(5, Math.max(1, p.n | 0)));
      if (p.cod === atual.certa || p.fim) { respostas[j.pid] = { ok: p.cod === atual.certa, n: n, ms: 0 }; enviada.feitos[j.pid] = 1; som('sfx/coin', 0.5); }
      this.chegouGente(); pintaRespostas(); todosResponderam();
    },
    nota: function (p) { var x = respostas[p.pid], ok = !!x && x.ok; return { correct: ok, pts: ok ? VALE[x.n - 1] : 0, ms: null, pistas: x ? x.n : null }; },
    frase: function (r, res) {
      var b = res[0]; if (!b.correct) return 'Ninguém descobriu';
      return res[1] && res[1].pts === b.pts ? 'Descobriram com ' + b.pistas + (b.pistas > 1 ? ' pistas!' : ' pista só!') : jogadores[b.pid].name + ' descobriu com ' + b.pistas + (b.pistas > 1 ? ' pistas!' : ' pista só!');
    },
    revela: function (b) { $('figura').innerHTML = b; $('certa').className = ''; }
  };
  // Carimbo certeiro: a esteira corre no celular e ele mesmo mede o toque; a internet não atrapalha
  var ALVOS = 5, ESTEIRA = 20;
  ESPECIAIS.Carimbo = {
    ouve: 'carimba', semFim: true, semFila: true, verbo: '-', revelaMs: 5000,
    prepara: function (q, de) {
      var i, l = [], vagas = [], out = sorteia(conhecidos().filter(function (x) { return x !== q.pais && IGUAIS[x.codigo] !== q.pais.codigo; })).slice(0, 9).map(function (x) { return x.codigo; });
      for (i = 0; i < ALVOS; i++) vagas.push(i * 4 + 1 + Math.floor(Math.random() * 3)); // um alvo a cada quatro, nunca colados
      for (i = 0; i < ESTEIRA; i++) l.push(vagas.indexOf(i) >= 0 ? q.pais.codigo : out[(i * 7 + (i >> 3)) % 9]);
      q.esteira = l; q.texto = 'Carimbem a bandeira ' + de;
    },
    mostra: function () {
      atual.feito = {}; enviada.cod = atual.pais.codigo; enviada.nome = atual.pais.nome; enviada.esteira = atual.esteira;
      $('figura').innerHTML = '<div class="bate">' + A.fig('carimbo') + '</div>';
      this.chegouGente();
    },
    chegouGente: function () { aoVivo(function (p) { return (atual.feito[p.pid] || {}).pts || 0; }); },
    recebe: function (j, p) {
      var x = atual.feito[j.pid] || { pts: 0, certos: 0 }, n = Math.max(0, Math.min(ALVOS, p.certos | 0));
      if (!(p.k > (x.k || 0))) return;
      atual.feito[j.pid] = { k: p.k, certos: n, pts: Math.max(0, Math.min(n * 30, p.pts | 0)) };
      this.chegouGente();
    },
    nota: function (p) { var x = atual.feito[p.pid] || { pts: 0, certos: 0 }; return { correct: x.pts > 0, pts: x.pts, ms: null, carimbos: x.certos }; },
    frase: function (r, res) {
      var b = res[0]; if (!b.pts) return 'Ninguém carimbou certo';
      return res[1] && res[1].pts === b.pts ? 'Empate no carimbo!' : jogadores[b.pid].name + ' carimbou melhor: ' + b.carimbos + ' de ' + ALVOS;
    },
    revela: function (b) { $('figura').innerHTML = b; $('certa').className = ''; }
  };
  // Bomba-relógio: quem está com ela diz um país do continente e passa adiante. Ninguém
  // vê o tempo; quem recebe tem sempre uns segundos antes de ela poder explodir
  var DISSE = 15, ESCAPOU = 60, MIN_NA_MAO = 4500, temaAntes = '';
  function vai(cont) { return N.todos().filter(function (p) { return N.vale(p, cont); }); }
  ESPECIAIS.Bomba = {
    ouve: 'passa', evento: 'bomba', semFim: true, semFila: true, verbo: '-', revelaMs: 6500,
    prepara: function (q) {
      var t = ['Europa', 'América'].concat(cfg.difficulty >= 2 ? ['Ásia', 'África'] : [], cfg.difficulty >= 4 ? ['Oceania'] : []);
      q.tema = temaAntes = sorteia(t.filter(function (x) { return x !== temaAntes; }))[0]; q.texto = '';
    },
    mostra: function () {
      var g = presentes(), agora = Date.now(), f = atual.f = { n: 0, ditos: [], pts: {}, vezes: {}, fim: null, comeco: agora, recebeu: agora, visto: agora, tique: agora, calou: 0 };
      f.acaba = agora + Math.min(48000, 20000 + g.length * 3500) + Math.random() * 18000;
      g.forEach(function (p) { f.vezes[p.pid] = 0; });
      f.vez = sorteia(g)[0].pid; f.vezes[f.vez] = 1;
      $('figura').innerHTML = '<div class="bomba"><div class="treme">' + A.fig('bomba') + '</div><div class="dono"></div></div><b class="com"></b>';
      this.pinta();
    },
    pinta: function () {
      var f = atual.f, d = jogadores[f.vez];
      enviada.tema = atual.tema;
      enviada.bomba = { game: partida, round: rodada, vez: f.vez, quem: d.name, n: f.n, ditos: f.ditos, fim: !!f.fim };
      $('pergunta').textContent = 'Países da ' + atual.tema;
      document.querySelector('.dono').innerHTML = cara(d);
      document.querySelector('.com').innerHTML = 'Com ' + esc(d.name);
      $('certa').innerHTML = f.ditos.slice(-4).map(function (c) { return '<span class="ficha"><img alt="" src="/assets/flags/' + c + '.png"> ' + esc(N.pega(c).nome) + '</span>'; }).join(' ');
    },
    turno: function () {
      var q = atual, f = q.f, eu = this;
      clearInterval(relogio);
      relogio = setInterval(function () {
        var agora = Date.now(), passou = agora - f.visto;
        f.visto = agora;
        if (atual !== q || fase !== 'pergunta' || f.fim) { clearInterval(relogio); return; }
        if (!jogadores[f.vez].on) { f.acaba += passou; f.recebeu += passou; return; } // o pavio espera quem caiu
        if (f.calou) { // silêncio antes do estouro: uma resposta a caminho ainda salva
          if (agora - f.calou >= 600) eu.estoura();
          return;
        }
        if (agora >= f.acaba && (agora - f.recebeu >= MIN_NA_MAO || agora >= f.acaba + 12000)) { f.calou = agora; document.querySelector('.treme').className = 'treme calada'; return; }
        // acelera nos primeiros 25 s e fica assim: o ritmo não entrega a hora
        if (agora - f.tique >= Math.max(330, 900 - (agora - f.comeco) / 25000 * 570)) { f.tique = agora; toca('tique', 'effects/sfx/tique.mp3', 0.5); }
      }, 60);
    },
    recebe: function (j, p) {
      var f = atual.f, c = N.pega(p.cod);
      if (f.fim || j.pid !== f.vez || p.n !== f.n) return;
      if (!c || !N.vale(c, atual.tema) || f.ditos.indexOf(c.cod) >= 0) { envia('bomba', enviada.bomba); return; }
      f.ditos.push(c.cod); f.pts[j.pid] = (f.pts[j.pid] || 0) + DISSE;
      som('sfx/coin', 0.5); if (!c.extra) fala('nomes_paises', c.nome);
      this.passa();
    },
    passa: function () {
      var f = atual.f, g = presentes().filter(function (p) { return p.pid !== f.vez; }), menos;
      if (!g.length) { this.apaga(); return; }
      if (f.ditos.length >= vai(atual.tema).length) { this.apaga(); return; } // disseram todos!
      // vai para quem segurou menos vezes; quem chegou agora entra na média
      menos = Math.min.apply(null, Object.keys(f.vezes).filter(function (k) { return k !== f.vez && jogadores[k] && jogadores[k].on; }).map(function (k) { return f.vezes[k]; }));
      if (!isFinite(menos)) menos = 0;
      g.forEach(function (p) { if (f.vezes[p.pid] === undefined) f.vezes[p.pid] = menos; });
      f.vez = sorteia(g.filter(function (p) { return f.vezes[p.pid] <= menos; }))[0].pid;
      f.vezes[f.vez]++; f.n++; f.recebeu = Date.now(); f.calou = 0;
      document.querySelector('.treme').className = 'treme';
      this.pinta(); envia('bomba', enviada.bomba);
    },
    estoura: function () {
      var f = atual.f;
      f.fim = 'bum'; f.quem = f.vez; atual.titulo = 'Bum!';
      para('tique'); som('sfx/explosao', 0.9); setTimeout(function () { if (atual && atual.f === f) narra('bum'); }, 450);
      $('figura').innerHTML = '<div class="bomba estouro">' + A.fig('explosao') + '<div class="dono">' + cara(jogadores[f.quem]) + '</div></div>';
      this.fecha1();
    },
    apaga: function () { atual.f.fim = 'apagou'; atual.titulo = 'Ufa!'; this.fecha1(); },
    fecha1: function () {
      clearInterval(relogio);
      enviada.bomba.fim = true; envia('bomba', enviada.bomba);
      fase = 'fechando'; depois(revela, 1500);
    },
    chegouGente: function () { // com a bomba na mão de quem saiu: uns segundos para voltar, depois ela segue
      var q = atual, f = q.f, n = f.n, eu = this;
      if (jogadores[f.vez].on && presentes().length > 1) return;
      setTimeout(function () {
        if (atual !== q || fase !== 'pergunta' || f.fim || !presentes().length) return;
        if (presentes().length < 2) eu.apaga(); // ficou uma pessoa só
        else if (f.n === n && !jogadores[f.vez].on) eu.passa();
      }, 5000);
    },
    nota: function (p) {
      var f = atual.f, n = Math.min(90, f.pts[p.pid] || 0), salvo = f.fim === 'bum' && p.pid !== f.quem && (p.on || n > 0);
      return { correct: salvo, pts: n + (salvo ? ESCAPOU : 0), ms: null, explodiu: p.pid === f.quem };
    },
    frase: function () {
      var f = atual.f, faltou = vai(atual.tema).filter(function (p) { return f.ditos.indexOf(p.cod) < 0 && !p.extra; }).slice(0, 12); // a lista começa pelos mais conhecidos
      if (!f.quem) return faltou.length ? 'A bomba apagou!' : 'Vocês disseram todos os países!';
      return 'Explodiu com ' + jogadores[f.quem].name + '!' + (faltou.length ? ' Dava ' + sorteia(faltou)[0].nome : '');
    },
    revela: function () { if (!atual.f.quem) $('figura').innerHTML = '<div class="bomba">' + A.fig('bomba') + '</div>'; }
  };
  function palpite(j, p) {
    if (fase !== 'pergunta' || atual.jogo !== 'Desenho' || p.round !== rodada || p.game !== partida || j.pid === atual.artista || respostas[j.pid]) return;
    var agora = Date.now(), c = countries.filter(function (x) { return x.codigo === p.cod; })[0];
    if (!c || agora - (j.palpiteEm || 0) < 700) return;
    j.palpiteEm = agora;
    var ok = c.codigo === atual.certa || IGUAIS[atual.certa] === c.codigo;
    if (ok) { respostas[j.pid] = { choice: c.codigo, ms: tempoJusto(p.ms) }; som('sfx/coin', 0.6); }
    envia('palpite', { pid: j.pid, ok: ok, cod: c.codigo, round: rodada });
    var d = document.createElement('span');
    d.className = 'ficha ' + (ok ? 'ok' : 'nao'); d.innerHTML = ok ? ficha(j, ' acertou!') : cara(j) + ' ' + esc(c.nome);
    $('certa').appendChild(d); while ($('certa').children.length > 4) $('certa').removeChild($('certa').firstChild);
    pintaRespostas(); todosResponderam();
  }

  // placar = corrida: o bichinho avança na pista e a chegada é o fim da partida
  function trecho(pts, lider, r) { return lider > 0 ? pts / lider * (0.12 + 0.88 * r / perguntas.length) : 0; }
  function corrida(l) {
    l = l.slice(0, MAX_TELA);
    var js = l.map(function (p) { return jogadores[p.pid]; }), box = $('placar'), minha = partida + rodada, tops = [];
    var antes = js.slice().sort(function (a, b) { return b.antes - a.antes || a.ordem - b.ordem; });
    $('t-placar').className = 'tela' + (l.length > 6 ? ' muitos' : l.length < 4 ? ' poucos' : '');
    box.className = 'corrida';
    box.innerHTML = js.map(function (p, i) {
      return '<div class="linha ' + (l[i].place === 1 ? 'lider tira-manga' : 'tira-creme') + '"><span class="pos">' + (p.score && l[i].place < 4 ? fig('medalha' + l[i].place) : l[i].place + 'º') + '</span><span class="nome">' + esc(p.name) +
        '</span><div class="pista"><div class="rastro"></div><div class="corredor">' + cara(p) + '</div></div><b class="pontos">' + p.antes + '</b>' +
        '<em>' + (p.score > p.antes ? '+' + (p.score - p.antes) : '') + '</em></div>';
    }).join('');
    var ln = box.children, i;
    for (i = 0; i < ln.length; i++) tops.push(ln[i].offsetTop);
    var pista = ln[0].querySelector('.pista').clientWidth, corpo = ln[0].querySelector('.corredor').offsetWidth;
    function poe(i, dy, x) {
      ln[i].style.transform = 'translateY(' + dy + 'px)';
      ln[i].querySelector('.corredor').style.transform = 'translateX(' + Math.round(x * (pista - corpo)) + 'px)';
      ln[i].querySelector('.rastro').style.transform = 'scaleX(' + ((x * (pista - corpo) + corpo / 2) / pista) + ')';
    }
    var trocou = false, la = antes[0].antes;
    js.forEach(function (p, i) { var j = antes.indexOf(p); if (j !== i) trocou = true; poe(i, tops[j] - tops[i], trecho(p.antes, la, rodada - 1)); });
    box.offsetHeight; // aplica a posição antiga antes de animar
    setTimeout(function () {
      if (partida + rodada !== minha || fase !== 'placar') return;
      box.className = 'corrida anda';
      som(trocou && rodada > 1 ? 'sfx/streak' : 'sfx/coin', 0.6);
      js.forEach(function (p, i) { poe(i, 0, trecho(p.score, l[0].score, rodada)); });
      var ini = Date.now(), cont = setInterval(function () {
        var k = Math.min(1, (Date.now() - ini) / 1000);
        if (partida + rodada !== minha || fase !== 'placar') k = 1;
        js.forEach(function (p, i) { if (ln[i]) ln[i].querySelector('.pontos').textContent = Math.round(p.antes + (p.score - p.antes) * k); });
        if (k === 1) clearInterval(cont);
      }, 50);
    }, 450);
  }
  function pintaPodio(l) {
    var tres = l.slice(0, 3), ordemTela = tres.length === 3 ? [1, 0, 2] : tres.length === 2 ? [1, 0] : [0];
    $('t-placar').className = 'tela';
    $('placar').className = 'podio' + (l.length > 3 ? ' cheio' : '');
    $('placar').innerHTML = (l.length ? ordemTela : []).map(function (i) {
      var p = l[i], v = p.place === 1 && p.score > 0;
      return '<div class="degrau d' + p.place + (v ? ' campeao' : '') + '"><div class="topo-p">' + (v ? '<span class="coroa">' + A.fig('coroa') + '</span>' : '') + cara(jogadores[p.pid]) + '<div class="nome-p">' + esc(p.name) + '</div></div><div class="bloco bloco-' + ['manga', 'ceu', 'rosa'][p.place - 1] + '"><span>' + (p.score ? fig('medalha' + p.place) : p.place + 'º') + '</span><b>' + p.score + '</b></div></div>';
    }).join('') + '<div class="resto">' + l.slice(3, MAX_TELA).map(function (p) {
      return '<span class="ficha">' + p.place + 'º ' + ficha(jogadores[p.pid], ' <b>' + p.score + '</b>') + '</span>';
    }).join('') + '</div>';
  }
  function confete() {
    var h = '', cores = ['#fbbf24', '#f472b6', '#60a5fa', '#4ade80', '#a78bfa', '#fb7185'];
    for (var i = 0; i < 36; i++) {
      var s = (Math.random() * 2.2).toFixed(2) + 's', d = (2.6 + Math.random() * 2).toFixed(2) + 's';
      h += '<i style="left:' + Math.round(Math.random() * 98) + '%;background:' + cores[i % 6] + ';-webkit-animation-delay:' + s + ';animation-delay:' + s + ';-webkit-animation-duration:' + d + ';animation-duration:' + d + '"></i>';
    }
    $('confete').innerHTML = h;
  }
  // na sala, o bichinho pula quando o dono toca nele no celular
  function pulo(j) {
    if (fase === 'sala') [].forEach.call($('jogadores').children, function (x) {
      if (x.getAttribute('data-pid') === j.pid) { x.className = 'gente'; x.offsetWidth; x.className = 'gente pula'; }
    });
  }
  // reação mandada do celular: sobe pela lateral, sem tapar a pergunta
  function emote(j, e) {
    if (!B.EMOTES[e]) return;
    var agora = Date.now(), box = $('emotes');
    if (agora - (j.emoteEm || 0) < 600 || box.children.length > 11) return;
    j.emoteEm = agora;
    pulo(j);
    var d = document.createElement('div'), esq = Math.random() < 0.5;
    d.className = 'emote'; d.style[esq ? 'left' : 'right'] = (0.5 + Math.random() * 4) + 'vw';
    d.innerHTML = '<span>' + A.fig('e' + e) + '</span>' + cara(j);
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) box.removeChild(d); }, 2800);
  }
  function placar() {
    if (rodada >= perguntas.length) { podio(); return; }
    fase = 'placar';
    var l = classificacao();
    envia('scoreboard', { list: l, round: rodada, total: perguntas.length });
    $('placar-rodape').textContent = 'Rodada ' + rodada + ' de ' + perguntas.length + ' · Sala ' + codigo;
    tema('petroleo'); mostra('t-placar'); titulo('placar-titulo', 'Corrida das bandeiras', 0.8); corrida(l);
    depois(proxima, PLACAR_MS);
    var fala1 = comenta(l);
    if (fala1) setTimeout(function () { if (fase === 'placar') narra(fala1, function (dur) { if (fase === 'placar') depois(proxima, Math.max(PLACAR_MS - 900, dur + 300)); }); }, 900);
  }
  // um comentário por placar, no máximo; sem novidade, silêncio
  function comenta(l) {
    var a = l.map(function (p) { return jogadores[p.pid]; }), topo, antes;
    if (a.length < 2) return null;
    topo = a.filter(function (p) { return p.score === a[0].score; });
    antes = Math.max.apply(null, a.map(function (p) { return p.antes; }));
    if (rodada > 1 && topo.length === 1 && a[0].antes < antes) return 'virada';
    if (ultimo.certos === 0) return 'ninguem';
    if (topo.length > 1 && a[0].score) return 'empate';
    if (ultimo.certos === ultimo.total) return 'todos';
    return null;
  }
  function podio() {
    fase = 'podio';
    var l = classificacao(), venceu = l.filter(function (p) { return p.place === 1; });
    envia('gameover', { rank: l, game: partida, leader: dono() });
    var frase = !l.length || !venceu[0].score ? 'Fim de jogo!'
      : venceu.length > 1 ? 'Empate: ' + venceu.map(function (p) { return p.name; }).join(' e ') + '!' : venceu[0].name + ' venceu!';
    $('placar-rodape').textContent = '';
    tema('roxo podio'); mostra('t-placar'); pintaPodio(l); titulo('placar-titulo', frase, 0.86);
    if (l.length && venceu[0].score) { confete(); som('sfx/victory', 0.7); }
    setTimeout(function () { if (fase === 'podio' && l.length && venceu[0].score) narra(venceu.length > 1 ? 'fimempate' : 'fim'); }, 1500);
    $('fim').className = ''; $('denovo').focus();
  }

  // ───────── sabotagem ─────────
  function sabotagem() {
    fase = 'sabotagem'; jogadas = {}; solta();
    envia('sabotage-open', { players: presentes().map(resumo) });
    $('rodada').textContent = 'Antes da rodada ' + rodada; $('respostas').textContent = '';
    tema('tinta');
    $('pergunta').className = 'faixa-creme fita';
    $('pergunta').textContent = 'No celular: quem vocês vão atrapalhar?';
    $('figura').className = ''; $('figura').innerHTML = A.fig('capeta'); $('quem').innerHTML = ''; $('quem').className = '';
    mostra('t-jogo'); titulo('certa', 'Sabotagem!'); som('sfx/defeat', 0.45); narra('sabotagem');
    conta(SABOTA_MS, mostraSabotagem);
  }
  function todosSabotaram() { if (presentes().every(function (p) { return jogadas[p.pid]; })) mostraSabotagem(); }
  function mostraSabotagem() {
    if (fase !== 'sabotagem') return;
    fase = 'sabotados'; clearInterval(relogio);
    var golpes = [];
    Object.keys(jogadas).forEach(function (pid) {
      var g = jogadas[pid];
      if (!g.alvo) return;
      sabotados[g.alvo] = g.poder;
      golpes.push({ from: jogadores[pid].name, to: jogadores[g.alvo].name, toPid: g.alvo, power: g.poder });
    });
    envia('sabotage-hit', { hits: golpes });
    $('pergunta').textContent = golpes.length ? 'Olha o que vem aí…' : 'Ninguém sabotou ninguém';
    $('figura').innerHTML = A.fig(golpes.length ? 'capeta' : 'anjo'); $('certa').textContent = '';
    $('quem').className = golpes.length > 4 ? 'muitos' : '';
    $('quem').innerHTML = golpes.map(function (h) { return '<span class="ficha">' + esc(h.from) + ' ' + fig(PODERES[h.power]) + ' ' + esc(h.to) + '</span>'; }).join('');
    encaixa();
    if (golpes.length) som('sfx/ice_break', 0.6);
    depois(pergunta, golpes.length ? 3500 : 1500);
  }

  // ───────── QR (versão 3, correção L, até 53 letras) ─────────
  function matrizQR(texto) {
    var N = 29, DADOS = 55, EC = 15, i, j, bits = [];
    if (texto.length > 53) return null;
    function poe(v, n) { for (var b = n - 1; b >= 0; b--) bits.push((v >> b) & 1); }
    poe(4, 4); poe(texto.length, 8);
    for (i = 0; i < texto.length; i++) poe(texto.charCodeAt(i), 8);
    poe(0, Math.min(4, DADOS * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (i = 0; bits.length < DADOS * 8; i++) poe(i % 2 ? 17 : 236, 8);
    var cw = [];
    for (i = 0; i < DADOS; i++) cw.push(parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
    // correção de erros (Reed-Solomon)
    var ex = [], lg = [], x = 1;
    for (i = 0; i < 255; i++) { ex[i] = x; lg[x] = i; x <<= 1; if (x & 256) x ^= 285; }
    function mul(a, b) { return a && b ? ex[(lg[a] + lg[b]) % 255] : 0; }
    var ger = [1];
    for (i = 0; i < EC; i++) {
      var novo = ger.concat(0);
      for (j = 0; j < ger.length; j++) novo[j + 1] ^= mul(ger[j], ex[i]);
      ger = novo;
    }
    var resto = cw.slice();
    for (i = 0; i < EC; i++) resto.push(0);
    for (i = 0; i < DADOS; i++) { var f = resto[i]; if (f) for (j = 0; j < ger.length; j++) resto[i + j] ^= mul(ger[j], f); }
    cw = cw.concat(resto.slice(DADOS));

    var m = []; for (i = 0; i < N; i++) { m.push([]); for (j = 0; j < N; j++) m[i].push(null); }
    function canto(l, c) {
      for (var a = -1; a <= 7; a++) for (var b = -1; b <= 7; b++) {
        if (l + a < 0 || c + b < 0 || l + a >= N || c + b >= N) continue;
        var d = Math.max(Math.abs(a - 3), Math.abs(b - 3));
        m[l + a][c + b] = d === 2 || d === 4 ? 0 : 1;
      }
    }
    canto(0, 0); canto(0, N - 7); canto(N - 7, 0);
    for (i = -2; i <= 2; i++) for (j = -2; j <= 2; j++) m[22 + i][22 + j] = Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1;
    for (i = 8; i < N - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1;
    var fmt = '111011111000100'; // correção L, máscara 0
    for (i = 0; i < 15; i++) {
      var v = +fmt.charAt(i);
      if (i < 6) m[8][i] = v; else if (i === 6) m[8][7] = v; else if (i === 7) m[8][8] = v; else if (i === 8) m[7][8] = v; else m[14 - i][8] = v;
      if (i < 7) m[N - 1 - i][8] = v; else m[8][N - 15 + i] = v;
    }
    m[N - 8][8] = 1;
    var n = 0, sobe = true;
    for (var col = N - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (i = 0; i < N; i++) {
        var lin = sobe ? N - 1 - i : i;
        for (j = 0; j < 2; j++) {
          if (m[lin][col - j] !== null) continue;
          var bit = n < cw.length * 8 ? (cw[n >> 3] >> (7 - n % 8)) & 1 : 0; n++;
          m[lin][col - j] = (lin + col - j) % 2 === 0 ? bit ^ 1 : bit;
        }
      }
      sobe = !sobe;
    }
    return m;
  }
  function desenhaQR(texto) {
    var m = matrizQR(texto);
    if (!m) { $('qr').className = 'some'; return; }
    var cv = document.createElement('canvas'), g = cv.getContext('2d'), z = 16;
    cv.width = cv.height = m.length * z; g.fillStyle = '#0f1b2d';
    m.forEach(function (l, i) { l.forEach(function (p, j) { if (p) g.fillRect(j * z, i * z, z, z); }); });
    $('qr').appendChild(cv);
  }
  window.DG_TV = { matrizQR: matrizQR, roteiro: null };

  // ───────── início ─────────
  if (!C.SUPABASE_URL) { $('carregando-msg').textContent = 'O modo TV precisa do jogo online.'; return; }
  if (!window.WebSocket) { $('carregando-msg').textContent = 'O navegador desta TV é antigo demais para o jogo.'; return; }
  try { codigo = sessionStorage.getItem('dg_tv'); } catch (e) {} // recarregou a página: mesma sala
  if (!codigo) { codigo = sorteiaCodigo(); try { sessionStorage.setItem('dg_tv', codigo); } catch (e) {} }
  $('codigo').innerHTML = A.letras(codigo, 'petroleo', true);
  [].forEach.call(document.querySelectorAll('[data-letras]'), function (e) { e.innerHTML = A.letras(e.getAttribute('data-letras'), 'petroleo'); });
  $('tempo').innerHTML = A.fig('aviao'); $('som').innerHTML = fig('mudo') + ' ' + $('som').innerHTML;
  desenhaQR(location.protocol + '//' + location.host + '/?sala=' + codigo);
  Object.keys(MODOS).forEach(function (m) { // escolher o jogo também pela tela grande
    var b = document.createElement('button');
    b.innerHTML = fig(A.ICONE[m]) + ' ' + MODOS[m]; b.setAttribute('data-m', m);
    b.onclick = function () { if (fase === 'sala') { cfg.mode = m; pintaSala(); avisaSala(); } };
    $('modos').appendChild(b);
  });
  $('sala-cod').textContent = 'Sala ' + codigo;
  window.addEventListener('resize', remede);
  pintaSala();
  $('comecar').onclick = function () { if (fase === 'sala') comeca(); };
  $('denovo').onclick = function () { if (fase === 'podio') comeca(); };
  $('outro').onclick = function () { if (fase === 'podio') voltaSala(); };
  document.addEventListener('keydown', liberaSom, true);
  document.addEventListener('click', liberaSom, true);
  if (ctx) {
    ctx.onstatechange = function () {
      if (ctx && ctx.state === 'running' && $('som').className.indexOf('some') !== 0) { avisaSom(false); som('sfx/coin', 0.6); }
    };
    setTimeout(function () { if (barrado()) avisaSom(true); else if (ctx && !ctx.state) confereRelogio(1); }, 1000); // descobre já na sala se o som está barrado
    ['sfx/coin', 'sfx/streak', 'sfx/victory', 'sfx/whoosh'].forEach(function (n) { baixa('effects/' + n + '.mp3'); });
    // as falas curtas da forca e do placar têm que sair na hora
    ['tem', 'nao', 'virada', 'ninguem', 'todos', 'fim', 'comeco', 'bum'].forEach(function (n) { for (var i = 1; i <= VARIAS[n]; i++) baixa('tv/' + n + i + '.mp3'); });
    baixa('effects/sfx/tique.mp3'); baixa('effects/sfx/explosao.mp3');
    // saiu do navegador da TV: a Web Audio não para sozinha
    document.addEventListener('visibilitychange', function () { if (document.hidden) { para('voz'); para('efeito'); } });
  } else som('ui/tap', 0.01);
  try { ajusta(JSON.parse(localStorage.getItem('dg_tv_cfg')) || {}); pintaSala(); } catch (e) {}
  conecta();
})();
