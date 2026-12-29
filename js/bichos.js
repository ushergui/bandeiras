/* Bichinhos da sala da TV: adesivos de papel com um buraco para o rosto.
   Sem foto, cada bicho tem a cara dele. Usado na TV (ES5) e no celular. */
(function () {
  'use strict';
  var T = '#1d1a2b';
  function p(d, c) { return '<path d="' + d + '" fill="' + c + '"/>'; }
  function b(x, y, r, c) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'; }
  function l(d, w, c) { return '<path d="' + d + '" fill="none" stroke="' + (c || T) + '" stroke-width="' + (w || 4) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function pontuda(c, d) { return p('M12 50L10 6L48 24ZM88 50L90 6L52 24Z', c) + p('M20 32L18 17L35 25ZM80 32L82 17L65 25Z', d); }
  function redonda(c, d, r) { return b(18, 25, r, c) + b(82, 25, r, c) + b(18, 25, r * 0.52, d) + b(82, 25, r * 0.52, d); }
  // olhos e bocas: combinações diferentes dão personalidade
  var O = {
    vivo: b(38, 52, 5.5, T) + b(62, 52, 5.5, T) + b(40, 50, 1.9, '#ffffff') + b(64, 50, 1.9, '#ffffff'),
    grande: b(37, 51, 10, '#ffffff') + b(63, 51, 10, '#ffffff') + b(39, 53, 5, T) + b(61, 53, 5, T),
    pisca: b(38, 52, 5.5, T) + b(40, 50, 1.9, '#ffffff') + l('M55 53C59 47 66 47 70 53'),
    feliz: l('M30 54C33 46 41 46 44 54M56 54C59 46 67 46 70 54'),
    bravo: l('M29 43L44 48M71 43L56 48') + b(38, 54, 5, T) + b(62, 54, 5, T),
    aperta: l('M31 46L43 52L31 58M69 46L57 52L69 58'),
    sono: l('M30 52H44M56 52H70') + p('M30 52H44C43 60 31 60 30 52ZM56 52H70C69 60 57 60 56 52Z', T)
  };
  var M = {
    sorri: l('M40 68C45 75 55 75 60 68'), ri: p('M36 65H64C63 82 37 82 36 65Z', T) + p('M43 75C47 70 53 70 57 75C53 78 47 78 43 75Z', '#f4523b'),
    lingua: l('M38 67H62') + p('M50 67H60V74C60 81 50 81 50 74Z', '#ff6f91'), dente: p('M36 66H64V76H36Z', '#ffffff') + l('M36 66H64V76H36ZM45 66V76M55 66V76', 2.6),
    oh: '<ellipse cx="50" cy="72" rx="6" ry="7.5" fill="' + T + '"/>', torto: l('M41 71C48 74 56 71 61 65')
  };
  var N = '<ellipse cx="50" cy="61" rx="5.5" ry="4" fill="' + T + '"/>', juba = '';
  for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; juba += b((50 + Math.cos(a) * 38).toFixed(1), (54 + Math.sin(a) * 38).toFixed(1), 13, i % 2 ? '#d9601a' : '#b8460f'); }
  // chapéus de viagem
  var CHAPEU = {
    detetive: p('M16 30C18 8 36 0 50 0C64 0 82 8 84 30L98 36C80 40 20 40 2 36Z', '#b98552') + l('M50 0V34M28 8C34 18 34 26 32 35M72 8C66 18 66 26 68 35', 2.6, '#8a5c32') + p('M17 27C36 33 64 33 83 27V34C64 39 36 39 17 34Z', '#f4523b'),
    boina: p('M10 30C6 8 34 0 56 4C82 6 96 20 90 30C66 36 34 36 10 30Z', '#f4523b') + l('M52 4L56 -4', 5, '#f4523b'),
    explorador: p('M22 30C22 2 78 2 78 30Z', '#e6cf9c') + p('M4 30H96C94 40 6 40 4 30Z', '#cdb27a') + p('M22 23H78V30H22Z', '#1f9d63'),
    capitao: p('M12 24C10 6 36 -2 50 -2C64 -2 90 6 88 24Z', '#fff8e7') + p('M16 22H84V32H16Z', '#2b59c3') + p('M16 32C36 42 64 42 84 32C78 26 22 26 16 32Z', T) + b(50, 15, 6, '#ffb52e'),
    palha: p('M28 26C28 4 72 4 72 26Z', '#ffd36b') + p('M4 28C30 18 70 18 96 28C80 38 20 38 4 28Z', '#ffd36b') + p('M28 19H72V26H28Z', '#2b59c3'),
    festa: p('M50 -14L70 28C58 34 42 34 30 28Z', '#ff8fb1') + p('M41 6L62 11L65 18L37 14Z', '#ffb52e') + b(50, -13, 6, '#74cdf0'),
    piloto: p('M10 40C6 6 32 0 50 0C68 0 94 6 90 40C80 26 20 26 10 40Z', '#8a5c32') + b(34, 20, 12, '#cdb27a') + b(66, 20, 12, '#cdb27a') + b(34, 20, 8, '#74cdf0') + b(66, 20, 8, '#74cdf0'),
    laco: p('M50 16L26 4V30ZM50 16L74 4V30Z', '#f4523b') + b(50, 17, 6.5, '#ffb52e')
  };
  var B = {
    raposa: { cor: '#ff7a2f', pele: '#fff1dc', atras: pontuda('#ff7a2f', '#7c2d12'), chapeu: 'detetive', cara: O.pisca + N + M.torto },
    panda: { cor: '#f8fafc', pele: '#ffffff', atras: redonda(T, '#59536e', 15), chapeu: 'boina', cara: '<ellipse cx="37" cy="53" rx="10" ry="12" fill="' + T + '"/><ellipse cx="63" cy="53" rx="10" ry="12" fill="' + T + '"/>' + b(39, 52, 4.5, '#ffffff') + b(61, 52, 4.5, '#ffffff') + N + M.sorri },
    sapo: { cor: '#35b34a', pele: '#c9f2a5', atras: b(24, 20, 16, '#35b34a') + b(76, 20, 16, '#35b34a') + b(24, 18, 10, '#ffffff') + b(76, 18, 10, '#ffffff') + b(26, 19, 5, T) + b(74, 19, 5, T), cara: l('M44 56V58M56 56V58') + p('M30 64H70C68 84 32 84 30 64Z', T) + p('M50 72H62V84C62 92 50 92 50 84Z', '#ff6f91') },
    leao: { cor: '#ffc23d', pele: '#fff0c2', atras: juba, chapeu: '', cara: O.bravo + N + M.dente },
    gato: { cor: '#74808f', pele: '#e6ebf1', atras: pontuda('#74808f', '#ff8fb1'), chapeu: 'capitao', cara: O.aperta + N + M.sorri + l('M24 60H31M24 66L31 65M76 60H69M76 66L69 65', 2.4) },
    coelho: { cor: '#ff9dbb', pele: '#fff0f5', atras: '<g transform="rotate(-12 32 20)"><ellipse cx="32" cy="14" rx="12" ry="28" fill="#ff9dbb"/><ellipse cx="32" cy="14" rx="5.5" ry="19" fill="#ffe0ea"/></g><g transform="rotate(12 68 20)"><ellipse cx="68" cy="14" rx="12" ry="28" fill="#ff9dbb"/><ellipse cx="68" cy="14" rx="5.5" ry="19" fill="#ffe0ea"/></g>', cara: O.vivo + p('M45 59H55L50 64Z', '#e63b6f') + M.lingua },
    unicornio: { cor: '#d9ccff', pele: '#faf6ff', atras: pontuda('#d9ccff', '#ff8fb1') + p('M50 -12L40 26H60Z', '#ffb52e') + l('M44 14L56 8M42 23L58 16', 3, '#e58f12'), frente: p('M50 14C28 10 10 28 9 56C20 38 30 28 52 28Z', '#ff6f91') + p('M50 14C70 12 84 22 88 36C74 28 62 26 50 28Z', '#74cdf0'), cara: O.feliz + M.ri },
    urso: { cor: '#96562a', pele: '#ffe3bd', atras: redonda('#96562a', '#e0a568', 16), chapeu: 'explorador', cara: O.sono + N + M.sorri },
    macaco: { cor: '#7c4a21', pele: '#ffd9a8', atras: b(7, 55, 13, '#7c4a21') + b(93, 55, 13, '#7c4a21') + b(7, 55, 7, '#ffd9a8') + b(93, 55, 7, '#ffd9a8'), chapeu: 'festa', cara: O.grande + l('M47 62V63M53 62V63') + M.ri },
    pinguim: { cor: '#23406e', pele: '#ffffff', atras: '', chapeu: 'piloto', cara: O.vivo + p('M40 60H60L50 72Z', '#ff9b1f') + b(31, 64, 4.5, '#ff8fb1') + b(69, 64, 4.5, '#ff8fb1') },
    tucano: { cor: T, pele: '#fff8e7', atras: p('M44 16L38 -2L50 8L58 -4L58 16Z', T), cara: b(36, 48, 9, '#74cdf0') + b(64, 48, 9, '#74cdf0') + b(36, 48, 4.5, T) + b(64, 48, 4.5, T) + p('M32 60C40 52 60 52 68 60C70 78 60 90 50 92C40 90 30 78 32 60Z', '#ff9b1f') + p('M42 82C46 78 54 78 58 82C56 88 53 91 50 92C47 91 44 88 42 82Z', T) + l('M34 65C44 69 56 69 66 65', 3) },
    capivara: { cor: '#b07a45', pele: '#d9a56b', atras: b(20, 22, 10, '#8a5c32') + b(80, 22, 10, '#8a5c32'), chapeu: 'palha', cara: l('M31 50H43M57 50H69', 5) + '<rect x="33" y="56" width="34" height="24" rx="11" fill="#8a5c32"/>' + b(43, 63, 3, T) + b(57, 63, 3, T) + l('M50 68V72M42 74C47 77 53 77 58 74', 3.2) }
  };
  var LISTA = Object.keys(B), n = 0;
  function fotoOk(f) { return typeof f === 'string' && f.length < 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(f); }
  function svg(tipo, foto) {
    var x = B[LISTA.indexOf(tipo) >= 0 ? tipo : LISTA[0]], id = 'bicho' + (++n), rosto;
    var corpo = x.atras + b(50, 56, 40, x.cor), topo = (x.frente || '') + (x.chapeu ? CHAPEU[x.chapeu] : ''), mudo = function (s, c) { return s.replace(/(fill|stroke)="#[0-9a-f]+"/gi, '$1="' + c + '"'); };
    if (fotoOk(foto)) rosto = '<clipPath id="' + id + '"><circle cx="50" cy="59" r="30"/></clipPath><image x="20" y="29" width="60" height="60" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')" xlink:href="' + foto + '"/>';
    else rosto = b(50, 59, 30, x.pele) + x.cara;
    return '<svg class="bicho" viewBox="-10 -24 120 130" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true">' +
      '<g transform="translate(1 4)" opacity=".28" stroke="#000" stroke-width="9" stroke-linejoin="round">' + mudo(corpo + topo, '#000') + '</g>' +
      '<g stroke="#fff" stroke-width="10" stroke-linejoin="round">' + mudo(corpo + topo, '#fff') + '</g>' + corpo + rosto + topo + '</svg>';
  }
  function padrao(texto) { var s = 0; texto = String(texto); for (var i = 0; i < texto.length; i++) s += texto.charCodeAt(i); return LISTA[s % LISTA.length]; }
  // as reações são os desenhos e0…e7 de js/arte.js
  window.DG_BICHOS = { lista: LISTA, svg: svg, padrao: padrao, fotoOk: fotoOk, EMOTES: ['risada', 'fogo', 'susto', 'palmas', 'estilo', 'choro', 'coração', 'fantasma'] };
})();
