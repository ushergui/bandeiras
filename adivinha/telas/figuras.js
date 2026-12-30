/* Figuras novas do Adivinha Aí!, no mesmo estilo de adesivo de js/arte.js. ES5. */
(function () {
  'use strict';
  var A = window.DG_ARTE, C = A.COR, T = C.tinta;
  function p(d, cor) { return '<path d="' + d + '" fill="' + cor + '"/>'; }
  function b(x, y, r, cor) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + cor + '"/>'; }
  function l(d, w, cor) { return '<path d="' + d + '" fill="none" stroke="' + (cor || T) + '" stroke-width="' + (w || 5) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  var NOVAS = {
    ev_trocar: p('M10 34C24 8 62 6 80 26L90 18V50H58L69 39C56 26 34 28 26 42Z', C.azul) + p('M90 66C76 92 38 94 20 74L10 82V50H42L31 61C44 74 66 72 74 58Z', C.coral),
    ev_voltar: p('M8 50L44 16V34H74C88 34 92 46 92 58V84H70V66H44V84Z', C.coral) + p('M50 46H64V54H50Z', C.creme),
    ev_avancar: p('M92 50L56 16V34H10V66H56V84Z', C.verde) + p('M24 45H36V38H44V45H56V55H44V62H36V55H24Z', C.creme),
    ev_perder: b(50, 54, 38, C.roxo) + l('M28 50C34 56 40 56 46 50M54 50C60 56 66 56 72 50', 5, C.creme) + l('M42 74H58', 5, C.creme) + p('M62 8H88L70 30H90V37H60V31L78 14H62Z', C.manga),
    ev_palpite: p('M8 18H92V68H54L30 90L34 68H8Z', C.manga) + p('M38 34C38 22 66 22 66 35C66 43 56 43 56 50H45C45 40 55 39 55 35C55 31 49 31 49 37Z', T) + b(50, 59, 5.5, T),
    carona: p('M8 62L16 42C18 36 22 34 28 34H64C72 34 78 40 84 50L92 54C95 56 95 60 95 64V74H8Z', C.coral) + p('M26 40H44V52H20ZM50 40H64C68 40 72 46 76 52H50Z', C.ceu) + b(28, 74, 11, T) + b(72, 74, 11, T) + b(28, 74, 4, C.creme) + b(72, 74, 4, C.creme),
    mala: l('M38 30V18H62V30', 7, T) + p('M12 30H88C91 30 93 32 93 35V84C93 87 91 89 88 89H12C9 89 7 87 7 84V35C7 32 9 30 12 30Z', C.kraft) + p('M22 30H32V89H22ZM68 30H78V89H68Z', '#8a5a2b') + p('M41 50C41 41 60 41 60 51C60 57 54 57 54 63H47C47 55 53 55 53 51C53 48 48 48 48 53Z', C.creme) + b(50, 72, 4.5, C.creme),
    vento: l('M8 34H62C76 34 76 14 62 16', 9, C.ceu) + l('M8 52H80C94 52 94 76 78 74', 9, C.creme) + l('M8 70H46C58 70 58 86 46 85', 9, C.ceu) + p('M76 18C90 22 94 32 92 40C84 38 76 30 76 18Z', C.verde),
    ima: p('M14 12H38V54C38 70 62 70 62 54V12H86V54C86 102 14 102 14 54Z', C.coral) + p('M14 12H38V30H14ZM62 12H86V30H62Z', '#dfe6ee') + l('M8 8L2 2M50 16V6M92 8L98 2', 5, C.manga),
    tunel: p('M6 92V56C6 0 94 0 94 56V92Z', C.kraft) + p('M22 92V58C22 20 78 20 78 58V92Z', T) + l('M40 92L48 60M60 92L52 60M38 80H62M44 68H56', 4, '#8a8698'),
    passaporte: p('M20 8H78C82 8 84 10 84 14V86C84 90 82 92 78 92H20Z', C.verde) + p('M20 8H28V92H20Z', '#126b42') + b(56, 40, 17, C.manga) + l('M40 40H72M56 24C46 34 46 46 56 56M56 24C66 34 66 46 56 56', 2.5, C.verde) + p('M40 68H72V74H40Z', C.creme),
    dobro: p('M8 24H58V74H36L20 88L22 74H8Z', C.creme) + p('M42 10H92V60H78L80 74L64 60H42Z', C.manga) + l('M52 26L66 42M66 26L52 42', 6, T) + p('M71 30C72 22 85 22 85 30C85 35 80 37 78 39H86V45H71V40C74 36 79 33 79 30C79 28 76 28 76 31Z', T),
    presente: p('M12 40H88V54H12Z', C.coral) + p('M18 54H82V92H18Z', C.coral) + p('M43 40H57V92H43Z', C.manga) + p('M50 40C30 40 20 30 26 20C34 10 48 24 50 40ZM50 40C70 40 80 30 74 20C66 10 52 24 50 40Z', C.manga),
    zzz: b(50, 50, 40, C.tinta) + p('M32 30H62L44 60H66V68H28V61L48 38H32Z', C.creme)
  };
  var SURPRESA = { palpite: 'lupa', carona: 'carona', mala: 'mala', vento: 'vento', ima: 'ima', tunel: 'tunel', passaporte: 'passaporte', dado: 'dado', dobro: 'dobro', presente: 'presente' };
  function fig(n) { return NOVAS[n] ? A.adesivo(NOVAS[n]) : A.fig(n); }
  window.ADV_FIG = { fig: fig, evento: function (n) { return fig('ev_' + n); }, surpresa: function (n) { return fig(SURPRESA[n]); } };
})();
