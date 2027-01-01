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
  // traço solto não ganha o contorno do adesivo: leva o branco por baixo
  function lb(d, w, cor) { return l(d, w + 9, '#ffffff') + l(d, w, cor); }
  var CAIXA_SOM = p('M8 34H28L54 12V88L28 66H8Z', COR.manga);
  var NOVOS = {
    presente: p('M14 46H86V92H14Z', COR.coral) + p('M8 30H92V48H8Z', '#ff8a75') + p('M42 30H58V92H42Z', COR.manga) + p('M50 30C30 30 20 8 34 8C44 8 50 20 50 30C50 20 56 8 66 8C80 8 70 30 50 30Z', COR.manga),
    som: CAIXA_SOM + p('M8 34H26V66H8Z', COR.coral) + lb('M66 34C74 44 74 56 66 66M76 22C92 38 92 62 76 78', 9, COR.azul),
    estrela: p('M50 6L62 36L94 38L69 59L78 91L50 73L22 91L31 59L6 38L38 36Z', COR.manga) + p('M50 6L50 73L22 91L31 59L6 38L38 36Z', '#ffd066') + b(41, 52, 4.5, T) + b(59, 52, 4.5, T) + l('M43 62Q50 68 57 62', 4.5),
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
    bolas: b(50, 50, 40, T) + b(50, 40, 20, COR.creme) + l('M50 32V48', 6, T),
    raio: p('M58 4L14 58H42L32 96L88 36H56Z', COR.coral) + p('M55 20L32 50H52L46 72L70 45H48Z', COR.manga),
    cadeado: lb('M30 48V32C30 4 70 4 70 32V48', 12, '#5d6b80') + p('M16 44H84V92H16Z', COR.manga) + p('M16 78H84V92H16Z', '#e58f12') + b(50, 62, 9, T) + p('M45 64H55L58 80H42Z', T),
    pilha: p('M30 6L92 16L82 76L20 66Z', COR.coral) + p('M16 18L80 16L82 82L18 84Z', COR.azul) + p('M12 30H72V94H12Z', COR.creme) + l('M12 30H72V94H12Z', 6) + p('M42 44L47 56L60 57L50 65L53 78L42 71L31 78L34 65L24 57L37 56Z', COR.manga),

    // adversário que ainda não chegou
    interroga: b(50, 50, 42, COR.azul) + lb('M36 40C36 24 64 24 64 40C64 51 50 50 50 62', 10, COR.creme) + b(50, 76, 6, COR.creme),
    // conquistas: mochila e volta ao mundo
    mochila: p('M34 20C34 4 66 4 66 20H57C57 13 43 13 43 20Z', T) + p('M22 38C22 22 34 16 50 16C66 16 78 22 78 38V92H22Z', COR.coral) + p('M10 50H24V84H10ZM76 50H90V84H76Z', '#c43a26') + p('M30 56H70V86H30Z', COR.manga) + p('M30 56H70V66H30Z', '#ffd066') + p('M45 62H55V72H45Z', T) + l('M32 38H68', 6, T),
    aviao: b(46, 56, 36, COR.azul) + p('M22 42C32 30 46 32 48 42C48 52 36 52 32 62C24 58 18 52 22 42ZM52 62C62 56 74 60 72 70C66 82 56 84 54 76C54 70 48 68 52 62Z', COR.verde) + lb('M8 76C30 92 76 74 84 34', 5, COR.manga) + p('M96 4L82 50L70 36L52 28Z', COR.creme) + p('M96 4L70 36L72 48L62 40Z', '#a7b4c4'),

    // ───── coleções do álbum ─────
    // América do Sul: tucano
    'col-ams': p('M14 94C8 52 16 12 42 10C58 9 66 20 66 34C66 60 56 84 44 94Z', T) + p('M22 44C40 38 54 42 58 50C54 68 46 82 36 88C24 80 20 62 22 44Z', COR.creme) + p('M54 18C80 14 96 32 94 62C84 50 72 46 58 46Z', '#ff8a1e') + p('M80 24C92 34 96 48 94 62C90 56 84 52 78 50Z', COR.coral) + b(42, 28, 10, COR.ceu) + b(43, 28, 5, T),
    // América do Norte: tocha
    'col-amn': p('M50 2C68 16 76 30 68 42H32C24 28 36 24 38 12C44 16 46 20 46 24C52 18 52 10 50 2Z', COR.coral) + p('M50 22C60 30 60 38 56 42H42C38 34 46 32 50 22Z', COR.manga) + p('M22 42H78V54H22Z', '#3fae8a') + p('M32 54H68L58 72H42Z', COR.verde) + p('M42 72H58L55 96H45Z', '#16734a'),
    // América Central: ilha
    'col-amc': b(74, 26, 16, COR.manga) + p('M6 74C22 66 34 80 50 74C66 68 80 80 94 72V92H6Z', COR.azul) + p('M16 78C26 56 70 56 82 78Z', '#f0b65a') + l('M44 66C46 50 44 38 38 28', 9, '#8a5a2b') + p('M38 28C24 16 10 22 6 36C18 30 30 30 38 28ZM38 28C38 10 54 4 68 12C54 14 46 20 38 28ZM38 28C54 26 64 34 66 48C58 38 48 32 38 28ZM38 28C28 34 24 44 26 56C30 44 34 36 38 28Z', COR.verde),
    // Europa: castelo
    'col-eur': p('M8 34H32V92H8ZM68 34H92V92H68Z', '#8fa0b8') + p('M28 48H72V92H28Z', '#b9c6d8') + p('M4 38L20 8L36 38ZM64 38L80 8L96 38Z', COR.coral) + p('M30 50V32H40V40H45V32H55V40H60V32H70V50Z', '#b9c6d8') + p('M40 92V74C40 60 60 60 60 74V92Z', T) + p('M15 50H25V64H15ZM75 50H85V64H75Z', T),
    // Ásia: portal
    'col-asi': p('M4 10C28 24 72 24 96 10L92 30C68 38 32 38 8 30Z', T) + p('M16 44H84V54H16Z', COR.coral) + p('M22 32H36L34 92H20ZM64 32H78L80 92H66Z', COR.coral) + p('M44 34H56V46H44Z', COR.manga) + p('M17 84H37V94H17ZM63 84H83V94H63Z', T),
    // África: leão
    'col-afr': p('M50 4L63 12L78 10L82 25L95 34L89 49L96 64L83 72L81 87L65 86L50 96L35 86L19 87L17 72L4 64L11 49L5 34L18 25L22 10L37 12Z', '#d9601a') + b(28, 28, 10, COR.manga) + b(72, 28, 10, COR.manga) + b(50, 52, 31, COR.manga) + b(38, 46, 5.5, T) + b(62, 46, 5.5, T) + p('M41 58H59L50 68Z', T) + l('M50 68V72M38 74Q44 80 50 72Q56 80 62 74', 5),
    // Oceania: coala
    'col-oce': b(20, 30, 18, '#7f8da3') + b(80, 30, 18, '#7f8da3') + b(20, 30, 9, COR.rosa) + b(80, 30, 9, COR.rosa) + p('M50 16C76 16 88 36 88 56C88 78 72 92 50 92C28 92 12 78 12 56C12 36 24 16 50 16Z', '#a7b4c4') + b(32, 48, 5.5, T) + b(68, 48, 5.5, T) + p('M50 46C59 46 62 56 61 64C60 74 55 77 50 77C45 77 40 74 39 64C38 56 41 46 50 46Z', T) + l('M46 54V58', 4, '#ffffff'),
    // Capitais: prédios
    'col-cap': p('M6 44H32V92H6Z', COR.coral) + p('M30 14H62V92H30Z', COR.azul) + p('M42 4H50V16H42Z', T) + p('M60 34H94V92H60Z', COR.manga) + p('M37 24H45V34H37ZM48 24H56V34H48ZM37 42H45V52H37ZM48 42H56V52H48ZM37 60H45V70H37ZM48 60H56V70H48Z', COR.creme) + p('M12 54H26V62H12ZM12 70H26V78H12Z', COR.creme) + p('M68 44H86V52H68ZM68 62H86V70H68Z', T),
    // Frutas: abacaxi
    'col-fru': p('M50 36L30 30L36 24L20 8L40 16L42 4L50 14L60 2L60 16L80 8L66 24L72 30Z', COR.verde) + p('M50 30C70 30 78 46 78 62C78 82 66 96 50 96C34 96 22 82 22 62C22 46 30 30 50 30Z', COR.manga) + l('M28 48L66 90M42 36L76 72M72 48L34 90M58 36L24 72', 4.5, '#b96a0c'),
    // Lendas do futebol: bola
    'col-len': b(50, 50, 43, '#ffffff') + p('M50 32L68 45L61 66H39L32 45Z', T) + p('M40 8H60L50 20ZM92 38V60L80 48ZM72 88L54 92L64 78ZM28 88L46 92L36 78ZM8 38V60L20 48Z', T) + l('M50 32V20M68 45L80 48M61 66L68 80M39 66L32 80M32 45L20 48', 5) + l('M50 7A43 43 0 1 1 49.9 7Z', 6),
    // Clubes: escudo com estrela
    'col-clu': p('M10 10H90V44C90 70 74 86 50 96C26 86 10 70 10 44Z', COR.roxo) + p('M50 10H90V44C90 70 74 86 50 96Z', '#8a55c4') + p('M50 22L58 41L78 42L63 55L68 75L50 64L32 75L37 55L22 42L42 41Z', COR.manga),
    // Animais em extinção: pata com coração
    'col-ani': p('M50 46C68 46 86 68 82 82C78 96 62 88 50 88C38 88 22 96 18 82C14 68 32 46 50 46Z', '#8a5a2b') + b(16, 43, 11, '#8a5a2b') + b(36, 21, 12, '#8a5a2b') + b(64, 21, 12, '#8a5a2b') + b(84, 43, 11, '#8a5a2b') + p('M50 82C30 70 34 56 43 56C47 56 49 59 50 61C51 59 53 56 57 56C66 56 70 70 50 82Z', COR.coral),
    // Legumes e hortaliças: cenoura
    'col-leg': p('M68 32C58 18 62 8 70 4C76 12 76 22 72 30ZM70 32C76 16 88 14 96 18C92 28 84 34 74 34ZM66 30C52 20 42 24 38 30C46 36 56 36 66 34Z', COR.verde) + p('M58 26C70 22 80 34 76 44C62 66 34 88 8 94C12 68 36 38 58 26Z', '#ff7a1a') + l('M44 44L56 52M30 62L40 68M62 34L70 40', 5, '#c4510a'),
    // Comidas típicas: panela fumegando
    'col-com': lb('M36 30C28 22 44 16 36 6M52 30C44 22 60 16 52 6M68 30C60 22 76 16 68 6', 7, COR.azul) + p('M12 48H88V62C88 82 72 92 50 92C28 92 12 82 12 62Z', COR.coral) + p('M6 38H94V50H6Z', '#b93323') + p('M2 54H14V66H2ZM86 54H98V66H86Z', T) + b(37, 66, 4.5, T) + b(63, 66, 4.5, T) + l('M42 75Q50 81 58 75', 4.5),
    // Tabela periódica: átomo
    'col-ele': lb('M50 8C64 8 72 30 72 50C72 70 64 92 50 92C36 92 28 70 28 50C28 30 36 8 50 8Z', 7, COR.azul) + '<g transform="rotate(60 50 50)">' + lb('M50 8C64 8 72 30 72 50C72 70 64 92 50 92C36 92 28 70 28 50C28 30 36 8 50 8Z', 7, COR.roxo) + '</g><g transform="rotate(-60 50 50)">' + lb('M50 8C64 8 72 30 72 50C72 70 64 92 50 92C36 92 28 70 28 50C28 30 36 8 50 8Z', 7, '#1f8fc4') + '</g>' + b(50, 50, 15, COR.coral) + b(45, 45, 4, '#ffffff'),

    // ───── raridades: cada uma com uma forma ─────
    'rar-comum': b(50, 50, 42, COR.azul) + b(50, 50, 28, COR.ceu) + p('M50 30L56 44L70 45L59 54L63 69L50 61L37 69L41 54L30 45L44 44Z', COR.creme),
    'rar-brilho': p('M42 6C46 36 54 44 80 50C54 56 46 64 42 94C38 64 30 56 4 50C30 44 38 36 42 6Z', COR.manga) + p('M78 4C80 16 84 20 96 22C84 24 80 28 78 40C76 28 72 24 60 22C72 20 76 16 78 4ZM80 64C82 74 86 78 96 80C86 82 82 86 80 96C78 86 74 82 64 80C74 78 78 74 80 64Z', '#1f8fc4'),
    'rar-roxa': p('M26 10H74L96 38L50 94L4 38Z', COR.roxo) + p('M26 10L36 38H4ZM74 10L64 38H96Z', '#a87ad8') + p('M36 38H64L50 94Z', '#8a55c4') + p('M26 10H74L64 38H36Z', '#c9a6ee'),
    'rar-bronze': p('M22 4H44L56 36L36 44ZM78 4H56L44 36L64 44Z', COR.coral) + b(50, 64, 31, '#8f4a1c') + b(50, 64, 21, '#d08443') + p('M50 49L54 59L65 60L57 67L59 78L50 72L41 78L43 67L35 60L46 59Z', '#5a2c0e'),
    'rar-prata': p('M50 2L63 33L97 35L71 58L80 93L50 74L20 93L29 58L3 35L37 33Z', '#77879e') + p('M50 22L57 41L77 43L62 55L67 75L50 64L33 75L38 55L23 43L43 41Z', '#dfe8f2'),
    'rar-ouro': p('M10 72L4 24L30 44L50 10L70 44L96 24L90 72Z', COR.manga) + p('M10 68H90V90H10Z', '#c97a06') + b(50, 52, 9, COR.coral) + b(28, 79, 5, COR.creme) + b(50, 79, 5, COR.creme) + b(72, 79, 5, COR.creme) + b(6, 22, 6, COR.coral) + b(94, 22, 6, COR.coral) + b(50, 10, 7, COR.coral)
  };
  function desenho(n) {
    var svg = NOVOS[n] ? ARTE.adesivo(NOVOS[n]) : ARTE.fig(n);
    return url(svg.replace('class="ad" ', ''));
  }
  var NOMES = Object.keys(NOVOS).concat(['balao', 'lupa', 'bandeira', 'mapa', 'predio', 'globo', 'cartas', 'corda', 'dado', 'relogio', 'certo', 'errado', 'mudo', 'celular', 'camera', 'coroa', 'medalha1', 'medalha2', 'medalha3']);
  NOMES.forEach(function (n) { css += '.kp-i-' + n + '{background-image:' + desenho(n) + '}'; });

  var st = document.createElement('style');
  st.id = 'kp-arte';
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);

  function ic(nome) { return '<i class="kp-i kp-i-' + nome + '" aria-hidden="true"></i>'; }
  // título com letras recortadas; o leitor de tela continua lendo o texto
  function titulo(el, texto, icone) { if (el) el.innerHTML = ARTE.letras(texto, 'creme', true) + (icone ? ' ' + ic(icone) : ''); }
  window.DG_KP = { ic: ic, titulo: titulo, novos: Object.keys(NOVOS) };

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-kp-letras]').forEach(function (el) { el.innerHTML = ARTE.letras(el.textContent, 'petroleo', true); });
    titulo(document.querySelector('#level-up-modal h2'), 'Level up!', 'foguete');
    titulo(document.querySelector('#achievement-modal h2'), 'Conquista!', 'medalha1');
    titulo(document.querySelector('#constructive-feedback-modal h2'), 'Quase lá!');
  });
})();
