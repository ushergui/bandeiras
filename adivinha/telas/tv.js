/* TV do Adivinha Aí!. Mostra o que o servidor manda; nunca recebe resposta antes da hora.
   ES5 puro: é uma LG antiga. */
(function () {
  'use strict';
  var ADV = window.ADV, A = window.DG_ARTE, FIG = window.ADV_FIG;
  var esc = ADV.esc, nome = ADV.nome, guarda = ADV.guarda;

  function $(id) { return document.getElementById(id); }
  function vira(id, sim) { var e = $(id), c = e.className.replace(/ ?adv-some/g, ''); e.className = sim ? c : c + ' adv-some'; }
  function visivel(id) { return $(id).className.indexOf('adv-some') < 0; }
  var feito = {};
  function poe(id, html) { if (feito[id] === html) return false; feito[id] = html; $(id).innerHTML = html; return true; }
  function cara(j, classe) { return '<i class="adv-cara ' + (classe || '') + '">' + ADV.bicho(j) + '</i>'; }
  function figura(html) { return '<i class="adv-fig">' + html + '</i>'; }

  var v = null, chegou = 0, sala = null, ligacao = null, tabuleiro = window.ADV_TAB($('adv-mapa'));

  // ───────── som ─────────
  // A LG só aguenta um <audio> por vez: tudo toca pela Web Audio e o <audio> é reserva.
  var AC = window.AudioContext || window.webkitAudioContext, ctx = null, sons = {}, tocando = {}, pedidoSom = {}, tag = null;
  try { ctx = AC ? new AC() : null; } catch (e) {}
  function barrado() { return !!ctx && !!ctx.state && ctx.state !== 'running'; }
  function baixa(src, pronto) {
    var s = sons[src], x;
    if (s && s.buf) { if (pronto) pronto(s.buf); return; }
    if (s) { if (pronto) s.fila.push(pronto); return; }
    s = sons[src] = { buf: null, fila: pronto ? [pronto] : [] };
    function falhou() { delete sons[src]; }
    x = new XMLHttpRequest();
    x.open('GET', '/assets/audio/' + src); x.responseType = 'arraybuffer';
    x.onerror = falhou;
    x.onload = function () {
      if (x.status !== 200 || !ctx) { falhou(); return; }
      ctx.decodeAudioData(x.response, function (buf) { s.buf = buf; s.fila.forEach(function (f) { f(buf); }); s.fila = []; }, falhou);
    };
    x.send();
  }
  function cala(canal) {
    pedidoSom[canal] = (pedidoSom[canal] || 0) + 1;
    if (canal === 'voz' && tag) tag.pause();
    if (tocando[canal]) { try { tocando[canal].stop(); } catch (e) {} tocando[canal] = null; }
  }
  function toca(canal, src, vol, acabou) {
    var meu, quando = Date.now();
    cala(canal);
    if (!ctx) { tocaTag(canal, src, vol); return; }
    meu = pedidoSom[canal];
    baixa(src, function (buf) {
      var n, g;
      if (meu !== pedidoSom[canal] || Date.now() - quando > 3000 || !ctx || barrado()) return;
      n = ctx.createBufferSource(); g = ctx.createGain();
      n.buffer = buf; g.gain.value = canal === 'efeito' && tocando.voz ? vol * 0.35 : vol; n.connect(g); g.connect(ctx.destination);
      tocando[canal] = n; n.start(0);
      n.onended = function () { if (tocando[canal] === n) tocando[canal] = null; if (acabou && meu === pedidoSom[canal]) acabou(); };
    });
  }
  function tocaTag(canal, src, vol) {
    try {
      if (!tag) tag = new window.Audio();
      if (canal !== 'voz' && tag.src && !tag.paused && !tag.ended) return;
      tag.src = '/assets/audio/' + src; tag.volume = Math.min(1, vol);
      var p = tag.play();
      if (p && p.then) p.then(function () { vira('adv-som', false); }, function (e) { if (e && e.name === 'NotAllowedError') vira('adv-som', true); });
    } catch (e) {}
  }
  function som(n, vol) { toca('efeito', 'effects/' + n + '.mp3', vol || 0.6); }
  // a voz nunca passa por cima de quem está lendo ou palpitando
  var MUDAS = { leitura: 1, contagem: 1, tolerancia: 1, ficha: 1, ficha_tolerancia: 1, julgar: 1 };
  function narra(n, acabou) { if (v && !MUDAS[v.fase]) toca('voz', 'adivinha/' + n + '.mp3', 1, acabou); }
  function toque() { var n = ctx.createBufferSource(); n.buffer = ctx.createBuffer(1, 1, 22050); n.connect(ctx.destination); n.start(0); }
  // sem ctx.state, o jeito de saber se o som anda é ver o relógio dele andar (como em js/tv.js)
  function confereRelogio(vez) {
    var antes = ctx.currentTime;
    try { toque(); } catch (e) {}
    setTimeout(function () {
      if (!ctx || ctx.currentTime !== antes) return;
      if (vez < 5) confereRelogio(vez + 1); else ctx = null; // parado há uns 8 s: usa o tocador comum
    }, 1500);
  }
  function liberaSom() {
    if (!visivel('adv-som')) return;
    if (!ctx) { som('sfx/coin'); vira('adv-som', false); return; }
    try { if (ctx.resume) ctx.resume(); toque(); } catch (e) {}
    setTimeout(function () {
      if (ctx && barrado()) ctx = null;
      vira('adv-som', false); som('sfx/coin');
    }, 800);
  }

  // ───────── QR (versão 3, correção L, até 53 letras; o mesmo de js/tv.js) ─────────
  function matrizQR(texto) {
    var N = 29, DADOS = 55, EC = 15, i, j, bits = [];
    if (texto.length > 53) return null;
    function poeBits(val, n) { for (var b = n - 1; b >= 0; b--) bits.push((val >> b) & 1); }
    poeBits(4, 4); poeBits(texto.length, 8);
    for (i = 0; i < texto.length; i++) poeBits(texto.charCodeAt(i), 8);
    poeBits(0, Math.min(4, DADOS * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (i = 0; bits.length < DADOS * 8; i++) poeBits(i % 2 ? 17 : 236, 8);
    var cw = [];
    for (i = 0; i < DADOS; i++) cw.push(parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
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
    var fmt = '111011111000100';
    for (i = 0; i < 15; i++) {
      var bv = +fmt.charAt(i);
      if (i < 6) m[8][i] = bv; else if (i === 6) m[8][7] = bv; else if (i === 7) m[8][8] = bv; else if (i === 8) m[7][8] = bv; else m[14 - i][8] = bv;
      if (i < 7) m[N - 1 - i][8] = bv; else m[8][N - 15 + i] = bv;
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
    var m = matrizQR(texto), cv, g, z = 8;
    $('adv-qr').innerHTML = '';
    if (!m) return;
    cv = document.createElement('canvas'); g = cv.getContext('2d');
    cv.width = cv.height = m.length * z; g.fillStyle = '#0f1b2d';
    m.forEach(function (l, i) { l.forEach(function (p, j) { if (p) g.fillRect(j * z, i * z, z, z); }); });
    $('adv-qr').appendChild(cv);
  }

  // ───────── ligação ─────────
  function abreSala() {
    var salva = null;
    try { salva = JSON.parse(guarda.le('adv_tv')); } catch (e) {}
    if (salva && salva.codigo && salva.segredo) liga(salva);
    else criaSala(salva && salva.familia);
  }
  function criaSala(familia) {
    ADV.posta('sala', { familia: familia || undefined }, function (status, r) {
      if (!r.codigo) {
        $('adv-abrindo-msg').textContent = r.erro === 'indisponivel' ? 'O jogo ainda não está disponível.' : 'Sem resposta do jogo. Tentando de novo…';
        setTimeout(function () { criaSala(familia); }, 4000);
        return;
      }
      guarda.poe('adv_tv', JSON.stringify(r));
      liga(r);
    });
  }
  function liga(s) {
    sala = s; v = null; feito = {}; tabuleiro.limpa();
    var url = location.protocol + '//' + location.host + '/adivinha';
    $('adv-endereco').textContent = location.host + '/adivinha';
    $('adv-codigo').innerHTML = A.letras(s.codigo, 'petroleo', true);
    desenhaQR(url + '?s=' + s.codigo);
    if (ligacao) ligacao.para();
    ligacao = ADV.liga({
      codigo: s.codigo, segredo: s.segredo,
      estado: recebe,
      ligado: function (ok) { vira('adv-rede', !ok); },
      perdida: function () { guarda.poe('adv_tv', JSON.stringify({ familia: s.familia })); criaSala(s.familia); },
      trocada: function () { aviso('A sala foi aberta em outra tela', 'Aperte OK para usar esta.'); $('adv-pausa').onclick = function () { $('adv-pausa').onclick = null; liga(s); }; }
    });
  }
  function pede(tipo) { if (v) ADV.posta('acao', { codigo: sala.codigo, segredo: sala.segredo, tipo: tipo, fase: v.faseId, id: ADV.pedido() }); }

  // ───────── telas ─────────
  var TELAS = ['adv-abrindo', 'adv-sala', 'adv-explica', 'adv-carta', 'adv-tabuleiro', 'adv-podio'], atual = 'adv-abrindo';
  function mostraTela(id) {
    if (atual === id) return false;
    atual = id;
    TELAS.forEach(function (t) { vira(t, t === id); });
    return true;
  }
  function qualTela() {
    var f = v.fase;
    if (f === 'sala') return 'adv-sala';
    if (f === 'podio') return 'adv-podio';
    if (!v.carta) return 'adv-explica';
    if (f === 'revelada' || f === 'fim_carta' || v.resultado || v.descartada) return 'adv-tabuleiro';
    return 'adv-carta';
  }
  function resta() { return v && v.restante != null ? Math.max(0, v.restante - (Date.now() - chegou)) : null; }

  function pintaSala() {
    var faixas = v.cfg.faixas.length === 4 ? 'todas as idades' : v.cfg.faixas.map(function (f) { return ADV.FAIXAS[f]; }).join(', ');
    var d = ADV.DURACOES[v.cfg.duracao], n = v.jogadores.length, b = $('adv-comecar');
    poe('adv-cfg', 'Partida <b>' + d[0].toLowerCase() + '</b> (' + d[1] + ') · cartas: ' + faixas);
    b.disabled = n < 2;
    if (b.textContent !== (n < 2 ? 'Esperando jogadores' : 'Começar')) b.textContent = n < 2 ? 'Esperando jogadores' : 'Começar';
    poe('adv-gente', v.jogadores.map(function (j) {
      return '<div class="adv-pessoa' + (j.conectado ? '' : ' adv-fora') + '">' + cara(j) + '<b>' + esc(j.nome) + '</b>' + (j.naoLe ? '<small>não lê</small>' : '') + '</div>';
    }).join(''));
  }

  function estado() {
    var f = v.fase, quem = esc(nome(v, v.respondendo)), vez = esc(nome(v, v.vez)), p = v.pendencia;
    if (f === 'escolha') return vez + ', escolha um número no celular';
    if (f === 'leitura') return esc(nome(v, v.leitor)) + ' vai ler o número ' + v.carta.escolhido;
    if (f === 'contagem') return 'Valendo, ' + quem + '!';
    if (f === 'tolerancia' || f === 'ficha_tolerancia') return 'Tempo!';
    if (f === 'ficha') return quem + ' usou uma ficha!';
    if (f === 'julgar') return esc(nome(v, v.leitor)) + ', acertou?';
    if (f === 'confirmando') return 'Conferindo…';
    if (f === 'alvo' && p) return esc(nome(v, p.quem)) + ' está escolhendo alguém';
    if (f === 'dado' && p) return esc(nome(v, p.quem)) + ' vai rolar o dado';
    return '&nbsp;';
  }
  function itemHtml(a) {
    return a.tipo === 'dica' ? '<b>' + a.n + '</b> ' + esc(a.texto) : '<b>' + a.n + '</b> <em>Evento: ' + ADV.evento(v, a.evento).curto + '</em>';
  }
  function pintaCarta() {
    var c = v.carta, abertos = {}, i, html = '', ult, resto, l;
    poe('adv-tipo', '<b>' + esc(c.tipo) + '</b><small>' + ADV.FAIXAS[c.faixa] + '</small>');
    var lj = ADV.acha(v, v.leitor), vj = ADV.acha(v, v.vez);
    poe('adv-leitor', v.desempate ? '<b>Carta final!</b><small>' + v.desempate.empatados.map(function (id) { return esc(nome(v, id)); }).join(' · ') + '</small>' : '');
    poe('adv-leitor', (v.desempate ? '<b class="adv-final-t">Carta final!</b> ' : '') + (lj ? cara(lj) + '<span><small>quem lê</small><b>' + esc(lj.nome) + '</b></span>' : ''));
    poe('adv-vez', vj ? '<span><small>vez de</small><b>' + esc(vj.nome) + '</b></span>' + cara(vj) : '');
    c.abertas.forEach(function (a) { abertos[a.n] = a.tipo; });
    for (i = 1; i <= c.total; i++) html += '<span class="adv-num' + (abertos[i] ? ' adv-usado adv-' + abertos[i] : '') + (i === c.escolhido ? ' adv-escolhido' : '') + '">' + i + '</span>';
    poe('adv-numeros', html);
    poe('adv-estado', estado());
    poe('adv-valendo', c.vale ? 'Acertando agora: <b>+' + c.vale + '</b>' : '');
    ult = c.abertas[c.abertas.length - 1];
    poe('adv-nova', ult ? '<p>' + itemHtml(ult) + '</p>' : '<p class="adv-vazio">Nenhuma dica ainda</p>');
    // os eventos já aparecem em roxo nos números: a lista fica só com as dicas, em letra maior
    resto = c.abertas.slice(0, -1).reverse().filter(function (a) { return a.tipo === 'dica'; });
    if (poe('adv-lista', resto.map(function (a) { return '<li>' + itemHtml(a) + '</li>'; }).join(''))) {
      // diminui a letra até todas caberem
      l = $('adv-lista'); l.style.fontSize = '';
      for (i = 0; i < 10 && l.scrollHeight > l.clientHeight + 1; i++) l.style.fontSize = (1.1 - (i + 1) * 0.05) + 'rem';
    }
    pintaFaixa();
  }

  // faixa fina com a posição de todos, lado a lado para ninguém cobrir ninguém
  var daFaixa = {};
  function pintaFaixa() {
    var caixa = $('adv-faixa-gente'), W = caixa.clientWidth, tam, livre = 0, vivos = {}, id, lista, k;
    if (!W || !v.tabuleiro) return;
    tam = W * 0.036;
    lista = v.jogadores.slice().sort(function (a, b) { return a.pos - b.pos; });
    var xs = lista.map(function (j) { return Math.min(1, j.pos / v.tabuleiro.fim) * (W - tam); });
    lista.forEach(function (j, i) { xs[i] = Math.max(xs[i], livre); livre = xs[i] + tam; });
    // o que passou da ponta volta, empurrando os de trás
    var teto = W - tam;
    for (k = lista.length - 1; k >= 0; k--) { xs[k] = Math.min(xs[k], teto); teto = xs[k] - tam; }
    lista.forEach(function (j, i) {
      var e = daFaixa[j.id];
      if (!e) { e = daFaixa[j.id] = document.createElement('i'); e.innerHTML = ADV.bicho(j); caixa.appendChild(e); }
      e.className = 'adv-mini' + (j.id === v.vez ? ' adv-davez' : '');
      e.style.width = tam + 'px';
      e.style.webkitTransform = e.style.transform = 'translate3d(' + Math.round(xs[i]) + 'px,0,0)';
      vivos[j.id] = 1;
    });
    for (id in daFaixa) if (!vivos[id]) { caixa.removeChild(daFaixa[id]); delete daFaixa[id]; }
    poe('adv-faixa-fim', 'fim ' + v.tabuleiro.fim);
  }

  // ───────── tabuleiro e animações em fila ─────────
  var fila = [], ocupada = false, onde = {}, vezFila = 0, espera = null, aVirar = {};
  // as casas que ainda esperam a vez de virar continuam escondidas
  function mapa() {
    var t = v.tabuleiro, casas = {}, k;
    for (k in t.casas) if (!aVirar[k]) casas[k] = t.casas[k];
    return { fim: t.fim, saidas: t.saidas, casas: casas };
  }
  function posicoes() { var o = {}; v.jogadores.forEach(function (j) { o[j.id] = j.pos; }); return o; }
  function zera() {
    vezFila++; fila = []; ocupada = false; clearTimeout(espera); tabuleiro.para();
    cartoes = []; clearTimeout(mostrando); mostrando = null; aVirar = {};
    vira('adv-resposta', false); vira('adv-flash', false);
  }
  function enfileira(t) { fila.push(t); anda(); }
  function anda() {
    var t, meu = vezFila;
    if (ocupada) return;
    t = fila.shift();
    if (!t) { onde = posicoes(); if (atual === 'adv-tabuleiro') { aVirar = {}; tabuleiro.arruma(v.jogadores, onde); tabuleiro.revela(v.tabuleiro.casas); pintaRanking(); } return; }
    ocupada = true;
    t(function () { if (meu !== vezFila) return; ocupada = false; anda(); });
  }
  function flash(html, classe) {
    $('adv-flash').className = classe + ' bloco-creme';
    $('adv-flash').innerHTML = html;
  }
  // dentro da fila do tabuleiro: mostra, espera e libera o próximo passo
  function destaque(html, classe, dura, pronto) {
    flash(html, classe);
    espera = setTimeout(function () { vira('adv-flash', false); pronto(); }, dura);
  }
  // na tela da carta, um cartão de cada vez: nenhum apaga o outro
  var cartoes = [], mostrando = null;
  function cartao(html, classe, dura) { cartoes.push([html, classe, dura]); proximoCartao(); }
  function proximoCartao() {
    var c;
    if (mostrando || !cartoes.length) return;
    c = cartoes.shift();
    flash(c[0], c[1]);
    mostrando = setTimeout(function () { mostrando = null; vira('adv-flash', false); proximoCartao(); }, c[2]);
  }
  function cartaoHtml(fig, titulo, quem, texto) {
    return figura(fig) + '<b>' + titulo + '</b><span>' + quem + '</span><p>' + texto + '</p>';
  }

  var VERBO = { trocar: 'troca de lugar com', voltar: 'manda voltar', carona: 'leva de carona', presente: 'dá um presente a', ima: 'puxa' };
  function trataAvisos(avisos) {
    avisos.forEach(function (a) {
      var t, s;
      if (a.tipo === 'evento') {
        t = ADV.evento(v, a.evento);
        cartao(cartaoHtml(FIG.evento(a.evento), t.nome, esc(nome(v, a.quem)), t.efeito), 'adv-evento adv-ev-' + a.evento, 2000);
        som('sfx/whoosh'); narra('ev_' + a.evento);
      } else if (a.tipo === 'surpresa') {
        s = ADV.surpresa(v, a.surpresa);
        enfileira(function (pronto) {
          var o = {};
          o[a.casa] = a.surpresa; delete aVirar[a.casa];
          tabuleiro.revela(o);
          som('sfx/reveal_rare'); narra('surpresa');
          destaque(cartaoHtml(FIG.surpresa(a.surpresa), s.nome, esc(nome(v, a.quem)), s.efeito), 'adv-surpresa', 2100, pronto);
        });
      } else if (a.tipo === 'anda') {
        enfileira(function (pronto) {
          if (atual !== 'adv-tabuleiro') { pronto(); return; }
          tabuleiro.anda(a.passos, a.causa, onde, v.jogadores, function () {}, function () { som('sfx/coin', 0.4); pronto(); });
        });
      } else if (a.tipo === 'alvo' && VERBO[a.acao]) {
        avisoRapido(esc(nome(v, a.quem)) + ' ' + VERBO[a.acao] + ' <b>' + esc(nome(v, a.alvo)) + '</b>' + (a.sorteado ? ' (sorteado)' : ''));
      } else if (a.tipo === 'dado') avisoRapido(esc(nome(v, a.quem)) + ' tirou <b>' + a.valor + '</b> no dado');
      else if (a.tipo === 'protegido') avisoRapido('O passaporte protegeu <b>' + esc(nome(v, a.quem)) + '</b>!');
      else if (a.tipo === 'ficha') { avisoRapido('<b>' + esc(nome(v, a.quem)) + '</b> usou uma ficha!'); som('sfx/streak'); }
      else if (a.tipo === 'nada') avisoRapido(a.motivo === 'troca_mesma_casa' ? 'Todos na mesma casa: nada muda.' : a.motivo === 'ima_sem_alvo' ? 'O ímã não achou ninguém.' : a.motivo === 'sem_dica' ? 'Nenhuma dica na mesa: a vez passa sem palpite.' : 'Não há túnel à frente.');
      else if (a.tipo === 'alarme') alarme();
    });
  }
  // recado curto que entra na fila do tabuleiro, ou aparece na hora na carta
  function avisoRapido(html) {
    if (v && qualTela() === 'adv-tabuleiro') enfileira(function (pronto) { destaque('<p>' + html + '</p>', 'adv-recado', 1400, pronto); });
    else cartao('<p>' + html + '</p>', 'adv-recado', 1800);
  }

  function pintaRanking() {
    var lista = v.jogadores.slice().sort(function (a, b) { return b.pos - a.pos; });
    poe('adv-ranking', lista.map(function (j) {
      return '<div>' + cara(j) + '<span><b>' + esc(j.nome) + '</b><small>' + (j.espera ? 'entra na próxima' : j.pos >= v.tabuleiro.fim ? 'na chegada' : 'casa ' + j.pos) + (j.protegido ? ' · protegido' : '') + (j.fichas ? ' <i class="adv-ficha">?</i>' + (j.fichas > 1 ? '<i class="adv-ficha">?</i>' : '') : '') + '</small></span></div>';
    }).join(''));
  }
  function placa() {
    var r = v.resultado, p = v.pendencia, linha;
    if (v.descartada) return '<b class="adv-era">Carta descartada</b><span>Quem lia saiu. A resposta fica em segredo.</span>';
    if (p) return '<b class="adv-era">' + esc(nome(v, p.quem)) + (p.tipo === 'dado' ? ' rola o dado' : ' escolhe alguém') + '</b><span>no celular</span>';
    if (!r) return '';
    linha = r.acertou ? esc(nome(v, r.acertou)) + (r.pontos ? ' +' + r.pontos : ' acertou!') : 'Ninguém acertou';
    if (r.pontosLeitor) linha += ' · ' + esc(nome(v, r.leitor)) + ' (leu) +' + r.pontosLeitor;
    return '<b class="adv-era">' + esc(v.resposta) + '</b><span>' + linha + '</span>';
  }

  function revelaResposta() {
    var r = v.resultado, meu = vezFila;
    enfileira(function (pronto) {
      $('adv-resposta').innerHTML = '<div class="bloco-creme"><p>A resposta era</p><h2>' + esc(v.resposta) + '</h2><h3>' +
        (r.acertou ? esc(nome(v, r.acertou)) + ' acertou!' : 'Ninguém acertou') + '</h3></div>';
      vira('adv-resposta', true);
      som(r.acertou ? 'sfx/correct' : 'sfx/wrong'); narra(r.acertou ? 'acertou' : 'ninguem');
      espera = setTimeout(function () { if (meu === vezFila) { vira('adv-resposta', false); pronto(); } }, 3000);
    });
  }

  function alarme() {
    var i;
    if (!ctx || barrado()) { som('sfx/wrong', 0.8); return; }
    for (i = 0; i < 3; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.22;
      o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.14);
    }
  }

  function aviso(titulo, texto) { $('adv-pausa').innerHTML = '<div class="bloco-creme"><h2>' + titulo + '</h2><p>' + texto + '</p></div>'; vira('adv-pausa', true); }
  var PAUSAS = {
    sozinho: ['Jogo em pausa', 'Precisa de pelo menos duas pessoas ligadas.'],
    leitor: ['Quem lê caiu', 'Se não voltar, a carta é descartada.'],
    volta: ['Voltando…', 'Esperando todo mundo religar.'],
    empatados: ['Carta final em espera', 'Os empatados precisam voltar.']
  };

  function podio() {
    var venc = v.vencedores.map(function (id) { return ADV.acha(v, id); }).filter(Boolean);
    var i, confete = '', cores = ['#f4523b', '#ffb52e', '#74cdf0', '#ff8fb1', '#fff8e7', '#1f9d63'];
    poe('adv-vencedor', '<h1>' + A.letras(venc.length > 1 ? 'Empate!' : 'Venceu!', 'petroleo') + '</h1><div class="adv-campeoes">' + venc.map(function (j) { return '<div>' + cara(j) + '<b>' + esc(j.nome) + '</b></div>'; }).join('') + '</div>');
    poe('adv-final', v.jogadores.slice().sort(function (a, b) { return b.pos - a.pos; }).map(function (j) { return '<div>' + cara(j) + '<b>' + esc(j.nome) + '</b><small>casa ' + j.pos + '</small></div>'; }).join(''));
    for (i = 0; i < 40; i++) confete += '<i style="left:' + (i * 2.5) + '%;background:' + cores[i % 6] + ';-webkit-animation-delay:' + (i % 7) * 0.35 + 's;animation-delay:' + (i % 7) * 0.35 + 's"></i>';
    poe('adv-confete', confete);
  }

  function recebe(novo, avisos) {
    var antes = v, novaFase, id, entrou;
    v = novo; chegou = Date.now();
    novaFase = !antes || antes.faseId !== v.faseId;
    if (MUDAS[v.fase]) cala('voz');
    if (v.fase !== 'pausada') vira('adv-pausa', false);
    else aviso(PAUSAS[v.pausa][0], PAUSAS[v.pausa][1]);
    id = v.fase === 'pausada' && antes ? atual : qualTela();
    // outra carta, outra partida ou tela recém-aberta: nada de animar o que já passou
    if (!antes || antes.cartas !== v.cartas || v.fase === 'sala' || v.fase === 'podio') { zera(); onde = posicoes(); }
    if (antes && !v.resultado && !v.descartada && antes.resultado) zera();
    if (v.fase === 'sala' || id === 'adv-explica') tabuleiro.limpa(); // outra partida, outro mapa
    if (antes) avisos.forEach(function (a) { if (a.tipo === 'surpresa') aVirar[a.casa] = 1; });
    entrou = mostraTela(id);
    if (id === 'adv-sala') pintaSala();
    if (id === 'adv-podio') { podio(); if (entrou) { som('sfx/victory', 0.8); setTimeout(function () { narra('fim'); }, 900); } }
    if (id === 'adv-explica' && entrou) narra('comeco', function () { narra('regras'); });
    if (id === 'adv-carta' && v.carta) {
      pintaCarta();
      if (antes && antes.cartas !== v.cartas) { narra(v.desempate ? 'desempate' : 'carta'); som('sfx/shuffle'); }
    }
    if (id === 'adv-tabuleiro') {
      poe('adv-placa', placa());
      cabeEra();
      if (entrou) {
        // as posições de antes dos pontos, para os bichinhos saírem de onde estavam
        if (antes) {
          avisos.forEach(function (a) { if (a.tipo === 'anda') a.passos.forEach(function (p) { if (onde[p.id] === p.ate) onde[p.id] = p.de; }); });
        }
        tabuleiro.monta(mapa());
        tabuleiro.arruma(v.jogadores, onde);
        pintaRanking();
        if (antes && novaFase && v.fase === 'revelada' && v.resultado) revelaResposta();
      } else tabuleiro.monta(mapa());
    }
    if (antes) trataAvisos(avisos);
    if (!ocupada && !fila.length) { onde = posicoes(); if (id === 'adv-tabuleiro') { tabuleiro.arruma(v.jogadores, onde); pintaRanking(); } }
    tique();
  }
  // resposta e pontos numa linha só: diminui a letra até caber
  function cabeEra() {
    [].forEach.call($('adv-placa').children, function (e) {
      var i, t;
      e.style.fontSize = '';
      t = parseFloat(window.getComputedStyle(e).fontSize);
      for (i = 0; i < 12 && e.scrollWidth > e.clientWidth + 1; i++) { t *= 0.92; e.style.fontSize = t + 'px'; }
    });
  }

  var ultimoTique = -1;
  function tique() {
    var r, s, t = $('adv-tempo'), f;
    if (!v || atual !== 'adv-carta') return;
    f = v.fase; r = resta();
    if (r == null || f === 'pausada') { t.className = ''; t.textContent = ''; return; }
    s = Math.ceil(r / 1000);
    t.className = f === 'contagem' || f === 'ficha' ? (s <= 3 ? 'adv-grande adv-fim-t' : 'adv-grande') : f === 'tolerancia' || f === 'ficha_tolerancia' ? 'adv-grande adv-fim-t' : '';
    t.textContent = f === 'tolerancia' || f === 'ficha_tolerancia' ? '0' : f === 'leitura' ? '' : s;
    if ((f === 'contagem' || f === 'ficha') && s <= 4 && s > 0 && s !== ultimoTique) { ultimoTique = s; toca('tique', 'effects/sfx/tique.mp3', 0.6); }
    if (f !== 'contagem' && f !== 'ficha') ultimoTique = -1;
  }
  setInterval(tique, 100);

  // ───────── início ─────────
  [].forEach.call(document.querySelectorAll('[data-adv-letras]'), function (e) { e.innerHTML = A.letras(e.getAttribute('data-adv-letras'), 'petroleo'); });
  $('adv-regras').innerHTML = ADV.REGRAS.map(function (t, i) { return '<li class="faixa-creme"><b>' + (i + 1) + '</b> ' + t + '</li>'; }).join('');
  if (!window.EventSource) { $('adv-abrindo-msg').textContent = 'O navegador desta TV é antigo demais para o jogo.'; return; }
  $('adv-comecar').onclick = function () { pede('comecar'); };
  $('adv-denovo').onclick = function () { pede('sala_de_novo'); };
  document.addEventListener('keydown', liberaSom, true);
  document.addEventListener('click', liberaSom, true);
  window.addEventListener('resize', function () { if (v && atual === 'adv-tabuleiro') { tabuleiro.monta(mapa()); tabuleiro.arruma(v.jogadores, onde); } if (v && atual === 'adv-carta') { feito['adv-lista'] = null; pintaCarta(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cala('voz'); cala('efeito'); } });
  if (ctx) {
    setTimeout(function () { if (barrado()) vira('adv-som', true); else if (ctx && !ctx.state) confereRelogio(1); }, 1000);
    ['sfx/coin', 'sfx/whoosh', 'sfx/victory', 'sfx/tique', 'sfx/correct', 'sfx/wrong'].forEach(function (n) { baixa('effects/' + n + '.mp3'); });
  }
  abreSala();
})();
