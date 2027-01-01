/* Figuras novas do Adivinha Aí!, no mesmo estilo de adesivo de js/arte.js. ES5. */
(function () {
  'use strict';
  var A = window.DG_ARTE, C = A.COR, T = C.tinta;
  function p(d, cor) { return '<path d="' + d + '" fill="' + cor + '"/>'; }
  function b(x, y, r, cor) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + cor + '"/>'; }
  function l(d, w, cor) { return '<path d="' + d + '" fill="none" stroke="' + (cor || T) + '" stroke-width="' + (w || 5) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  var NOVAS = {
    certo: l('M14 54L40 80L88 22', 20, C.creme),
    errado: l('M20 20L80 80M80 20L20 80', 20, C.creme),
    torta: p('M10 52C6 26 32 8 52 10C78 8 98 30 90 54C86 80 64 92 48 88C24 90 12 72 10 52Z', C.creme) + p('M28 46C26 32 42 24 52 26C68 26 76 38 72 50C70 66 56 72 46 70C34 68 28 58 28 46Z', C.rosa) + b(50, 47, 8, C.coral),
    coroa: p('M10 80L6 28L30 48L50 14L70 48L94 28L90 80Z', C.manga) + b(6, 26, 6, C.coral) + b(50, 13, 6, C.coral) + b(94, 26, 6, C.coral) + p('M10 80H90V90H10Z', C.coral),
    mola: l('M20 92H80M24 78L76 86M76 70L24 78M24 62L76 70M76 54L24 62M24 46L76 54', 7, '#8a8698') + p('M12 30H88V46H12Z', C.coral),
    braco: p('M0 34H58V66H0Z', C.manga) + p('M56 28H80C96 28 98 40 96 50C98 62 94 72 80 72H56Z', '#f3c79b') + l('M70 40H94M70 51H96M70 61H92', 4, '#c98f5c'),
    pipoca: p('M20 40H80L70 94H30Z', C.coral) + p('M38 40H48L46 94H40ZM58 40H68L62 94H54Z', C.creme) + b(28, 32, 12, C.creme) + b(46, 22, 13, C.creme) + b(64, 26, 12, C.creme) + b(76, 36, 9, C.creme),
    raio: p('M58 4L16 56H46L38 96L84 40H54Z', C.manga),
    vezes2: p('M8 20H92V80H8Z', C.manga) + l('M20 38L42 62M42 38L20 62', 8, T) + p('M54 42C54 28 82 28 82 43C82 52 68 58 66 62H82V70H52V62C54 54 72 48 72 42C72 38 64 38 63 43Z', T),
    ev_trocar: p('M10 34C24 8 62 6 80 26L90 18V50H58L69 39C56 26 34 28 26 42Z', C.azul) + p('M90 66C76 92 38 94 20 74L10 82V50H42L31 61C44 74 66 72 74 58Z', C.coral),
    carona: p('M8 62L16 42C18 36 22 34 28 34H64C72 34 78 40 84 50L92 54C95 56 95 60 95 64V74H8Z', C.coral) + p('M26 40H44V52H20ZM50 40H64C68 40 72 46 76 52H50Z', C.ceu) + b(28, 74, 11, T) + b(72, 74, 11, T) + b(28, 74, 4, C.creme) + b(72, 74, 4, C.creme),
    mala: l('M38 30V18H62V30', 7, T) + p('M12 30H88C91 30 93 32 93 35V84C93 87 91 89 88 89H12C9 89 7 87 7 84V35C7 32 9 30 12 30Z', C.kraft) + p('M22 30H32V89H22ZM68 30H78V89H68Z', '#8a5a2b') + p('M41 50C41 41 60 41 60 51C60 57 54 57 54 63H47C47 55 53 55 53 51C53 48 48 48 48 53Z', C.creme) + b(50, 72, 4.5, C.creme),
    vento: l('M8 34H62C76 34 76 14 62 16', 9, C.ceu) + l('M8 52H80C94 52 94 76 78 74', 9, C.creme) + l('M8 70H46C58 70 58 86 46 85', 9, C.ceu) + p('M76 18C90 22 94 32 92 40C84 38 76 30 76 18Z', C.verde),
    ima: p('M14 12H38V54C38 70 62 70 62 54V12H86V54C86 102 14 102 14 54Z', C.coral) + p('M14 12H38V30H14ZM62 12H86V30H62Z', '#dfe6ee') + l('M8 8L2 2M50 16V6M92 8L98 2', 5, C.manga),
    tunel: p('M6 92V56C6 0 94 0 94 56V92Z', C.kraft) + p('M22 92V58C22 20 78 20 78 58V92Z', T) + l('M40 92L48 60M60 92L52 60M38 80H62M44 68H56', 4, '#8a8698'),
    passaporte: p('M20 8H78C82 8 84 10 84 14V86C84 90 82 92 78 92H20Z', C.verde) + p('M20 8H28V92H20Z', '#126b42') + b(56, 40, 17, C.manga) + l('M40 40H72M56 24C46 34 46 46 56 56M56 24C66 34 66 46 56 56', 2.5, C.verde) + p('M40 68H72V74H40Z', C.creme),
    dobro: p('M8 24H58V74H36L20 88L22 74H8Z', C.creme) + p('M42 10H92V60H78L80 74L64 60H42Z', C.manga) + l('M52 26L66 42M66 26L52 42', 6, T) + p('M71 30C72 22 85 22 85 30C85 35 80 37 78 39H86V45H71V40C74 36 79 33 79 30C79 28 76 28 76 31Z', T),
    presente: p('M12 40H88V54H12Z', C.coral) + p('M18 54H82V92H18Z', C.coral) + p('M43 40H57V92H43Z', C.manga) + p('M50 40C30 40 20 30 26 20C34 10 48 24 50 40ZM50 40C70 40 80 30 74 20C66 10 52 24 50 40Z', C.manga)
  };
  var SURPRESA = { carona: 'carona', mala: 'mala', vento: 'vento', ima: 'ima', tunel: 'tunel', passaporte: 'passaporte', dobro: 'dobro', presente: 'presente' };
  function fig(n) { return NOVAS[n] ? A.adesivo(NOVAS[n]) : A.fig(n); }
  var ESPECIAL = { dobro: 'vezes2', rapida: 'raio', troca: 'ev_trocar' };
  // sinais lisos, sem a borda de adesivo
  function sinal(n, cor) { return '<svg viewBox="0 0 100 100" width="100%" height="100%">' + (cor ? NOVAS[n].replace(C.creme, cor) : NOVAS[n]) + '</svg>'; }
  window.ADV_FIG = { sinal: sinal, fig: fig, especial: function (n) { return fig(ESPECIAL[n]); }, surpresa: function (n) { return fig(SURPRESA[n]); } };
})();
