/* Base do visual de papel no app (peças comuns). Só aparência.
   - variáveis CSS --kp-{faixa|bloco|botao}-{cor}: papel rasgado em SVG
   - classes .kp-i .kp-i-{nome}: ícones desenhados no lugar dos emojis de interface
   - DG_KP.ic(nome) devolve o HTML de um ícone; DG_KP.titulo(el, texto) cola letras
   Precisa de js/arte.js antes. Não muda arte.js: a TV usa o mesmo arquivo. */
(function () {
  'use strict';
  var ARTE = window.DG_ARTE;
  if (!ARTE) return;
  var COR = ARTE.COR, T = COR.tinta;

  function url(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")'; }

  // ───────── papel rasgado (mesmo desenho de js/arte.js) ─────────
  function acaso(s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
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
  var FORMAS = { faixa: [600, 110, 3, 26, 11], bloco: [400, 300, 2.5, 24, 23], botao: [320, 100, 2, 60, 37] };
  var css = ':root{', f, c;
  for (f in FORMAS) {
    var z = FORMAS[f], pts = rasgo(z[0], z[1], z[2], z[3], z[4]);
    for (c in COR) css += '--kp-' + f + '-' + c + ':' + folha(z[0], z[1], pts, COR[c]) + ';';
  }
  css += '}';

  // ───────── ícones ─────────
  function p(d, cor) { return '<path d="' + d + '" fill="' + cor + '"/>'; }
  function b(x, y, r, cor) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + cor + '"/>'; }
  function l(d, w, cor) { return '<path d="' + d + '" fill="none" stroke="' + (cor || T) + '" stroke-width="' + (w || 8) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  var CAIXA_SOM = p('M8 34H28L54 12V88L28 66H8Z', COR.manga);
  var NOVOS = {
    presente: p('M14 46H86V92H14Z', COR.coral) + p('M8 30H92V48H8Z', '#ff8a75') + p('M42 30H58V92H42Z', COR.manga) + p('M50 30C30 30 20 8 34 8C44 8 50 20 50 30C50 20 56 8 66 8C80 8 70 30 50 30Z', COR.manga),
    som: CAIXA_SOM + l('M66 34C74 44 74 56 66 66M76 22C92 38 92 62 76 78', 8, COR.ceu),
    estrela: p('M50 6L62 36L94 38L69 59L78 91L50 73L22 91L31 59L6 38L38 36Z', COR.manga),
    coracao: p('M50 90C8 62 4 40 12 26C22 10 42 14 50 30C58 14 78 10 88 26C96 40 92 62 50 90Z', COR.coral),
    fogo: p('M52 4C58 24 82 34 82 62C82 82 68 95 50 95C32 95 18 82 18 63C18 48 27 42 30 30C37 34 40 40 41 45C49 34 54 20 52 4Z', COR.coral) + p('M51 46C57 56 68 60 67 74C66 86 58 90 50 90C41 90 33 84 33 75C33 66 40 62 42 56C48 62 52 58 51 46Z', COR.manga),
    foguete: p('M50 4C70 20 74 46 66 72H34C26 46 30 20 50 4Z', COR.creme) + p('M34 52L14 78V88L36 74ZM66 52L86 78V88L64 74Z', COR.coral) + p('M40 72H60L50 96Z', COR.manga) + b(50, 38, 11, COR.azul),
    trofeu: p('M26 8H74V36C74 54 64 64 50 64C36 64 26 54 26 36Z', COR.manga) + l('M26 18H10C10 36 18 42 30 42M74 18H90C90 36 82 42 70 42', 7, COR.manga) + p('M44 62H56V78H44Z', '#e58f12') + p('M28 76H72V92H28Z', COR.coral),
    passaporte: p('M20 8H74C80 8 82 10 82 16V86C82 90 80 92 74 92H20Z', COR.coral) + b(52, 42, 18, COR.manga) + l('M34 42H70M52 24C42 36 42 48 52 60C62 48 62 36 52 24', 3.5, COR.coral) + p('M34 72H70V79H34Z', COR.manga),
    album: p('M14 12H80C84 12 86 14 86 18V84C86 88 84 90 80 90H14Z', COR.azul) + p('M14 12H28V90H14Z', '#1c3f8f') + p('M40 24H74V54H40Z', COR.creme) + p('M44 28H70V40H44Z', COR.verde) + p('M44 62H70V69H44Z', COR.manga),
    controle: p('M28 28H72C90 28 98 52 94 70C91 84 78 82 70 68H30C22 82 9 84 6 70C2 52 10 28 28 28Z', COR.roxo) + l('M30 40V56M22 48H38', 6, COR.creme) + b(68, 44, 6, COR.manga) + b(78, 55, 6, COR.coral),
    espadas: p('M12 8L30 10L74 66L66 74L10 26Z', '#dfe6ee') + p('M88 8L70 10L26 66L34 74L90 26Z', '#dfe6ee') + l('M58 80L82 62M42 80L18 62', 9, COR.manga) + l('M70 74L84 90M30 74L16 90', 10, COR.coral),
    tv: p('M8 22H92V76H8Z', T) + p('M16 30H84V68H16Z', COR.ceu) + p('M30 78H70L76 92H24Z', COR.kraft) + l('M36 6L50 20L64 6', 5, T),
    troca: p('M8 32H62V16L94 40L62 64V48H8Z', COR.coral) + p('M92 62H38V46L6 70L38 94V78H92Z', COR.azul),
    instalar: p('M38 6H62V44H80L50 76L20 44H38Z', COR.verde) + p('M10 74H24V82H76V74H90V94H10Z', COR.kraft),
    chave: b(30, 50, 24, COR.manga) + b(30, 50, 9, T) + p('M50 43H94V57H86V70H74V57H66V66H56V57H50Z', COR.manga),
    lampada: p('M50 6C72 6 84 22 82 40C80 54 68 58 66 70H34C32 58 20 54 18 40C16 22 28 6 50 6Z', COR.manga) + p('M36 72H64V84H36ZM40 86H60V94H40Z', '#a7b4c4') + l('M32 34C34 24 40 19 46 18', 6, '#ffffff'),
    sino: p('M50 8C70 8 80 24 80 42C80 62 88 66 94 76H6C12 66 20 62 20 42C20 24 30 8 50 8Z', '#e58f12') + b(50, 86, 11, COR.coral),
    fala: p('M10 14H90V68H54L30 90V68H10Z', COR.azul) + l('M28 34H72M28 50H58', 8, COR.creme),
    infinito: l('M50 50C38 30 10 28 10 50C10 72 38 70 50 50C62 30 90 28 90 50C90 72 62 70 50 50Z', 11, COR.ceu),
    alvo: b(50, 50, 42, COR.coral) + b(50, 50, 29, COR.creme) + b(50, 50, 17, COR.coral) + b(50, 50, 6, COR.creme),
    pino: p('M32 8H68L64 40L78 58H22L36 40Z', COR.coral) + l('M50 60V92', 7, '#a7b4c4'),
    info: b(50, 50, 42, COR.azul) + p('M43 44H57V76H43Z', COR.creme) + b(50, 30, 8, COR.creme),
    fechar: l('M22 22L78 78M78 22L22 78', 16, COR.coral),
    cima: p('M50 10L90 56H66V90H34V56H10Z', COR.manga),
    baixo: p('M50 90L10 44H34V10H66V44H90Z', COR.manga),
    mao: p('M32 92C24 80 10 64 14 56C20 50 28 58 32 62V18C32 8 46 8 46 18V44C50 38 58 40 58 48C62 42 72 44 72 52C78 48 86 52 86 60C86 76 80 84 76 92Z', '#ffd9a8'),
    pausa: p('M24 14H42V86H24ZM58 14H76V86H58Z', COR.creme),
    lista: p('M18 8H82V92H18Z', COR.creme) + l('M32 30H68M32 50H68M32 70H56', 7, COR.azul),
    grade: p('M10 10H44V44H10Z', COR.coral) + p('M56 10H90V44H56Z', COR.manga) + p('M10 56H44V90H10Z', COR.verde) + p('M56 56H90V90H56Z', COR.azul),
    embaralha: l('M10 28H30L68 72H84M10 72H30L68 28H84', 9, COR.ceu) + p('M78 14L96 28L78 42ZM78 58L96 72L78 86Z', COR.ceu),
    bolas: b(50, 50, 40, T) + b(50, 40, 20, COR.creme) + l('M50 32V48', 6, T)
  };
  function desenho(n) {
    var svg = NOVOS[n] ? ARTE.adesivo(NOVOS[n]) : ARTE.fig(n);
    return url(svg.replace('class="ad" ', ''));
  }
  var NOMES = Object.keys(NOVOS).concat(['balao', 'lupa', 'bandeira', 'mapa', 'predio', 'globo', 'cartas', 'corda', 'dado', 'relogio', 'certo', 'errado', 'raio', 'mudo', 'celular', 'camera', 'coroa', 'medalha1', 'medalha2', 'medalha3']);
  NOMES.forEach(function (n) { css += '.kp-i-' + n + '{background-image:' + desenho(n) + '}'; });

  var st = document.createElement('style');
  st.id = 'kp-arte';
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  function ic(nome) { return '<i class="kp-i kp-i-' + nome + '" aria-hidden="true"></i>'; }
  // título com letras recortadas; o leitor de tela continua lendo o texto
  function titulo(el, texto, icone) { if (el) el.innerHTML = ARTE.letras(texto, 'creme', true) + (icone ? ' ' + ic(icone) : ''); }
  window.DG_KP = { ic: ic, titulo: titulo };

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-kp-letras]').forEach(function (el) { el.innerHTML = ARTE.letras(el.textContent, 'petroleo', true); });
    titulo(document.querySelector('#level-up-modal h2'), 'Level up!', 'foguete');
    titulo(document.querySelector('#achievement-modal h2'), 'Conquista!', 'medalha1');
    titulo(document.querySelector('#constructive-feedback-modal h2'), 'Quase lá!');
  });
})();
