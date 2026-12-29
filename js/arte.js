/* Papelaria do modo TV: letras recortadas, papéis rasgados, adesivos e paisagem.
   Tudo desenhado aqui em SVG, sem imagem de fora. Usado na TV (ES5) e no celular. */
(function () {
  'use strict';
  var T = '#1d1a2b', COR = { creme: '#fff8e7', tinta: T, manga: '#ffb52e', coral: '#f4523b', azul: '#2b59c3', ceu: '#74cdf0', verde: '#1f9d63', rosa: '#ff8fb1', roxo: '#6b3fa0', kraft: '#cf9c68' };
  var CLARAS = { creme: 1, manga: 1, ceu: 1, rosa: 1, kraft: 1 };
  function url(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")'; }
  function acaso(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; } // sempre o mesmo desenho

  // ───────── papel rasgado (fundo elástico: estica com o elemento) ─────────
  // w × h = proporção de quem usa; t = tamanho do rasgo; passo = distância entre os dentes
  function rasgo(w, h, t, passo, semente) {
    var r = acaso(semente), p = [], x, y, m = t + 2;
    for (x = m; x < w - m; x += passo * (0.6 + r() * 0.8)) p.push([x, m + (r() - 0.5) * t * 2]);
    for (y = m; y < h - m; y += passo * (0.6 + r() * 0.8)) p.push([w - m + (r() - 0.5) * t * 2, y]);
    for (x = w - m; x > m; x -= passo * (0.6 + r() * 0.8)) p.push([x, h - m - 3 + (r() - 0.5) * t * 2]);
    for (y = h - m; y > m; y -= passo * (0.6 + r() * 0.8)) p.push([m + (r() - 0.5) * t * 2, y]);
    return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
  }
  function folha(w, h, pts, cor) {
    return url('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><polygon points="' + pts + '" transform="translate(1.5 4)" fill="#000" opacity=".28"/><polygon points="' + pts + '" fill="' + cor + '"/></svg>');
  }
  var css = '';
  function regra(sel, img) { css += sel + '{background:' + img + ' 0 0/100% 100% no-repeat}'; }
  var FORMAS = { faixa: [600, 110, 3, 26, 11], bloco: [400, 300, 3.5, 24, 23], botao: [320, 100, 2, 60, 37], tira: [900, 90, 1.6, 90, 53] }, f, c, i;
  for (f in FORMAS) {
    var z = FORMAS[f], pts = rasgo(z[0], z[1], z[2], z[3], z[4]);
    for (c in COR) regra('.' + f + '-' + c + '.' + f + '-' + c, folha(z[0], z[1], pts, COR[c]));
  }
  // quadradinhos das letras: 3 cortes tortos por cor
  var CORTE = ['5,7 93,3 96,92 8,95', '3,3 96,8 92,96 6,91', '8,4 95,5 97,94 3,90'];
  for (c in COR) for (i = 0; i < 3; i++) regra('.lt.c-' + c + '.k' + i, folha(100, 102, CORTE[i], COR[c]));
  // fita adesiva
  regra('.fita:before', url('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 36" preserveAspectRatio="none"><path d="M3 4L6 9L2 14L6 19L2 25L5 32L117 33L114 27L118 22L114 16L118 11L115 3Z" fill="#ffe08a" opacity=".82"/><path d="M4 8H116V13H4Z" fill="#fff" opacity=".3"/></svg>'));
  // letra clara no papel escuro
  css += '.lt{color:' + T + '}.lt.c-tinta,.lt.c-coral,.lt.c-azul,.lt.c-verde,.lt.c-roxo{color:' + COR.creme + '}';

  for (c in COR) css += '.botao-' + c + '.botao-' + c + ',.bloco-' + c + '.bloco-' + c + '{color:' + (CLARAS[c] ? T : COR.creme) + '}';

  // ───────── letras de revista ─────────
  var ORDEM = ['coral', 'creme', 'azul', 'manga', 'tinta', 'rosa', 'verde', 'creme', 'ceu', 'roxo', 'manga'];
  function escapa(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (x) { return '&#' + x.charCodeAt(0) + ';'; }); }
  // fundo = cor da tela: nenhuma letra some no fundo
  function letras(texto, fundo, soAlta) {
    var s = 7, n, r, ult = '', html;
    texto = String(texto);
    for (n = 0; n < texto.length; n++) s += texto.charCodeAt(n) * (n + 3);
    r = acaso(s);
    var cores = ORDEM.filter(function (x) { return x !== fundo; }), k = Math.floor(r() * cores.length);
    html = texto.split(' ').map(function (pal) {
      return '<span class="pal">' + (pal.match(/\d+º|[^]/g) || []).map(function (ch) {
        k += 1 + Math.floor(r() * 3); var cor = cores[k % cores.length];
        if (cor === ult) cor = cores[++k % cores.length];
        ult = cor;
        var baixa = !soAlta && r() < 0.22 && ch.toLowerCase() !== ch.toUpperCase();
        return '<span class="lt c-' + cor + ' k' + Math.floor(r() * 3) + ' f' + Math.floor(r() * 5) + ' g' + Math.floor(r() * 5) + '">' + escapa(baixa ? ch.toLowerCase() : ch.toUpperCase()) + '</span>';
      }).join('') + '</span>';
    }).join(' ');
    return '<span class="letras" role="img" aria-label="' + escapa(texto) + '">' + html + '</span>';
  }
  // diminui a letra até caber na largura e na altura dadas (em px)
  function cabe(el, larg, alt) {
    var filho = el.firstChild, n = 0, tam;
    el.style.fontSize = '';
    if (!filho || !larg) return;
    tam = parseFloat(getComputedStyle(el).fontSize);
    while (n++ < 14 && (filho.offsetWidth > larg || (alt && filho.offsetHeight > alt))) { tam *= 0.9; el.style.fontSize = tam + 'px'; }
  }

  // ───────── adesivos: o desenho duas vezes, embaixo com contorno branco ─────────
  function adesivo(dentro, vb) {
    vb = vb || '0 0 100 100';
    return '<svg class="ad" viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g transform="translate(1 4)" opacity=".28" stroke="#000" stroke-width="9" stroke-linejoin="round">' + dentro.replace(/(fill|stroke)="#[0-9a-f]+"/gi, '$1="#000"') + '</g><g stroke="#fff" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">' + dentro + '</g>' + dentro + '</svg>';
  }
  function carinha(cor, extra) { return '<circle cx="50" cy="50" r="38" fill="' + cor + '"/>' + extra; }
  function linha(d, w, cor) { return '<path d="' + d + '" fill="none" stroke="' + (cor || T) + '" stroke-width="' + (w || 5) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function p(d, cor) { return '<path d="' + d + '" fill="' + cor + '"/>'; }
  function bola(x, y, r, cor) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + cor + '"/>'; }
  var OLHOS = bola(37, 45, 5, T) + bola(63, 45, 5, T);
  function medalha(n, cor, escura) {
    return p('M30 8L48 44L34 50L16 14Z', COR.coral) + p('M70 8L52 44L66 50L84 14Z', COR.azul) + bola(50, 64, 27, escura) + bola(50, 64, 21, cor) +
      p(['M46 52L54 50V78H46V60L41 62V55Z', 'M40 57C42 49 60 49 60 59C60 66 51 69 49 71H60V78H39V71C44 65 52 63 52 59C52 56 46 56 46 60Z', 'M40 51H59V57L53 62C64 66 61 79 49 79C44 79 40 77 38 74L43 69C46 74 53 73 52 69C51 66 48 66 45 66V61L49 57H40Z'][n - 1], T);
  }
  var FIG = {
    lupa: p('M58 60L66 53L92 80C95 87 87 94 81 91Z', COR.kraft) + bola(41, 40, 32, T) + bola(41, 40, 24, COR.ceu) + p('M27 28H56V37H27Z', COR.verde) + p('M27 37H56V45H27Z', COR.creme) + p('M27 45H56V53H27Z', COR.coral) + linha('M25 33C27 27 32 23 37 22', 4, '#ffffff'),
    bandeira: p('M18 8H27V94H18Z', COR.kraft) + bola(22.5, 9, 7, COR.manga) + p('M27 16C42 8 54 26 88 15V57C56 68 44 48 27 58Z', COR.coral) + p('M27 30C42 22 54 40 88 29V43C56 54 44 34 27 44Z', COR.creme),
    mapa: p('M8 22L35 12L65 24L92 13V76L65 88L35 76L8 86Z', COR.creme) + p('M35 12L65 24V88L35 76Z', '#ecdcb8') + p('M15 36C24 26 31 34 30 44C29 55 18 56 15 49Z', COR.verde) + p('M43 31C54 28 60 36 56 47C52 56 43 50 41 42Z', COR.verde) + p('M71 50C80 42 88 50 85 62C80 72 70 66 70 58Z', COR.verde) + linha('M24 68C36 58 48 74 60 63', 4, COR.coral) + p('M74 44C60 28 64 12 74 12C85 12 88 28 74 44Z', COR.coral) + bola(74, 24, 5, COR.creme),
    predio: p('M50 10L92 34H8Z', COR.manga) + bola(50, 25, 5, T) + p('M14 38H86V45H14Z', COR.creme) + p('M19 45H29V76H19ZM36 45H46V76H36ZM54 45H64V76H54ZM71 45H81V76H71Z', COR.creme) + p('M12 76H88V83H12ZM6 83H94V91H6Z', COR.kraft),
    globo: linha('M72 11C96 30 96 64 74 81', 6, COR.manga) + bola(45, 46, 33, COR.azul) + p('M24 26C34 16 50 18 48 28C46 37 37 34 36 43C34 52 21 47 17 41C17 34 20 30 24 26Z', COR.verde) + p('M56 38C66 32 76 40 75 50C73 62 62 68 57 60C53 53 49 44 56 38Z', COR.verde) + p('M33 62C41 57 48 64 44 74C38 74 33 70 33 62Z', COR.verde) + p('M45 79H53V87H45Z', COR.kraft) + p('M28 87H70V94H28Z', COR.kraft),
    aviao: p('M6 50C20 38 62 38 92 48C97 50 97 54 92 56C62 62 20 60 6 50Z', COR.creme) + p('M40 44L30 14H42L64 44Z', COR.coral) + p('M40 56L28 88H41L66 56Z', COR.coral) + p('M10 48L4 28H14L26 44Z', COR.azul) + bola(80, 50, 4, T) + bola(68, 50, 3, COR.ceu) + bola(58, 50, 3, COR.ceu) + bola(48, 50, 3, COR.ceu),
    coroa: p('M12 78L6 30L30 50L50 16L70 50L94 30L88 78Z', COR.manga) + p('M12 72H88V86H12Z', '#e58f12') + bola(50, 60, 6, COR.coral) + bola(28, 64, 4.5, COR.ceu) + bola(72, 64, 4.5, COR.ceu) + bola(6, 29, 5, COR.coral) + bola(94, 29, 5, COR.coral) + bola(50, 14, 6, COR.coral),
    chegada: p('M16 6H25V94H16Z', COR.kraft) + p('M25 12H90V60H25Z', COR.creme) + p('M25 12H41V28H25ZM57 12H73V28H57ZM41 28H57V44H41ZM73 28H90V44H73ZM25 44H41V60H25ZM57 44H73V60H57Z', T),
    gelo: p('M16 28L46 10L86 24L90 68L58 92L14 76Z', COR.ceu) + p('M16 28L46 10L86 24L54 40Z', '#d9f4ff') + p('M54 40L86 24L90 68L58 92Z', '#3fa9d8') + linha('M26 44V62M35 48V56', 5, '#ffffff'),
    gosma: p('M50 12C74 6 90 24 86 42C95 48 92 60 86 62V78C86 88 74 88 74 78V68H66V84C66 95 52 95 52 84V70H44V76C44 86 31 86 31 76V66C15 69 7 54 15 42C10 24 30 8 50 12Z', '#8bc926') + bola(37, 38, 10, '#ffffff') + bola(62, 38, 10, '#ffffff') + bola(39, 40, 5, T) + bola(60, 40, 5, T) + linha('M38 56C46 62 54 62 62 56', 4),
    sabonete: p('M20 40H76C88 40 94 48 94 60C94 74 88 84 76 84H24C12 84 6 74 6 60C6 48 10 40 20 40Z', COR.rosa) + p('M26 50H72C78 50 81 53 81 59H19C19 53 21 50 26 50Z', '#ffc2d4') + bola(30, 24, 12, COR.ceu) + bola(54, 16, 8, COR.ceu) + bola(74, 27, 10, COR.ceu) + bola(26, 20, 3.5, '#ffffff') + bola(71, 23, 3, '#ffffff'),
    bomba: bola(45, 58, 35, COR.tinta) + p('M56 20L74 32L66 44L48 32Z', '#4a4560') + linha('M65 26C70 12 82 12 84 22', 5, COR.kraft) + p('M84 10L88 19L98 20L91 27L94 37L85 32L76 37L79 27L72 20L81 19Z', COR.manga) + bola(85, 24, 4, COR.coral) + p('M20 52C22 40 30 34 38 33C32 40 27 46 27 56Z', '#ffffff'),
    explosao: p('M50 4L60 24L80 10L78 33L98 34L82 50L97 68L75 67L78 90L59 77L49 97L40 77L20 89L24 66L3 66L18 49L4 33L24 33L20 10L40 24Z', COR.coral) + p('M50 20L58 35L72 26L70 42L84 46L71 54L78 68L62 64L60 78L49 68L38 79L38 63L22 66L31 53L18 43L33 42L31 26L43 34Z', COR.manga) + bola(50, 50, 13, COR.creme),
    intrusa: p('M6 16h40v28h-40z', COR.ceu) + p('M54 16h40v28h-40z', COR.ceu) + p('M6 56h40v28h-40z', COR.ceu) + p('M52 54h44v32h-44z', COR.coral) + p('M57 63C63 59 70 61 74 65C78 61 85 59 91 63C91 73 80 76 74 70C68 76 57 73 57 63Z', T) + bola(66, 67, 3, '#ffffff') + bola(82, 67, 3, '#ffffff'),
    cartas: p('M12 22L50 12L66 72L28 82Z', COR.azul) + p('M42 24H88V90H42Z', COR.creme) + p('M65 36L70 50L85 50L73 59L77 74L65 65L53 74L57 59L45 50L60 50Z', COR.manga),
    martelo: p('M44 44L54 34L92 74L82 84Z', COR.kraft) + p('M14 40L40 12L62 34L36 62Z', '#8a5a2b') + p('M8 36L16 28L42 56L34 64Z', COR.manga) + p('M34 10L42 4L68 30L60 38Z', COR.manga) + p('M8 80H56V94H8Z', COR.tinta),
    falsa: p('M8 18H70V64H8Z', COR.creme) + p('M8 18H29V64H8Z', COR.verde) + p('M49 18H70V64H49Z', COR.roxo) + bola(70, 66, 25, COR.coral) + p('M59 58C59 46 82 46 82 59C82 67 74 67 74 74H66C66 64 73 64 73 59C73 55 67 55 67 59Z', '#ffffff') + bola(70, 81, 4.5, '#ffffff'),
    carimbo: bola(50, 22, 17, COR.coral) + p('M42 34H58L62 60H38Z', COR.coral) + p('M16 58H84V76H16Z', '#c93a26') + p('M22 80H78V92H22Z', COR.tinta),
    balao: p('M50 6C74 6 88 24 86 44C84 62 66 76 50 80C34 76 16 62 14 44C12 24 26 6 50 6Z', COR.coral) + p('M43 80H57L61 88H39Z', '#c93a26') + p('M28 30C32 20 40 16 46 16C42 24 34 28 30 40Z', '#ff8a75') + linha('M50 88C46 92 54 94 50 98', 4),
    capeta: p('M18 36L10 6L38 20ZM82 36L90 6L62 20Z', COR.tinta) + carinha(COR.roxo, linha('M28 36L43 43M72 36L57 43', 5) + bola(38, 49, 5, T) + bola(62, 49, 5, T) + p('M28 60H72C70 80 30 80 28 60Z', COR.creme) + linha('M39 60V72M50 60V75M61 60V72', 3)),
    anjo: '<ellipse cx="50" cy="10" rx="24" ry="6" fill="none" stroke="#ffb52e" stroke-width="6"/>' + carinha(COR.ceu, linha('M30 46C34 40 40 40 43 46M57 46C60 40 66 40 70 46') + linha('M36 62C44 70 56 70 64 62')),
    raio: p('M58 4L16 56H44L34 96L84 38H54Z', COR.manga),
    mudo: p('M8 36H28L52 14V86L28 64H8Z', COR.creme) + linha('M64 38L88 62M88 38L64 62', 8, COR.coral),
    camera: p('M34 22L40 12H60L66 22H88C92 22 94 25 94 29V78C94 82 92 85 88 85H12C8 85 6 82 6 78V29C6 25 8 22 12 22Z', COR.rosa) + bola(50, 53, 22, T) + bola(50, 53, 15, COR.ceu) + bola(45, 48, 4, '#ffffff') + bola(82, 33, 4, COR.manga),
    certo: bola(50, 50, 40, COR.verde) + linha('M30 52L45 66L72 36', 11, '#ffffff'),
    errado: bola(50, 50, 40, COR.coral) + linha('M35 35L65 65M65 35L35 65', 11, '#ffffff'),
    relogio: p('M22 16L10 30L4 22L16 8ZM78 16L90 30L96 22L84 8Z', COR.manga) + bola(50, 54, 38, COR.coral) + bola(50, 54, 29, COR.creme) + linha('M50 34V54L63 62', 6),
    celular: p('M26 6H74C79 6 82 9 82 14V86C82 91 79 94 74 94H26C21 94 18 91 18 86V14C18 9 21 6 26 6Z', T) + p('M26 16H74V80H26Z', COR.ceu) + p('M32 24H48V44H32Z', COR.coral) + p('M52 24H68V44H52Z', COR.azul) + p('M32 50H48V70H32Z', COR.manga) + p('M52 50H68V70H52Z', COR.verde),
    dado: p('M16 30L50 14L84 30V70L50 88L16 70Z', COR.coral) + p('M16 30L50 14L84 30L50 47Z', '#ff8a75') + p('M50 47L84 30V70L50 88Z', '#c93a26') + bola(50, 30, 5, COR.creme) + bola(26, 46, 4.5, COR.creme) + bola(40, 68, 4.5, COR.creme) + bola(33, 57, 4.5, COR.creme) + bola(60, 58, 4.5, COR.creme) + bola(74, 62, 4.5, COR.creme),
    pedacos: p('M10 18H46V48H10Z', COR.coral) + p('M54 14H90V44H54Z', COR.manga) + p('M12 56H48V86H12Z', COR.verde) + p('M58 56L92 50L96 78L62 86Z', COR.azul),
    pincel: p('M56 46L82 8C88 2 98 10 93 17L68 55Z', COR.kraft) + p('M54 44L70 56L62 66L46 54Z', '#a7b4c4') + p('M45 54L62 67C60 88 34 92 8 88C22 82 18 56 45 54Z', COR.coral) + p('M30 78C24 84 18 87 8 88C34 92 46 90 54 82C46 86 36 84 30 78Z', COR.manga),
    corda: p('M2 42H98V58H2Z', COR.kraft) + linha('M12 44L20 56M28 44L36 56M64 44L72 56M80 44L88 56', 4, '#8a5a2b') + p('M42 34H58V66H42Z', COR.coral) + p('M44 64L36 92L50 82L64 92L56 64Z', COR.coral),
    lapis: p('M20 62L66 16L84 34L38 80Z', COR.manga) + p('M66 16L74 8C78 4 82 4 86 8L92 14C96 18 96 22 92 26L84 34Z', COR.rosa) + p('M20 62L38 80L10 90Z', COR.creme) + p('M14 77L23 86L10 90Z', T) + linha('M44 92C58 82 66 98 88 86', 5, COR.azul),
    cofre: p('M8 48C8 30 28 22 48 22C72 22 86 34 86 52C86 62 80 70 72 75V88H58V80H38V88H24V74C18 71 14 66 12 60H4V48Z', COR.rosa) + p('M22 28L18 14L36 22Z', COR.rosa) + bola(28, 46, 4.5, T) + linha('M46 34C52 32 58 32 64 35', 5) + bola(56, 12, 10, COR.manga) + linha('M84 46C94 44 94 34 88 34', 4, COR.rosa),
    medalha1: medalha(1, COR.manga, '#e58f12'), medalha2: medalha(2, '#dfe6ee', '#a7b4c4'), medalha3: medalha(3, '#e8a56a', '#b8703a'),
    // reações (mesma ordem de DG_BICHOS.EMOTES)
    e0: carinha(COR.manga, linha('M28 47L42 41M28 35L42 41M72 47L58 41M72 35L58 41', 4.5) + p('M27 56H73C72 84 28 84 27 56Z', T) + p('M36 74C42 66 58 66 64 74C56 80 44 80 36 74Z', COR.coral) + p('M18 48C8 58 8 70 17 70C26 70 25 58 18 48ZM82 48C92 58 92 70 83 70C74 70 75 58 82 48Z', COR.ceu)),
    e1: p('M52 4C58 24 82 34 82 62C82 82 68 95 50 95C32 95 18 82 18 63C18 48 27 42 30 30C37 34 40 40 41 45C49 34 54 20 52 4Z', COR.coral) + p('M51 42C57 54 68 58 67 73C66 85 58 90 50 90C41 90 33 84 33 74C33 66 39 62 41 57C45 60 46 62 47 65C51 58 52 50 51 42Z', COR.manga) + bola(43, 73, 3.5, T) + bola(57, 73, 3.5, T) + linha('M45 81C48 84 52 84 55 81', 3),
    e2: carinha(COR.ceu, bola(36, 40, 10, '#ffffff') + bola(64, 40, 10, '#ffffff') + bola(36, 40, 4, T) + bola(64, 40, 4, T) + '<ellipse cx="50" cy="70" rx="9" ry="12" fill="' + T + '"/>') + p('M8 62C4 50 14 44 18 52L24 78C20 88 10 82 8 62ZM92 62C96 50 86 44 82 52L76 78C80 88 90 82 92 62Z', COR.manga),
    e3: p('M26 46L58 30C64 28 67 35 62 39L52 45L84 40C91 40 91 48 85 50L88 51C94 52 93 60 86 60L85 61C90 63 88 70 82 69L78 70C81 74 78 79 72 78L46 84C32 86 20 78 18 66C17 57 20 50 26 46Z', COR.manga) + linha('M58 53L82 50M60 61L83 60M60 69L78 69', 3) + linha('M38 24L34 10M54 20L56 6M70 24L78 12', 6, COR.coral),
    e4: carinha(COR.verde, p('M12 36H88V42C86 58 58 58 54 42H46C42 58 14 58 12 42Z', T) + linha('M22 42L30 50M64 42L72 50', 3, '#ffffff') + linha('M36 68C46 76 58 74 66 64')),
    e5: carinha(COR.azul, linha('M26 44C32 50 38 50 42 44M58 44C62 50 68 50 74 44', 5, '#ffffff') + p('M36 74C38 60 62 60 64 74Z', T)) + p('M27 52H39V88C39 96 27 96 27 88ZM61 52H73V88C73 96 61 96 61 88Z', COR.ceu),
    e6: p('M50 90C8 62 4 40 12 26C22 10 42 14 50 30C58 14 78 10 88 26C96 40 92 62 50 90Z', COR.coral) + bola(36, 46, 5, T) + bola(64, 46, 5, T) + linha('M40 58C46 65 54 65 60 58', 4.5) + linha('M20 34C22 28 26 25 30 25', 5, '#ffffff'),
    e7: p('M18 92V46C18 2 82 2 82 46V92L70 82L60 92L50 82L40 92L30 82Z', COR.creme) + bola(38, 44, 6, T) + bola(62, 44, 6, T) + p('M42 56H58V64C58 76 42 76 42 64Z', T) + p('M46 66C46 76 54 76 54 66Z', COR.rosa) + bola(29, 55, 4.5, COR.rosa) + bola(71, 55, 4.5, COR.rosa)
  };
  function fig(n) { return adesivo(FIG[n] || FIG.globo); }

  // ───────── paisagem de viagem: monumentos recortados ─────────
  function predios(cores) {
    var C = cores, o = '';
    function g(x, s, d) { o += '<g transform="translate(' + x + ' ' + (300 - 200 * s) + ') scale(' + s + ')"><g stroke="#fff8e7" stroke-width="9" stroke-linejoin="round">' + d + '</g>' + d + '</g>'; }
    // Torre Eiffel
    g(60, 1.25, p('M56 0H64L70 62L82 120L112 200H84C80 158 40 158 36 200H8L38 120L50 62Z', C[0]) + p('M42 58H78V67H42ZM30 114H90V124H30Z', T) + p('M52 78H68L73 106H47Z', T));
    // Pirâmides
    g(230, .8, p('M100 20L210 200H-10Z', C[1]) + p('M100 20L210 200H120Z', '#e58f12') + p('M200 84L272 200H128Z', C[1]) + p('M200 84L272 200H212Z', '#e58f12') + linha('M22 150H92M46 110H84M4 180H104', 4, '#e58f12'));
    // Big Ben
    g(500, 1.22, p('M30 0L52 36H8Z', C[2]) + p('M8 36H52V84H8Z', C[3]) + bola(30, 60, 16, COR.creme) + linha('M30 50V60L37 64', 3.5) + p('M12 84H48V200H12Z', C[2]) + p('M18 94H25V188H18ZM35 94H42V188H35Z', T) + p('M4 80H56V88H4Z', T));
    // Coliseu
    g(620, .8, p('M0 60C30 44 170 44 200 60V200H0Z', C[4]) + [0, 1, 2, 3, 4].map(function (k) { var x = 14 + k * 37; return p('M' + x + ' 116V96C' + x + ' 82 ' + (x + 23) + ' 82 ' + (x + 23) + ' 96V116ZM' + x + ' 200V158C' + x + ' 140 ' + (x + 23) + ' 140 ' + (x + 23) + ' 158V200Z', T); }).join('') + p('M0 124H200V132H0Z', COR.creme));
    // Cristo Redentor no morro
    g(850, 1.4, p('M-70 200C-20 130 0 104 52 100C104 104 124 130 174 200Z', C[5]) + p('M44 34L-8 30V41L42 47L40 102H64L62 47L112 41V30L60 34Z', COR.creme) + bola(52, 22, 11, COR.creme) + p('M34 100H70V110H34Z', C[3]));
    // Taj Mahal
    g(1110, .9, p('M20 120H200V200H20Z', COR.creme) + p('M76 78C60 50 100 34 110 8C120 34 160 50 144 78Z', C[6]) + p('M80 78H140V200H80Z', C[6]) + p('M94 200V136C94 112 126 112 126 136V200Z', T) + p('M34 116C26 100 44 92 48 80C52 92 70 100 62 116ZM158 116C150 100 168 92 172 80C176 92 194 100 186 116Z', C[6]) + p('M0 60H10V200H0ZM210 60H220V200H210Z', C[6]) + p('M34 200V160C34 144 60 144 60 160V200ZM160 200V160C160 144 186 144 186 160V200Z', C[2]));
    // Torre de Pisa
    g(1370, 1.1, '<g transform="rotate(7 40 200)">' + p('M14 40H66V200H14Z', COR.creme) + p('M22 14H58V40H22Z', COR.creme) + [40, 72, 104, 136, 168].map(function (y) { return p('M8 ' + y + 'H72V' + (y + 7) + 'H8Z', C[0]) + p('M20 ' + (y + 13) + 'H27V' + (y + 26) + 'H20ZM36 ' + (y + 13) + 'H43V' + (y + 26) + 'H36ZM52 ' + (y + 13) + 'H59V' + (y + 26) + 'H52Z', T); }).join('') + '</g>');
    // Ópera de Sydney
    g(1480, .62, p('M0 170H240V200H0Z', C[2]) + p('M10 170C16 110 50 70 86 60C90 110 78 150 70 170Z', COR.creme) + p('M66 170C70 90 110 40 154 26C160 90 146 144 132 170Z', C[4]) + p('M128 170C132 120 170 86 214 76C216 120 206 150 194 170Z', COR.creme));
    return o;
  }
  var cena = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 330" preserveAspectRatio="xMidYMax slice">' + predios([COR.coral, COR.manga, COR.azul, COR.rosa, COR.coral, COR.verde, COR.ceu]) + '<polygon points="' + (function () { var r = acaso(99), q = ['0,330'], x; for (x = 0; x <= 1600; x += 34) q.push(x + ',' + (296 + r() * 12).toFixed(0)); q.push('1600,330'); return q.join(' '); })() + '" fill="' + COR.creme + '"/></svg>';
  css += '.cena{background:' + url(cena) + ' 50% 100%/cover no-repeat}';
  // duas camadas de papel rasgado no fundo de cada tela (claras por cima da cor do tema)
  function morro(sem, alto) {
    var r = acaso(sem), q = ['0,200'], x, y = alto;
    for (x = 0; x <= 1000; x += 9 + r() * 14) { y += (r() - 0.5) * 9 + (x > 380 && x < 620 ? 1.1 : -0.55); q.push(x.toFixed(0) + ',' + Math.max(10, y).toFixed(0)); }
    q.push('1000,200');
    return url('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 200" preserveAspectRatio="none"><polygon points="' + q.join(' ') + '" fill="#000"/></svg>');
  }
  css += '.morro{background:' + morro(5, 60) + ' 0 0/100% 100% no-repeat}';

  // raios de sol do pódio
  var sol = '';
  for (i = 0; i < 24; i += 2) { var a1 = i / 24 * Math.PI * 2, a2 = (i + 1) / 24 * Math.PI * 2; sol += '<path d="M50 50L' + (50 + 80 * Math.cos(a1)).toFixed(1) + ' ' + (50 + 80 * Math.sin(a1)).toFixed(1) + 'L' + (50 + 80 * Math.cos(a2)).toFixed(1) + ' ' + (50 + 80 * Math.sin(a2)).toFixed(1) + 'Z" fill="#fff"/>'; }
  css += '#raios{background:' + url('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + sol + '</svg>') + ' 50% 50%/cover}';

  var st = document.createElement('style');
  st.appendChild(document.createTextNode(css));
  document.head.insertBefore(st, document.head.firstChild); // o CSS da página pode ajustar por cima
  window.DG_ARTE = { letras: letras, cabe: cabe, fig: fig, adesivo: adesivo, COR: COR, CLARAS: CLARAS,
    // cor do papel de cada jogo: a mesma na TV e no celular
    TEMA: { NomePorBandeira: 'azul', BandeiraPorPais: 'coral', Mapa: 'verde', PaisPorCapital: 'roxo', ContinentePorPais: 'manga',
      Misturada: 'petroleo', Pedacos: 'ceu', Pintar: 'rosa', Cabo: 'kraft', Desenho: 'verde', Forca: 'ceu', Bomba: 'manga', Intrusa: 'verde', Memoria: 'azul', Leilao: 'roxo', Falsa: 'rosa', Carimbo: 'coral', TudoNada: 'tinta' },
    ICONE: { NomePorBandeira: 'bandeira', BandeiraPorPais: 'lupa', Mapa: 'mapa', PaisPorCapital: 'predio', ContinentePorPais: 'globo',
      Misturada: 'dado', Pedacos: 'pedacos', Pintar: 'pincel', Cabo: 'corda', Desenho: 'lapis', Forca: 'balao', Bomba: 'bomba', Intrusa: 'intrusa', Memoria: 'cartas', Leilao: 'martelo', Falsa: 'falsa', Carimbo: 'carimbo', TudoNada: 'cofre' },
    // forca: seis balões seguram o cesto; cada um é uma camada, para estourar sozinho
    baloes: function () {
      var pos = [[22, 40], [50, 24], [78, 40], [34, 66], [66, 66], [50, 54]], cor = ['coral', 'manga', 'azul', 'verde', 'rosa', 'roxo'];
      return pos.map(function (q, i) {
        var x = q[0], y = q[1];
        return '<i style="-webkit-transform-origin:' + x + '% ' + (y / 1.6) + '%;transform-origin:' + x + '% ' + (y / 1.6) + '%"><svg viewBox="0 0 100 160" xmlns="http://www.w3.org/2000/svg">' + linha('M' + x + ' ' + (y + 18) + 'L50 118', 1.2) +
          '<g stroke="#fff" stroke-width="2.5">' + p('M' + x + ' ' + (y - 18) + 'c10 0 16 8 15 17c-1 9-9 16-15 18c-6-2-14-9-15-18c-1-9 5-17 15-17Z', COR[cor[i]]) + '</g>' + p('M' + (x - 9) + ' ' + (y - 5) + 'c1-5 5-8 8-8c-2 4-6 5-7 10Z', '#ffffff') + '</svg></i>';
      }).join('');
    },
    cesto: '<svg viewBox="0 0 100 160" xmlns="http://www.w3.org/2000/svg">' + linha('M50 116L34 132M50 116L66 132', 1.6) + '<g stroke="#fff" stroke-width="2.5">' + p('M30 131H70L65 156H35Z', COR.kraft) + '</g>' + linha('M33 139H67M35 147H65', 1.6, '#8a5a2b') + '</svg>' };
})();
