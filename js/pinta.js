/* Bandeiras para colorir (Pinte a bandeira) e para desenhar (Desenhe e adivinhem).
   Só as que dá para montar com formas simples. Cada região = [cor certa, traçado];
   as de baixo vêm primeiro. Conferidas contra assets/flags. ES5: a TV também usa. */
(function () {
  'use strict';
  var TINTA = { vermelho: '#d9232e', azul: '#1f4fa3', celeste: '#62b5e5', verde: '#14934a', amarelo: '#ffd02e', branco: '#ffffff', preto: '#1b1b1f', laranja: '#f58220' };
  var L = 300;
  function ret(x, y, w, h) { return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + -w + 'z'; }
  function bola(x, y, r) { return 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0z'; }
  function estrela(x, y, r, giro) {
    var s = '', i, a, k;
    for (i = 0; i < 10; i++) { a = (giro || 0) - Math.PI / 2 + i * Math.PI / 5; k = i % 2 ? r * 0.382 : r; s += (i ? 'L' : 'M') + (x + k * Math.cos(a)).toFixed(1) + ' ' + (y + k * Math.sin(a)).toFixed(1); }
    return s + 'z';
  }
  // faixas deitadas ou em pé; pesos opcionais (ex.: Colômbia 2:1:1)
  function faixas(h, cores, pesos, emPe) {
    var tot = 0, p = 0, lado = emPe ? L : h;
    cores = cores.split(' '); pesos = pesos || cores.map(function () { return 1; });
    pesos.forEach(function (x) { tot += x; });
    return { h: h, r: cores.map(function (c, i) {
      var t = lado * pesos[i] / tot, d = emPe ? ret(p, 0, t, h) : ret(0, p, L, t);
      p += t; return [c, d];
    }) };
  }
  function deitada(h, cores, pesos) { return faixas(h, cores, pesos); }
  function empe(h, cores, pesos) { return faixas(h, cores, pesos, true); }
  function mais(b, extra) { b.r = b.r.concat(extra); return b; }
  function cruz(h, x, y, t) { return ret(x, 0, t, h) + ret(0, y, L, t); }
  function junta(h, fundo, extra) { return { h: h, r: [[fundo, ret(0, 0, L, h)]].concat(extra) }; }

  var B = {
    de: deitada(180, 'preto vermelho amarelo'), nl: deitada(200, 'vermelho branco azul'), ru: deitada(200, 'branco azul vermelho'),
    hu: deitada(150, 'vermelho branco verde'), bg: deitada(180, 'branco verde vermelho'), at: deitada(200, 'vermelho branco vermelho'),
    ee: deitada(191, 'azul preto branco'), lt: deitada(180, 'amarelo verde vermelho'), ye: deitada(200, 'vermelho branco preto'),
    ga: deitada(225, 'verde amarelo azul'), sl: deitada(200, 'verde branco azul'), mu: deitada(200, 'vermelho azul amarelo verde'),
    ua: deitada(200, 'azul amarelo'), pl: deitada(187.5, 'branco vermelho'), id: deitada(200, 'vermelho branco'),
    co: deitada(200, 'amarelo azul vermelho', [2, 1, 1]), th: deitada(200, 'vermelho branco azul branco vermelho', [1, 1, 2, 1, 1]),
    bw: deitada(200, 'celeste branco preto branco celeste', [9, 1, 4, 1, 9]),
    gm: deitada(200, 'vermelho branco azul branco verde', [6, 1, 4, 1, 6]),
    fr: empe(200, 'azul branco vermelho'), it: empe(200, 'verde branco vermelho'), ie: empe(150, 'verde branco laranja'),
    be: empe(260, 'preto amarelo vermelho'), ro: empe(200, 'azul amarelo vermelho'), ng: empe(150, 'verde branco verde'),
    pe: empe(200, 'vermelho branco vermelho'), ci: empe(200, 'laranja branco verde'), ml: empe(200, 'verde amarelo vermelho'), gn: empe(200, 'vermelho amarelo verde'),
    dk: junta(227, 'vermelho', [['branco', cruz(227, 97.3, 97.3, 32.4)]]), se: junta(187.5, 'azul', [['amarelo', cruz(187.5, 93.8, 75, 37.5)]]),
    fi: junta(183.3, 'branco', [['azul', cruz(183.3, 83.3, 66.7, 50)]]),
    no: junta(218, 'vermelho', [['branco', cruz(218, 81.8, 81.8, 54.5)], ['azul', cruz(218, 95.5, 95.5, 27.3)]]),
    is: junta(216, 'azul', [['branco', cruz(216, 84, 84, 48)], ['vermelho', cruz(216, 96, 96, 24)]]),
    jp: junta(200, 'branco', [['vermelho', bola(150, 100, 60)]]), bd: junta(180, 'verde', [['vermelho', bola(135, 90, 60)]]),
    pw: junta(187.5, 'celeste', [['amarelo', bola(131, 93.8, 56)]]),
    la: mais(deitada(200, 'vermelho azul vermelho', [1, 2, 1]), [['branco', bola(150, 100, 40)]]),
    ne: mais(deitada(257, 'laranja branco verde'), [['laranja', bola(150, 128.5, 36)]]),
    ch: junta(300, 'vermelho', [['branco', ret(121.9, 56.3, 56.2, 187.4) + ret(56.3, 121.9, 187.4, 56.2)]]),
    cz: mais(deitada(200, 'branco vermelho'), [['azul', 'M0 0L150 100L0 200z']]),
    sd: mais(deitada(150, 'vermelho branco preto'), [['verde', 'M0 0L100 75L0 150z']]),
    cu: { h: 150, r: [['azul', ret(0, 0, L, 30) + ret(0, 60, L, 30) + ret(0, 120, L, 30)], ['branco', ret(0, 30, L, 30) + ret(0, 90, L, 30)], ['vermelho', 'M0 0L129.9 75L0 150z'], ['branco', estrela(43.3, 75, 25)]] },
    cl: { h: 200, r: [['branco', ret(100, 0, 200, 100)], ['vermelho', ret(0, 100, L, 100)], ['azul', ret(0, 0, 100, 100)], ['branco', estrela(50, 50, 25)]] },
    br: junta(210, 'verde', [['amarelo', 'M150 25.5L274.5 105L150 184.5L25.5 105z'], ['azul', bola(150, 105, 52.5)], ['branco', 'M99.7 90A150 150 0 0 1 201.8 113L200 121A143 143 0 0 0 97.7 98.5z']]),
    tr: junta(200, 'vermelho', [['branco', 'M136 68A50 50 0 1 0 136 132A40 40 0 1 1 136 68z' + estrela(145.5, 100, 25, -Math.PI / 2)]]),
    vn: junta(200, 'vermelho', [['amarelo', estrela(150, 100, 60)]]), so: junta(200, 'celeste', [['branco', estrela(150, 100, 56)]]),
    gh: mais(deitada(200, 'vermelho amarelo verde'), [['preto', estrela(150, 100, 35)]]),
    sn: mais(empe(200, 'verde amarelo vermelho'), [['verde', estrela(150, 100, 33)]]),
    cm: mais(empe(200, 'verde vermelho amarelo'), [['amarelo', estrela(150, 100, 28)]]),
    jm: { h: 150, r: [['verde', 'M0 0H300L150 75zM0 150H300L150 75z'], ['preto', 'M0 0V150L150 75zM300 0V150L150 75z'], ['amarelo', 'M0 0H28L150 61L272 0H300V14L178 75L300 136V150H272L150 89L28 150H0V136L122 75L0 14z']] },
    mg: { h: 200, r: [['branco', ret(0, 0, 100, 200)], ['vermelho', ret(100, 0, 200, 100)], ['verde', ret(100, 100, 200, 100)]] },
    bj: { h: 200, r: [['verde', ret(0, 0, 120, 200)], ['amarelo', ret(120, 0, 180, 100)], ['vermelho', ret(120, 100, 180, 100)]] },
    kw: mais(deitada(150, 'verde branco vermelho'), [['preto', 'M0 0L75 50V100L0 150z']]),
    ae: { h: 150, r: [['verde', ret(75, 0, 225, 50)], ['branco', ret(75, 50, 225, 50)], ['preto', ret(75, 100, 225, 50)], ['vermelho', ret(0, 0, 75, 150)]] },
    gw: { h: 150, r: [['vermelho', ret(0, 0, 100, 150)], ['amarelo', ret(100, 0, 200, 75)], ['verde', ret(100, 75, 200, 75)], ['preto', estrela(50, 75, 25)]] },
    pa: { h: 200, r: [['branco', ret(0, 0, 150, 100)], ['vermelho', ret(150, 0, 150, 100)], ['azul', ret(0, 100, 150, 100)], ['branco', ret(150, 100, 150, 100)], ['azul', estrela(75, 50, 30)], ['vermelho', estrela(225, 150, 30)]] }
  };

  // partes finas demais para o dedo: a área de toque é mais larga que o desenho
  var FINAS = { br: { 3: 22 }, bw: { 1: 16, 3: 16 }, gm: { 1: 16, 3: 16 }, no: { 1: 26 }, is: { 1: 22 } };
  // cores = lista na ordem das regiões (null = ainda em branco no papel)
  function svg(cod, cores, linhas) {
    var b = B[cod]; if (!b) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + L + ' ' + b.h + '" class="pintura">' + b.r.map(function (r, i) {
      var c = cores ? TINTA[cores[i]] || '#efe6d2' : TINTA[r[0]];
      return '<path data-r="' + i + '" d="' + r[1] + '" fill="' + c + '"' + (linhas ? ' stroke="#1d1a2b" stroke-width="2.5" stroke-linejoin="round"' : '') + '/>';
    }).join('') + (linhas ? Object.keys(FINAS[cod] || {}).map(function (i) {
      return '<path class="toque" data-r="' + i + '" d="' + b.r[i][1] + '" fill="none" stroke="#000" stroke-opacity="0" stroke-width="' + FINAS[cod][i] + '" pointer-events="stroke"/>';
    }).join('') : '') + '</svg>';
  }
  // as tintas da bandeira mais algumas para confundir
  function tintas(cod) {
    var t = [], todas = Object.keys(TINTA), i;
    B[cod].r.forEach(function (r) { if (t.indexOf(r[0]) < 0) t.push(r[0]); });
    // celeste e azul juntos seriam pegadinha
    todas = todas.filter(function (c) { return t.indexOf(c) < 0 && !(c === 'celeste' && t.indexOf('azul') >= 0) && !(c === 'azul' && t.indexOf('celeste') >= 0); });
    while (t.length < 6 && todas.length) { i = Math.floor(Math.random() * todas.length); t.push(todas.splice(i, 1)[0]); }
    return Object.keys(TINTA).filter(function (c) { return t.indexOf(c) >= 0; });
  }
  // fração de regiões certas (0 a 1)
  function acerto(cod, cores) {
    var r = B[cod].r, n = 0;
    r.forEach(function (x, i) { if (cores && cores[i] === x[0]) n++; });
    return n / r.length;
  }
  window.DG_PINTA = { TINTA: TINTA, lista: B, svg: svg, tintas: tintas, acerto: acerto };
})();
