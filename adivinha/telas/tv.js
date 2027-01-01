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
  // os sons do jogo vêm pelo nome; o áudio de uma carta vem pelo endereço que o servidor manda
  function secreto(src) { return src.charAt(0) === '/'; }
  function endereco(src) { return secreto(src) ? src : '/assets/audio/' + src; }
  function baixa(src, pronto) {
    var s = sons[src], x;
    // o áudio de carta não fica guardado depois de usado
    if (s && s.buf) { if (secreto(src) && pronto) delete sons[src]; if (pronto) pronto(s.buf); return; }
    if (s) { if (pronto) s.fila.push(pronto); return; }
    s = sons[src] = { buf: null, fila: pronto ? [pronto] : [] };
    function falhou() { delete sons[src]; }
    x = new XMLHttpRequest();
    x.open('GET', endereco(src)); x.responseType = 'arraybuffer';
    x.onerror = falhou;
    x.onload = function () {
      if (x.status !== 200 || !ctx) { falhou(); return; }
      ctx.decodeAudioData(x.response, function (buf) {
        s.buf = buf;
        if (secreto(src) && s.fila.length) delete sons[src];
        s.fila.forEach(function (f) { f(buf); }); s.fila = [];
      }, falhou);
    };
    x.send();
  }
  function cala(canal) {
    pedidoSom[canal] = (pedidoSom[canal] || 0) + 1;
    if (canal === 'voz' && tag) { tag.onended = null; tag.pause(); }
    if (tocando[canal]) { try { tocando[canal].stop(); } catch (e) {} tocando[canal] = null; }
  }
  function toca(canal, src, vol, acabou) {
    var meu, quando = Date.now();
    cala(canal);
    if (!ctx) { tocaTag(canal, src, vol, acabou); return; }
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
  function tocaTag(canal, src, vol, acabou) {
    try {
      if (!tag) tag = new window.Audio();
      if (canal !== 'voz' && tag.src && !tag.paused && !tag.ended) return;
      tag.onended = acabou || null;
      tag.src = endereco(src); tag.volume = Math.min(1, vol);
      var p = tag.play();
      if (p && p.then) p.then(function () { vira('adv-som', false); }, function (e) { if (e && e.name === 'NotAllowedError') vira('adv-som', true); });
    } catch (e) {}
  }
  function som(n, vol) { toca('efeito', 'effects/' + n + '.mp3', vol || 0.6); }
  function narra(n, acabou) { toca('voz', 'adivinha/' + n + '.mp3', 1, acabou); }
  // ───────── a narradora ─────────
  var lendoVoz = false, somVisto = false, somDito = null;
  function somOk() { return somVisto && !visivel('adv-som'); }
  // o servidor só espera a leitura se souber que o som desta TV funciona
  function avisaSom() {
    var ok = somOk();
    if (!v || !sala || !somVisto || ok === somDito) return;
    somDito = ok;
    ADV.posta('acao', { codigo: sala.codigo, segredo: sala.segredo, tipo: 'som', ligado: ok }, function (status) { if (status !== 200) somDito = null; });
  }
  setInterval(avisaSom, 700);
  function narradora() { return v.temVoz && v.tvSom && v.cfg.narradora !== false && somOk(); }
  function falando() { return !!tocando.voz || !!(tag && !ctx && !tag.paused && !tag.ended); }
  // "Dica número X", meio segundo e a dica; antes, se for o caso, o aviso da última tentativa
  function falaChance() { return v.acertaram.length > 1 ? 'chance-mais' : 'chance-uma'; }
  function leDica(url) {
    var c = v.carta, numero = 'adivinha/fixas/dica-' + (c.k >= c.total ? 'ultima' : c.k) + '.mp3';
    function dica() { toca('voz', url, 1); }
    function anuncia() { toca('voz', numero, 1, function () { daqui(500, dica); }); }
    lendoVoz = true;
    if (ctx) baixa(url);
    if (c.ultima) narra(falaChance(), anuncia); else anuncia();
  }
  // a resposta espera a fala que estiver no ar
  function leResposta(url) {
    var meu = vezFila, vez = 0;
    (function tenta() {
      if (meu !== vezFila) return;
      if (falando() && ++vez < 20) { setTimeout(tenta, 200); return; }
      toca('voz', url, 1);
    })();
  }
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
    sala = s; v = null; feito = {}; somDito = null; tabuleiro.limpa();
    var url = location.protocol + '//' + location.host + '/adivinha';
    $('adv-endereco').textContent = location.host + '/adivinha';
    $('adv-codigo').innerHTML = A.letras(s.codigo, 'petroleo', true);
    desenhaQR(url + '?s=' + s.codigo);
    if (ligacao) ligacao.para();
    ligacao = ADV.liga({
      codigo: s.codigo, segredo: s.segredo,
      estado: recebe, emote: emote,
      ligado: function (ok) { vira('adv-rede', !ok); if (!ok) somDito = null; },
      perdida: function () { guarda.poe('adv_tv', JSON.stringify({ familia: s.familia })); criaSala(s.familia); },
      trocada: function () { aviso('A sala foi aberta em outra tela', 'Aperte OK para usar esta.'); $('adv-pausa').onclick = function () { $('adv-pausa').onclick = null; liga(s); }; }
    });
  }
  function pede(tipo) { if (v) ADV.posta('acao', { codigo: sala.codigo, segredo: sala.segredo, tipo: tipo, fase: v.faseId, id: ADV.pedido() }); }

  // reação mandada do celular: sobe pela lateral, sem tapar a dica
  function emote(quem, e) {
    var j = v && ADV.acha(v, quem), box = $('adv-emotes'), d, esq;
    if (!j || !window.DG_BICHOS.EMOTES[e] || box.children.length > 11) return;
    d = document.createElement('div');
    // na sala o QR fica à esquerda; na dica o texto vai até a borda direita
    esq = v.fase === 'dica' || (v.fase !== 'sala' && Math.random() < 0.5);
    d.className = 'adv-emote';
    d.style[esq ? 'left' : 'right'] = (0.5 + Math.random() * 4) + 'rem';
    d.innerHTML = '<span>' + window.DG_ARTE.fig('e' + e) + '</span>' + cara(j) + '<b>' + esc(j.nome.split(' ')[0]) + '</b>';
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) box.removeChild(d); }, 2800);
  }

  // ───────── telas ─────────
  var TELAS = ['adv-abrindo', 'adv-sala', 'adv-explica', 'adv-tema', 'adv-carta', 'adv-portas', 'adv-tabuleiro', 'adv-podio'], atual = 'adv-abrindo';
  var DA_FASE = { sala: 'adv-sala', podio: 'adv-podio', explica: 'adv-explica', tema: 'adv-tema', dica: 'adv-carta', portas: 'adv-portas' };
  function mostraTela(id) {
    if (atual === id) return false;
    atual = id;
    TELAS.forEach(function (t) { vira(t, t === id); });
    return true;
  }
  function qualTela() {
    if (v.fase === 'pausada') return v.resposta ? 'adv-tabuleiro' : v.carta && v.carta.k ? 'adv-carta' : 'adv-explica';
    return DA_FASE[v.fase] || 'adv-tabuleiro';
  }
  function resta() { return v && v.restante != null ? Math.max(0, v.restante - (Date.now() - chegou)) : null; }
  function transforma(e, t) { e.style.webkitTransform = e.style.transform = t; }
  // diminui a letra até o que está dentro caber
  function cabe(e, tam, min) {
    e.style.fontSize = tam + 'rem';
    while (tam > min && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) { tam -= 0.08; e.style.fontSize = tam + 'rem'; }
  }

  function pintaSala() {
    var d = ADV.DURACOES[v.cfg.duracao], n = v.jogadores.length, b = $('adv-comecar'), t = n < 2 ? 'Esperando jogadores' : 'Começar';
    poe('adv-cfg', 'Partida <b>' + d[0].toLowerCase() + '</b> (' + d[1] + ') · <b>' + ADV.IDADES[ADV.idade(v)][0].toLowerCase() + '</b>');
    b.disabled = n < 2;
    if (b.textContent !== t) b.textContent = t;
    vira('adv-narra', !!v.temVoz);
    $('adv-narra').textContent = 'Narradora: ' + (v.cfg.narradora !== false ? 'ligada' : 'desligada');
    poe('adv-gente', v.jogadores.map(function (j) {
      return '<div class="adv-pessoa' + (j.conectado ? '' : ' adv-fora') + '">' + cara(j) + '<b>' + esc(j.nome) + '</b></div>';
    }).join(''));
  }

  // ───────── roleta do tema ─────────
  var relogios = [];
  function daqui(ms, f) { relogios.push(setTimeout(f, ms)); }
  function paraTudo() { relogios.forEach(clearTimeout); relogios = []; }
  function roleta() {
    var t = v.carta.tipo, outros = (v.temas || []).filter(function (x) { return x !== t; }), i, itens = [], tiras = $('adv-tiras'), x = v.carta.especial, passa = resta() > 4500;
    if (!outros.length) outros = ['Bicho', 'Lugar', 'Comida', 'Objeto'].filter(function (y) { return y !== t; });
    for (i = 0; i < 22; i++) itens.push(outros[(i * 7 + v.cartas) % outros.length]);
    itens.push(t);
    poe('adv-tema-n', v.desempate ? '<b class="adv-final-t">Carta final!</b> ' + v.desempate.empatados.map(function (id) { return esc(nome(v, id)); }).join(' × ') : 'Carta ' + v.cartas + ': o tema é…');
    vira('adv-especial', false);
    $('adv-tema').className = 'adv-tela';
    tiras.className = '';
    tiras.innerHTML = itens.map(function (y) { return '<p>' + esc(y) + '</p>'; }).join('');
    transforma(tiras, passa ? 'translate3d(0,0,0)' : 'translate3d(0,-' + 22 * 8 + 'rem,0)');
    if (passa) {
      daqui(60, function () { tiras.className = 'adv-girando'; transforma(tiras, 'translate3d(0,-' + 22 * 8 + 'rem,0)'); });
      for (i = 0; i < 13; i++) daqui(120 + i * i * 19, function () { toca('tique', 'effects/sfx/tique.mp3', 0.4); });
      daqui(3500, function () { som('sfx/reveal_common'); });
    }
    if (x) daqui(passa ? 4300 : 0, function () {
      $('adv-especial').innerHTML = figura(FIG.especial(x)) + '<b>' + ADV.ESPECIAIS[x].nome + '</b><p>' + ADV.ESPECIAIS[x].efeito + '</p>';
      $('adv-especial').className = 'bloco-manga';
      $('adv-tema').className = 'adv-tela adv-com-esp';
      som('sfx/reveal_rare');
    });
  }

  // ───────── a dica ─────────
  var turma = {}, turmaIds = '';
  function pintaTurma() {
    var ids = v.jogadores.map(function (j) { return j.id + j.nome + j.bicho; }).join('|'), faltam = v.faltam || [], n = 0;
    if (ids !== turmaIds) {
      turmaIds = ids; turma = {};
      $('adv-turma').innerHTML = v.jogadores.map(function (j) { return '<div>' + cara(j) + '<b>' + esc(j.nome) + '</b><i class="adv-selo">' + FIG.sinal('certo', '#1d1a2b') + '</i></div>'; }).join('');
      v.jogadores.forEach(function (j, i) { turma[j.id] = $('adv-turma').children[i]; });
    }
    v.jogadores.forEach(function (j) {
      var acertou = v.acertaram.indexOf(j.id) >= 0, falta = faltam.indexOf(j.id) >= 0, fez = (v.respondeu || []).indexOf(j.id) >= 0, largou = v.desistiram.indexOf(j.id) >= 0;
      var c = acertou ? 'adv-acertou' : largou ? 'adv-largou' : fez ? 'adv-fez' : falta ? 'adv-falta' : 'adv-fora';
      if (falta) n++;
      if (turma[j.id].className !== c) { if (c === 'adv-fez' && turma[j.id].className === 'adv-falta') som('sfx/coin', 0.35); turma[j.id].className = c; }
    });
    return n;
  }
  function pintaCarta() {
    var c = v.carta, n = c.dicas.length, x = c.especial, falta = pintaTurma(), l = $('adv-lista'), p = $('adv-nova').firstChild;
    poe('adv-tipo', '<b>' + esc(c.tipo) + '</b>' + (x ? '<small>' + ADV.ESPECIAIS[x].curto + '</small>' : v.desempate ? '<small>carta final</small>' : ''));
    poe('adv-qual', c.ultima ? '<b class="adv-final-t">Última tentativa!</b>' : 'Dica <b>' + c.k + '</b> de ' + c.total);
    poe('adv-vale', v.desempate ? '' : 'Vale <b>' + c.vale + '</b>');
    poe('adv-estado', v.fase !== 'dica' ? '&nbsp;' : !falta ? 'Todo mundo respondeu!' : falta > 4 ? 'Faltam ' + falta + ' pessoas' : (falta > 1 ? 'Faltam ' : 'Falta ') + v.faltam.map(function (id) { return '<b>' + esc(nome(v, id)) + '</b>'; }).join(', '));
    if (feito.dica !== v.cartas + ':' + n) {
      feito.dica = v.cartas + ':' + n;
      p.textContent = c.dicas[n - 1] || '';
      $('adv-nova').className = 'bloco-creme';
      void $('adv-nova').offsetWidth; // a animação recomeça
      $('adv-nova').className = 'bloco-creme adv-chega';
      cabe(p, 2.7, 1.3);
      l.innerHTML = c.dicas.slice(0, -1).map(function (t, i) { return '<li><b>' + (i + 1) + '</b> ' + esc(t) + '</li>'; }).reverse().join('');
      cabe(l, 1.35, 0.9);
    }
  }

  // ───────── as portas ─────────
  // Os bichinhos andam juntos, hesitam e se dividem; só depois as portas contam quem acertou.
  var ERROS = ['adv-e-buraco', 'adv-e-torta', 'adv-e-panqueca', 'adv-e-mola'], ACERTOS = ['adv-a-festa', 'adv-a-puxa', 'adv-a-arromba', 'adv-a-coroa'];
  function porta(i) {
    $('adv-porta' + i).className = 'adv-porta' + (i ? ' adv-dir' : '');
    $('adv-porta' + i).innerHTML = '<div class="adv-vao"></div><div class="adv-folha"><span>?</span></div><i class="adv-braco">' + FIG.fig('braco') + '</i><i class="adv-mola">' + FIG.fig('mola') + '</i><div class="adv-buraco"></div>';
  }
  function chuva(quantos) {
    var i, h = '', cores = ['#f4523b', '#ffb52e', '#74cdf0', '#ff8fb1', '#fff8e7', '#1f9d63'];
    for (i = 0; i < quantos; i++) h += '<i style="left:' + (i * 97 % 100) + '%;background:' + cores[i % 6] + ';-webkit-animation-delay:' + (i % 6) * 0.12 + 's;animation-delay:' + (i % 6) * 0.12 + 's"></i>';
    return '<div class="adv-papeis">' + h + '</div>';
  }
  function pintaPortas(jaFoi) {
    var r = v.portas, lado = v.faseId % 2, certa = lado, errada = 1 - lado, atores = {}, caixa = $('adv-atores'), todos = [], n, tam;
    [0, 1].forEach(porta);
    vira('adv-fim-portas', false);
    r.certos.forEach(function (id) { todos.push([id, certa]); });
    r.errados.forEach(function (x) { todos.push([x.id, errada]); });
    // a ordem de entrada é a da sala: quem vai para que lado não se adivinha antes
    todos = todos.filter(function (t) { return ADV.acha(v, t[0]); }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    n = todos.length; tam = n < 4 ? 6.4 : n < 7 ? 5.2 : 4.2;
    caixa.innerHTML = '';
    function vai(a, x, y) { a.x = x; a.y = y; transforma(a.e, 'translate3d(' + x + 'rem,' + y + 'rem,0)'); }
    function junto(i, cx, cy, quantos, passo) { // lugar de cada um num grupo em fileiras de até quatro
      var cols = Math.min(4, quantos), lin = Math.floor(i / cols), nesta = Math.min(cols, quantos - lin * cols);
      return [cx + (i % cols - (nesta - 1) / 2) * passo - tam / 2, cy + lin * tam * 0.72 - tam];
    }
    todos.forEach(function (t, i) {
      var j = ADV.acha(v, t[0]), e = document.createElement('div'), p = junto(i, 31.2, 37, n, tam * 0.95);
      e.className = 'adv-ator'; e.style.width = tam + 'rem'; e.style.height = tam * 1.08 + 'rem';
      e.innerHTML = '<div class="adv-corpinho">' + ADV.bicho(j) + '<i class="adv-torta">' + FIG.fig('torta') + '</i><i class="adv-coroa">' + FIG.fig('coroa') + '</i></div>';
      caixa.appendChild(e);
      atores[t[0]] = { e: e, lado: t[1], i: i };
      vai(atores[t[0]], p[0], p[1]);
    });
    poe('adv-banco', r.passaram.length ? '<small>' + (r.passaram.length > 1 ? 'passaram' : 'passou') + '</small>' + r.passaram.map(function (id) { var j = ADV.acha(v, id); return j ? cara(j) : ''; }).join('') + figura(FIG.fig('pipoca')) : '');
    function cada(f) { var id; for (id in atores) f(atores[id], id); }
    function classe(c) { caixa.className = c; }
    function noLado(l) { return todos.filter(function (t) { return t[1] === l; }); }
    function chega() {
      [0, 1].forEach(function (l) {
        var g = noLado(l);
        g.forEach(function (t, i) { var p = junto(i, l ? 47 : 15.5, 24.6, g.length, tam * 0.8); vai(atores[t[0]], p[0], p[1]); });
      });
    }
    function revelaPortas() {
      var pc = $('adv-porta' + certa), pe = $('adv-porta' + errada);
      pc.querySelector('span').innerHTML = FIG.sinal('certo'); pe.querySelector('span').innerHTML = FIG.sinal('errado');
      pc.className += ' adv-certa' + (r.certos.length ? ' ' + ACERTOS[r.cena.acerto] : '');
      pe.className += ' adv-errada' + (r.errados.length ? ' ' + ERROS[r.cena.erro] : '');
      if (r.certos.length) pc.innerHTML += chuva(18);
      cada(function (a) { a.e.className = 'adv-ator ' + (a.lado === certa ? ACERTOS[r.cena.acerto] : ERROS[r.cena.erro]); });
      if (r.certos.length) som('sfx/correct', 0.8);
      if (r.errados.length) setTimeout(function () { if (v && v.fase === 'portas') som(['sfx/whoosh', 'sfx/goo', 'sfx/ice_hit', 'sfx/wrong'][r.cena.erro], 0.7); }, r.certos.length ? 500 : 0);
    }
    function conta() {
      var h = '';
      r.certos.forEach(function (id) { var j = ADV.acha(v, id); if (j) h += '<div class="adv-certo">' + cara(j) + '<span><b>' + esc(j.nome) + '</b><small>acertou!' + (v.desempate ? '' : ' +' + r.vale) + '</small></span></div>'; });
      r.errados.forEach(function (x) {
        var j = ADV.acha(v, x.id);
        if (j) h += '<div class="adv-errado">' + cara(j) + '<span><b>' + esc(j.nome) + '</b><q>' + esc(x.texto) + '</q><small>' + (j.erros ? '1 erro: no próximo, volta 1' : '2 erros: volta 1 casa') + '</small></span></div>';
      });
      $('adv-fim-portas').innerHTML = h;
      $('adv-fim-portas').className = 'adv-gente' + (n > 6 ? 'c' : n > 2 ? 'b' : 'a');
      poe('adv-portas-t', r.certos.length ? (r.chance ? (r.certos.length > 1 ? r.certos.length + ' pessoas acertaram!' : 'Uma pessoa acertou!') + ' Última tentativa para quem falta!' : r.certos.length > 1 ? 'Acertaram!' : esc(nome(v, r.certos[0])) + ' acertou!') : r.acaba ? (v.acertaram.length ? 'Não foi dessa vez…' : 'Ninguém acertou…') : 'Ninguém acertou… Vem aí a próxima dica!');
      if (r.certos.length) narra('acertou'); else if (r.acaba && !v.acertaram.length) narra('ninguem-2');
    }
    if (jaFoi) { classe('adv-parado'); chega(); revelaPortas(); conta(); return; }
    poe('adv-portas-t', 'Será?');
    classe('adv-anda');
    som('sfx/shuffle', 0.5);
    daqui(50, function () { cada(function (a) { var p = junto(a.i, 31.2, 27, n, tam * 0.9); vai(a, p[0], p[1]); }); });
    daqui(1500, function () { classe('adv-duvida'); });
    daqui(1700, function () { cada(function (a) { vai(a, a.x + (a.i % 2 ? 2 : -2), a.y); }); });
    daqui(2200, function () { cada(function (a) { vai(a, a.x + (a.i % 2 ? -4 : 4), a.y); }); });
    daqui(2800, function () { classe('adv-anda'); chega(); });
    daqui(3800, function () { classe('adv-parado'); $('adv-porta0').className += ' adv-treme'; $('adv-porta1').className += ' adv-treme'; });
    daqui(4300, revelaPortas);
    daqui(5900, conta);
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
    aVirar = {};
    vira('adv-resposta', false); vira('adv-flash', false);
    $('adv-resposta').innerHTML = ''; poe('adv-placa', ''); // a resposta da carta passada não fica guardada na página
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
  // mostra um cartão, espera e libera o próximo passo da fila
  function destaque(html, classe, dura, pronto) {
    $('adv-flash').className = classe + ' bloco-creme';
    $('adv-flash').innerHTML = html;
    espera = setTimeout(function () { vira('adv-flash', false); pronto(); }, dura);
  }

  var VERBO = { trocar: 'troca de lugar com', carona: 'leva de carona', presente: 'dá um presente a', ima: 'puxa' };
  var NADA = { troca_lider: 'Quem acertou já está na frente: ninguém troca de lugar.', ima_sem_alvo: 'O ímã não achou ninguém.', tunel_sem_saida: 'Não há túnel à frente.' };
  function recado(html) { enfileira(function (pronto) { destaque('<p>' + html + '</p>', 'adv-recado', 1400, pronto); }); }
  function trataAvisos(avisos) {
    avisos.forEach(function (a) {
      if (a.tipo === 'surpresa') {
        enfileira(function (pronto) {
          var o = {}, s = ADV.surpresa(a.surpresa);
          o[a.casa] = a.surpresa; delete aVirar[a.casa];
          tabuleiro.revela(o);
          som('sfx/reveal_rare'); narra('surpresa');
          destaque(figura(FIG.surpresa(a.surpresa)) + '<b>' + s.nome + '</b><span>' + esc(nome(v, a.quem)) + '</span><p>' + s.efeito + '</p>', 'adv-surpresa', 2100, pronto);
        });
      } else if (a.tipo === 'anda') {
        enfileira(function (pronto) {
          if (atual !== 'adv-tabuleiro') { pronto(); return; }
          if (a.causa === 'erros') {
            som('sfx/wrong', 0.4);
            poe('adv-placa', '<b class="adv-era">' + (a.passos.length > 2 ? a.passos.length + ' pessoas voltam' : a.passos.map(function (p) { return esc(nome(v, p.id)); }).join(' e ') + (a.passos.length > 1 ? ' voltam' : ' volta')) + '</b><span>a cada 2 erros, volta 1 casa</span>');
            cabeEra();
          }
          tabuleiro.anda(a.passos, a.causa, onde, v.jogadores, function () {}, function () { som('sfx/coin', 0.4); if (a.causa !== 'erros') { pronto(); return; } espera = setTimeout(function () { poe('adv-placa', placa()); cabeEra(); pronto(); }, 1500); });
        });
      } else if (a.tipo === 'alvo' && VERBO[a.acao]) recado(esc(nome(v, a.quem)) + ' ' + VERBO[a.acao] + ' <b>' + esc(nome(v, a.alvo)) + '</b>');
      else if (a.tipo === 'protegido') recado('O passaporte protegeu <b>' + esc(nome(v, a.quem)) + '</b>!');
      else if (a.tipo === 'nada') recado(NADA[a.motivo]);
    });
  }

  function ic(svg, c) { return '<i class="adv-ic' + (c || '') + '">' + svg + '</i>'; }
  function pintaRanking() {
    var lista = v.jogadores.slice().sort(function (a, b) { return b.pos - a.pos; });
    poe('adv-ranking', lista.map(function (j) {
      return '<div>' + cara(j) + '<span><b>' + esc(j.nome) + '</b><small>' + (j.espera ? 'entra na próxima' : j.pos >= v.tabuleiro.fim ? 'chegou' : 'casa ' + j.pos) + (j.protegido ? ic(FIG.surpresa('passaporte')) : '') + (j.dobro ? ic(FIG.surpresa('dobro')) : '') + (j.erros ? ic(FIG.sinal('errado'), ' adv-x') : '') + '</small></span></div>';
    }).join(''));
  }
  function quemAcertou() {
    var ids = Object.keys(v.pontos || {}).filter(function (id) { return ADV.acha(v, id); }).sort(function (a, b) { return v.pontos[b] - v.pontos[a]; });
    if (!ids.length) return v.largada ? 'Todo mundo desistiu: ninguém anda, ninguém volta' : 'Ninguém acertou';
    return ids.map(function (id) { return esc(nome(v, id)) + (v.desempate ? '' : ' +' + v.pontos[id]); }).join(' · ');
  }
  function placa() {
    var p = v.pendencia;
    if (p) return '<b class="adv-era">' + esc(nome(v, p.quem)) + ' escolhe alguém</b><span>no celular</span>';
    return v.resposta ? '<b class="adv-era">' + esc(v.resposta) + '</b><span>' + quemAcertou() + '</span>' : '';
  }
  function revelaResposta() {
    var alguem = Object.keys(v.pontos || {}).length, url = v.voz && v.voz.resposta, meu = vezFila;
    enfileira(function (pronto) {
      $('adv-resposta').innerHTML = '<div class="bloco-creme"><p>A resposta era</p><h2>' + esc(v.resposta) + '</h2><h3>' + quemAcertou() + '</h3></div>';
      vira('adv-resposta', true);
      som(alguem ? 'sfx/reveal_legend' : 'sfx/defeat');
      if (url) setTimeout(function () { if (meu === vezFila) leResposta(url); }, 900);
      espera = setTimeout(function () { vira('adv-resposta', false); pronto(); }, 3300);
    });
  }

  function aviso(titulo, texto) { $('adv-pausa').innerHTML = '<div class="bloco-creme"><h2>' + titulo + '</h2><p>' + texto + '</p></div>'; vira('adv-pausa', true); }
  var PAUSAS = {
    sozinho: ['Jogo em pausa', 'Precisa de pelo menos duas pessoas ligadas.'],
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
    if (v.fase !== 'pausada') vira('adv-pausa', false);
    else aviso(PAUSAS[v.pausa][0], PAUSAS[v.pausa][1]);
    id = v.fase === 'pausada' && antes ? atual : qualTela();
    // outra carta, outra partida ou tela recém-aberta: nada de animar o que já passou
    if (!antes || antes.cartas !== v.cartas || v.fase === 'sala' || v.fase === 'podio') { zera(); onde = posicoes(); }
    if (novaFase) paraTudo();
    if (v.fase === 'sala' || id === 'adv-explica') tabuleiro.limpa(); // outra partida, outro mapa
    if (antes) avisos.forEach(function (a) { if (a.tipo === 'surpresa') aVirar[a.casa] = 1; });
    entrou = mostraTela(id);
    if (id === 'adv-sala') pintaSala();
    if (id === 'adv-podio') { podio(); if (entrou) { som('sfx/victory', 0.8); setTimeout(function () { narra('fim'); }, 900); } }
    if (id === 'adv-explica' && entrou) narra('comeco', function () { narra('regras-2'); });
    // saiu da dica ou pausou no meio da leitura: a narradora para
    if (novaFase && lendoVoz && v.fase !== 'dica') { cala('voz'); lendoVoz = false; }
    if (v.fase === 'tema' && novaFase) {
      cala('voz'); // quem pulou a explicação não fica ouvindo as regras
      roleta();
      if (!narradora()) narra(v.desempate ? 'desempate' : 'carta');
      else {
        if (v.desempate) narra('desempate');
        // o tema só é dito depois que a roleta para
        (function (tipo) { daqui(resta() > 4500 ? 3600 : 0, function () { toca('voz', 'adivinha/fixas/tema-' + tipo + '.mp3', 1); }); })(v.carta.tipo.toLowerCase());
      }
    }
    if (id === 'adv-carta' && v.carta) {
      pintaCarta();
      if (novaFase && antes && v.fase === 'dica') {
        som(v.carta.ultima ? 'sfx/streak' : 'sfx/whoosh', 0.5);
        lendoVoz = false;
        if (v.voz && v.voz.dica && resta() > v.tempo) leDica(v.voz.dica);
        else if (v.carta.ultima) narra(falaChance());
      }
    }
    if (v.fase === 'portas' && novaFase) pintaPortas(resta() < 5500);
    if (id === 'adv-tabuleiro') {
      poe('adv-placa', placa());
      cabeEra();
      if (entrou) {
        // as posições de antes dos pontos, para os bichinhos saírem de onde estavam
        if (antes) avisos.slice().reverse().forEach(function (a) { if (a.tipo === 'anda') a.passos.forEach(function (p) { if (onde[p.id] === p.ate) onde[p.id] = p.de; }); });
        tabuleiro.monta(mapa());
        tabuleiro.arruma(v.jogadores, onde);
        pintaRanking();
        if (antes && novaFase && v.fase === 'revelada') revelaResposta();
      } else tabuleiro.monta(mapa());
    }
    if (antes) trataAvisos(avisos);
    if (!ocupada && !fila.length) { onde = posicoes(); if (id === 'adv-tabuleiro') { tabuleiro.arruma(v.jogadores, onde); pintaRanking(); } }
    // a TV que congelou foi dada como fora e o servidor esqueceu o som dela: avisa de novo
    if (v.tvSom === false && somDito === true) somDito = null;
    avisaSom();
    tique();
  }
  // resposta e pontos numa linha só: diminui a letra até caber
  function cabeEra() {
    [].forEach.call($('adv-placa').children, function (e) {
      var i, t;
      e.style.fontSize = '';
      t = parseFloat(window.getComputedStyle(e).fontSize);
      for (i = 0; i < 18 && e.scrollWidth > e.clientWidth + 1; i++) { t *= 0.92; e.style.fontSize = t + 'px'; }
    });
  }

  var ultimoTique = -1;
  function tique() {
    var r, s, t = $('adv-tempo');
    if (!v || atual !== 'adv-carta') return;
    r = resta();
    if (r == null || v.fase !== 'dica') { t.className = 'adv-vazio'; t.textContent = ''; return; }
    // enquanto a narradora lê, o relógio não corre
    if (r > v.tempo) { t.className = 'adv-lendo'; if (t.textContent !== 'lendo') t.textContent = 'lendo'; return; }
    s = Math.ceil(r / 1000);
    t.className = s <= 5 ? 'adv-fim-t' : '';
    if (t.textContent !== String(s)) t.textContent = s;
    if (s <= 5 && s > 0 && s !== ultimoTique) { ultimoTique = s; toca('tique', 'effects/sfx/tique.mp3', 0.6); }
    if (s > 5) ultimoTique = -1;
  }
  setInterval(tique, 100);

  // ───────── início ─────────
  [].forEach.call(document.querySelectorAll('[data-adv-letras]'), function (e) { e.innerHTML = A.letras(e.getAttribute('data-adv-letras'), 'petroleo'); });
  $('adv-regras').innerHTML = ADV.REGRAS.map(function (t, i) { return '<li class="faixa-creme"><b>' + (i + 1) + '</b> ' + t + '</li>'; }).join('');
  if (!window.EventSource) { $('adv-abrindo-msg').textContent = 'O navegador desta TV é antigo demais para o jogo.'; return; }
  $('adv-comecar').onclick = function () { pede('comecar'); };
  $('adv-denovo').onclick = function () { pede('sala_de_novo'); };
  $('adv-narra').onclick = function () {
    if (v) ADV.posta('acao', { codigo: sala.codigo, segredo: sala.segredo, tipo: 'config', narradora: v.cfg.narradora === false, fase: v.faseId, id: ADV.pedido() });
  };
  document.addEventListener('keydown', liberaSom, true);
  document.addEventListener('click', liberaSom, true);
  window.addEventListener('resize', function () { if (v && atual === 'adv-tabuleiro') { tabuleiro.monta(mapa()); tabuleiro.arruma(v.jogadores, onde); } if (v && atual === 'adv-carta') { feito.dica = null; pintaCarta(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cala('voz'); cala('efeito'); } });
  if (ctx) {
    setTimeout(function () { somVisto = true; if (barrado()) vira('adv-som', true); else if (ctx && !ctx.state) confereRelogio(1); }, 1000);
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'ultima'].forEach(function (n) { baixa('adivinha/fixas/dica-' + n + '.mp3'); });
    ['sfx/coin', 'sfx/whoosh', 'sfx/victory', 'sfx/tique', 'sfx/correct', 'sfx/wrong', 'sfx/shuffle', 'sfx/reveal_common'].forEach(function (n) { baixa('effects/' + n + '.mp3'); });
  }
  else somVisto = true;
  abreSala();
})();
