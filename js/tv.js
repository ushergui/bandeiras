/* Telão da TV: a TV é a dona da partida. Mostra a pergunta, recebe as respostas
   dos celulares e conta os pontos. Não usa login nem grava nada no banco: só o
   canal de tempo real da sala.
   ES5 de propósito — navegador da LG (webOS) é um Chrome bem antigo. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var C = window.DG_CONFIG || {};
  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0, 1
  var MODOS = {
    NomePorBandeira: 'De que país é a bandeira?', BandeiraPorPais: 'Qual é a bandeira?',
    Mapa: 'De que país é o formato?', PaisPorCapital: 'Capitais', ContinentePorPais: 'Continentes'
  };
  var COMO = {
    NomePorBandeira: 'A bandeira aparece aqui. Toque no nome do país no celular!', BandeiraPorPais: 'O país aparece aqui. Ache a bandeira dele no celular!',
    Mapa: 'Olhe o contorno e descubra o país!', PaisPorCapital: 'De qual país é esta capital?', ContinentePorPais: 'Em qual continente fica o país?'
  };
  var PODERES = { borrao: 'gosma', embaralha: 'embaralha', congela: 'gelo' }; // desenhos em js/arte.js
  var A = window.DG_ARTE;
  var B = window.DG_BICHOS, MAX_TELA = 12;
  var SEM_CONTORNO = ['mh', 'fm', 'tv', 'ug'];     // sem desenho em assets/shapes
  var IGUAIS = { id: 'mc', mc: 'id', td: 'ro', ro: 'td' }; // bandeiras que ninguém distingue
  var REVELA_MS = 2500, PLACAR_MS = 3000, CARTELA_MS = 3600, SABOTA_MS = 12000;
  // acertou = 100; na hora ganha mais 50, que vão caindo até o tempo acabar
  var PONTOS = 100, RAPIDEZ = 50;
  var FOLGA_MS = 400, ATRASO_MAX = 1500; // resposta a caminho / o quanto a internet pode atrasar

  var cfg = { mode: 'NomePorBandeira', difficulty: 2, rounds: 10, secs: 10, sab: false };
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
  function depois(fn, ms) { clearTimeout(espera); espera = setTimeout(fn, ms); }
  function conta(ms, fim) { // barra de tempo
    clearInterval(relogio); t0 = Date.now();
    relogio = setInterval(function () {
      var falta = Math.max(0, ms - (Date.now() - t0));
      $('tempo').style.transform = 'translateX(' + ((1 - falta / ms) * 100).toFixed(1) + '%)'; // o avião voa até o destino
      var sg = String(Math.ceil(falta / 1000));
      if ($('segundos').textContent !== sg) { $('segundos').textContent = sg; $('segundos').className = falta <= 3000 ? 'pouco' : ''; }
      if (!falta) { clearInterval(relogio); fim(); }
    }, 100);
  }
  function segundos(ms) { return (ms / 1000).toFixed(1).replace('.', ',') + ' s'; }
  // o celular mede desde que a pergunta apareceu NELE (internet lenta não tira
  // ponto); a TV só aceita um tempo que combine com a hora em que chegou
  function tempoJusto(ms) {
    var chegou = Date.now() - t0;
    ms = typeof ms === 'number' && isFinite(ms) ? ms : chegou;
    return Math.min(cfg.secs * 1000, Math.max(0, chegou - ATRASO_MAX, Math.min(ms, chegou)));
  }
  // ───────── som ─────────
  // A LG só aguenta UM <audio> por vez (vários brigam pelo decodificador e a voz
  // some); por isso tudo toca pela Web Audio, e o <audio> fica só de reserva.
  // https://webostv.developer.lge.com/develop/guides/multi-sound-playback
  var AC = window.AudioContext || window.webkitAudioContext, ctx = null, sons = {}, tocando = {}, pedido = {}, tag = null;
  try { ctx = AC ? new AC() : null; } catch (e) {}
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
      if (x.status !== 200) { falhou(); return; }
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
  function toca(canal, src, vol) {
    para(canal);
    if (!ctx) { tocaTag(canal, src, vol); return; }
    var meu = pedido[canal], quando = Date.now();
    baixa(src, function (buf) {
      // barrado: não enfileira, senão tudo tocaria junto quando o som fosse liberado
      if (meu !== pedido[canal] || Date.now() - quando > 3000 || ctx.state !== 'running') return;
      var n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = buf; g.gain.value = vol; n.connect(g); g.connect(ctx.destination);
      tocando[canal] = n; n.start(0);
    });
  }
  function tocaTag(canal, src, vol) {
    try {
      if (!tag) tag = new Audio();
      if (canal !== 'voz' && tag.src && !tag.paused && !tag.ended) return; // a voz tem preferência
      tag.src = '/assets/audio/' + src; tag.volume = vol;
      var p = tag.play();
      if (p && p.then) p.then(function () { avisaSom(false); }, function (e) { if (e && e.name === 'NotAllowedError') avisaSom(true); });
    } catch (e) {}
  }
  function som(nome, vol) { toca('efeito', 'effects/' + nome + '.mp3', vol || 0.6); }
  function arquivo(pasta, nome) { return pasta + '/' + encodeURIComponent(nome.toLowerCase().replace(/ /g, '_').replace(/\./g, '')) + '.mp3'; }
  function fala(pasta, nome) { toca('voz', arquivo(pasta, nome), 1); }
  function liberaSom() {
    if ($('som').className.indexOf('some') === 0) return;
    if (!ctx) { som('sfx/coin', 0.6); return; }
    ctx.resume();
  }
  // só lê a pergunta quando ela não entrega a resposta
  function falaPergunta() {
    var c = atual.pais;
    if (cfg.mode === 'BandeiraPorPais') fala('bandeiras', c.nome);
    else if (cfg.mode === 'PaisPorCapital') fala('capitais', c.capital);
    else if (cfg.mode === 'ContinentePorPais') fala('continente_do_pais', c.nome);
    else para('voz');
    if (ctx && cfg.mode !== 'ContinentePorPais') baixa(arquivo('nomes_paises', c.nome)); // já deixa pronto para a resposta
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
      if (!j.on) chegou = true;
      j.name = String(x.name || 'jogador').slice(0, 20); j.avatar = String(x.avatar || '🙂').slice(0, 8);
    });
    Object.keys(jogadores).forEach(function (pid) {
      jogadores[pid].on = !!presencas[pid];
      if (!presencas[pid] && fase === 'sala') delete jogadores[pid]; // no meio do jogo guarda os pontos
    });
    // todo mundo saiu: a TV volta sozinha para a sala
    if (fase === 'sala' || presentes().length) { clearTimeout(vazio); vazio = null; }
    else if (!vazio) vazio = setTimeout(function () { vazio = null; if (fase !== 'sala' && !presentes().length) voltaSala(); }, fase === 'podio' ? 4000 : 20000);
    pintaSala(); avisaSala();
    // entrou ou voltou no meio: recebe a pergunta que está na tela
    if (chegou && fase === 'pergunta') envia('question', enviada);
    if (fase === 'pergunta') { pintaRespostas(); todosResponderam(); }
    if (fase === 'sabotagem') todosSabotaram();
  }
  function avisaSala() { envia('lobby', { players: presentes().map(resumo), phase: fase === 'sala' ? 'lobby' : fase, leader: dono(), cfg: cfg }); }

  function ouve(ev, p) {
    var j = jogadores[p.pid];
    if (!j) return;
    if (ev === 'answer') {
      if (fase !== 'pergunta' || respostas[p.pid] || (p.round && p.round !== rodada)) return;
      respostas[p.pid] = { choice: p.choice, ms: tempoJusto(p.ms) };
      pintaRespostas(); todosResponderam();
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
    $('cfg').textContent = 'Nível ' + cfg.difficulty + ' · ' + cfg.rounds + ' rodadas' + (cfg.sab ? ' · com sabotagem' : '');
    var b = $('comecar'), eraDesligado = b.disabled;
    b.disabled = !l.length;
    b.textContent = l.length ? 'Começar' : 'Esperando jogadores';
    if (l.length && eraDesligado) b.focus(); // o OK do controle já começa
    if (d) $('cfg').textContent += ' · ' + d.name + ' escolhe no celular';
  }
  function voltaSala() {
    clearTimeout(espera); clearInterval(relogio); clearTimeout(vazio); vazio = null; para('voz');
    fase = 'sala'; $('fim').className = 'some'; $('confete').innerHTML = '';
    Object.keys(jogadores).forEach(function (k) { if (!jogadores[k].on) delete jogadores[k]; });
    $('comecar').disabled = true;
    tema('petroleo'); naTela = {}; mostra('t-sala'); pintaSala(); avisaSala();
  }

  // ───────── perguntas ─────────
  function monta() {
    var base = countries.filter(function (c) { return cfg.mode !== 'Mapa' || SEM_CONTORNO.indexOf(c.codigo) < 0; });
    var pool = base.filter(function (c) { return c.nivel === cfg.difficulty; });
    if (pool.length < cfg.rounds + 4) pool = base.filter(function (c) { return c.nivel <= Math.max(2, cfg.difficulty); });
    var novos = pool.filter(function (c) { return !usados[c.codigo]; }); // não repete entre uma partida e outra
    if (novos.length < cfg.rounds) { usados = {}; novos = pool; }
    var conts = [];
    base.forEach(function (c) { if (conts.indexOf(c.continente) < 0) conts.push(c.continente); });
    return sorteia(novos).slice(0, cfg.rounds).map(function (c) {
      usados[c.codigo] = 1;
      var de = c.artigo + ' ' + c.nome, q = { pais: c, certa: c.codigo };
      if (cfg.mode === 'ContinentePorPais') {
        q.texto = 'Qual é o continente ' + de + '?'; q.certa = c.continente;
        q.opts = sorteia(conts.filter(function (x) { return x !== c.continente; })).slice(0, 3).concat(c.continente)
          .map(function (x) { return { k: x, label: x }; });
      } else {
        var outros = sorteia(base.filter(function (x) { return x !== c && IGUAIS[c.codigo] !== x.codigo; }));
        var perto = outros.filter(function (x) { return x.continente === c.continente; });
        var longe = outros.filter(function (x) { return x.continente !== c.continente; });
        q.opts = perto.concat(longe).slice(0, 3).concat(c).map(function (x) {
          return { k: x.codigo, label: x.nome, img: cfg.mode === 'BandeiraPorPais' ? 'assets/flags/' + x.codigo + '.png' : null };
        });
        if (cfg.mode === 'NomePorBandeira') { q.texto = 'De qual país é esta bandeira?'; q.img = '/assets/flags/' + c.codigo + '.png'; }
        else if (cfg.mode === 'Mapa') { q.texto = 'De qual país é este formato?'; q.img = '/assets/shapes/' + c.codigo + '.svg'; q.forma = true; }
        else if (cfg.mode === 'PaisPorCapital') q.texto = c.capital + ' é a capital de qual país?';
        else q.texto = 'Qual é a bandeira ' + de + '?';
      }
      q.opts = sorteia(q.opts);
      return q;
    });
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
    lista().forEach(function (p) { if (p.on) p.score = p.antes = 0; else delete jogadores[p.pid]; });
    $('fim').className = 'some'; $('confete').innerHTML = '';
    for (var k in sons) if (sons[k].buf && k.indexOf('effects/')) delete sons[k]; // solta as vozes da partida anterior
    perguntas = monta(); rodada = 0; sabotados = {};
    envia('start', { mode: cfg.mode, rounds: perguntas.length, game: partida, how: COMO[cfg.mode] });
    cartela();
  }
  // abertura: o nome do jogo em letras recortadas, na cor dele
  function cartela() {
    fase = 'cartela'; clearInterval(relogio);
    tema(A.TEMA[cfg.mode]);
    $('cartela-icone').innerHTML = A.fig(A.ICONE[cfg.mode]);
    $('cartela-como').textContent = COMO[cfg.mode];
    $('cartela-quem').className = presentes().length > 8 ? 'cheia' : '';
    $('cartela-quem').innerHTML = presentes().slice(0, MAX_TELA).map(cara).join('');
    mostra('t-cartela'); titulo('cartela-titulo', MODOS[cfg.mode], 0.86, 0.36);
    som('sfx/whoosh', 0.6);
    depois(proxima, CARTELA_MS);
  }
  function proxima() {
    rodada++;
    if (rodada > perguntas.length) { podio(); return; }
    if (cfg.sab && rodada >= 3 && rodada % 2 === 1 && presentes().length > 1) sabotagem();
    else pergunta();
  }
  function pergunta() {
    fase = 'preparando';
    var esta = atual = perguntas[rodada - 1];
    carrega(atual.img, function (img) {
      if (fase !== 'preparando' || atual !== esta) return; // a sala fechou enquanto carregava
      respostas = {}; fase = 'pergunta';
      $('rodada').textContent = 'Rodada ' + rodada + ' de ' + perguntas.length;
      $('pergunta').textContent = atual.texto;
      $('pergunta').className = 'faixa-creme fita' + (atual.img ? '' : ' sozinha'); // só texto: ocupa a tela
      $('figura').innerHTML = ''; $('certa').textContent = ''; $('quem').innerHTML = ''; $('quem').className = 'fila';
      $('figura').className = atual.img ? '' : 'menor';
      if (img) $('figura').appendChild(selo(img, atual.forma));
      tema(A.TEMA[cfg.mode]);
      mostra('t-jogo');
      // sem a imagem nem a resposta certa: o celular só leva as opções
      enviada = { game: partida, round: rodada, total: perguntas.length, instruction: 'Olhe para a TV', mode: cfg.mode, opts: atual.opts, sabotages: sabotados };
      sabotados = {};
      envia('question', enviada);
      pintaRespostas(); falaPergunta();
      conta(cfg.secs * 1000, function () { depois(revela, FOLGA_MS); });
    });
    var prox = perguntas[rodada]; if (prox && prox.img) new Image().src = prox.img;
  }
  // a bandeira vira selo; o contorno do mapa, um recorte em cima do papel
  function selo(img, forma) {
    var d = document.createElement('div');
    d.className = forma ? 'carta bloco-creme' : 'selo';
    if (forma) img.className = 'forma';
    d.appendChild(img); return d;
  }
  // embaixo da pergunta: cada um acende quando responde
  function pintaRespostas() {
    var l = presentes(), q = $('quem'), i, k;
    $('respostas').textContent = l.filter(function (p) { return respostas[p.pid]; }).length + ' de ' + l.length + ' responderam';
    if (fase !== 'pergunta') return;
    l = l.slice(0, MAX_TELA);
    q.className = 'fila' + (l.length > 8 ? ' cheia' : '');
    k = l.map(function (p) { return p.pid; }).join();
    if (q.getAttribute('data-k') !== k || !q.children.length) { q.setAttribute('data-k', k); q.innerHTML = l.map(cara).join(''); }
    for (i = 0; i < l.length; i++) q.children[i].className = 'cara' + (respostas[l[i].pid] ? ' pronto' : '');
  }
  function todosResponderam() {
    var p = presentes();
    if (p.length && p.every(function (x) { return respostas[x.pid]; })) { clearInterval(relogio); fase = 'fechando'; depois(revela, 250); }
  }
  function revela() {
    if (fase !== 'pergunta' && fase !== 'fechando') return;
    fase = 'resposta'; clearInterval(relogio);
    var c = atual.pais, max = cfg.secs * 1000, rapido = null;
    var res = lista().map(function (p) {
      var x = respostas[p.pid], ok = !!x && x.choice === atual.certa;
      var pts = ok ? PONTOS + Math.round(RAPIDEZ * (1 - x.ms / max)) : 0;
      p.antes = p.score; p.score += pts;
      var linha = { pid: p.pid, correct: ok, pts: pts, score: p.score, ms: x ? x.ms : null };
      if (ok && (!rapido || x.ms < rapido.ms)) rapido = linha;
      return linha;
    });
    if (rapido) rapido.first = true;
    res.sort(function (x, y) { return y.pts - x.pts; });
    envia('reveal', { correct: atual.certa, results: res });
    $('pergunta').className = 'faixa-creme fita';
    $('pergunta').textContent = rapido ? jogadores[rapido.pid].name + ' acertou primeiro: ' + segundos(rapido.ms) : 'Ninguém acertou desta vez';
    if (!atual.img || atual.forma) $('figura').innerHTML = '<div class="selo"><img src="/assets/flags/' + c.codigo + '.png" alt=""></div>';
    titulo('certa', cfg.mode === 'ContinentePorPais' ? c.continente : c.nome, 0.86);
    $('quem').className = res.length > 6 ? 'muitos' : '';
    $('quem').innerHTML = res.map(function (r) {
      var p = jogadores[r.pid];
      return '<span class="ficha ' + (r.first ? 'ok primeiro' : r.correct ? 'ok' : 'nao') + '">' + (r.first ? fig('raio') : '') + ficha(p, r.pts ? ' <b>+' + r.pts + '</b>' : '') + '</span>';
    }).join('');
    if (cfg.mode === 'ContinentePorPais') para('voz'); else fala('nomes_paises', c.nome);
    depois(placar, REVELA_MS);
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
    $('placar-rodape').textContent = 'Rodada ' + rodada + ' de ' + perguntas.length;
    tema('petroleo'); mostra('t-placar'); titulo('placar-titulo', 'Corrida das bandeiras', 0.8); corrida(l);
    depois(proxima, PLACAR_MS);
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
    $('fim').className = ''; $('denovo').focus();
  }

  // ───────── sabotagem ─────────
  function sabotagem() {
    fase = 'sabotagem'; jogadas = {};
    envia('sabotage-open', { players: presentes().map(resumo) });
    $('rodada').textContent = 'Antes da rodada ' + rodada; $('respostas').textContent = '';
    tema('tinta');
    $('pergunta').className = 'faixa-creme fita';
    $('pergunta').textContent = 'No celular: quem vocês vão atrapalhar?';
    $('figura').className = ''; $('figura').innerHTML = A.fig('capeta'); $('quem').innerHTML = ''; $('quem').className = '';
    mostra('t-jogo'); titulo('certa', 'Sabotagem!'); som('sfx/defeat', 0.45);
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
  window.DG_TV = { matrizQR: matrizQR };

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
  pintaSala();
  $('comecar').onclick = function () { if (fase === 'sala') comeca(); };
  $('denovo').onclick = function () { if (fase === 'podio') comeca(); };
  $('outro').onclick = function () { if (fase === 'podio') voltaSala(); };
  document.addEventListener('keydown', liberaSom, true);
  document.addEventListener('click', liberaSom, true);
  if (ctx) {
    ctx.onstatechange = function () {
      if (ctx.state === 'running' && $('som').className.indexOf('some') !== 0) { avisaSom(false); som('sfx/coin', 0.6); }
    };
    setTimeout(function () { if (ctx.state !== 'running') avisaSom(true); }, 1000); // descobre já na sala se o som está barrado
    ['sfx/coin', 'sfx/streak', 'sfx/victory', 'sfx/whoosh'].forEach(function (n) { baixa('effects/' + n + '.mp3'); });
    // saiu do navegador da TV: a Web Audio não para sozinha
    document.addEventListener('visibilitychange', function () { if (document.hidden) { para('voz'); para('efeito'); } });
  } else som('ui/tap', 0.01);
  conecta();
})();
