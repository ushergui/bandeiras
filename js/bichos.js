/* Bichinhos da sala da TV: uma "touca" de bicho com um buraco para o rosto.
   Sem foto, o bicho tem a carinha dele. Usado na TV (ES5) e no celular. */
(function () {
  'use strict';
  function pontuda(cor, dentro) {
    return '<path d="M14 44 L16 6 L46 24Z M86 44 L84 6 L54 24Z" fill="' + cor + '"/><path d="M20 32 L21 15 L36 25Z M80 32 L79 15 L64 25Z" fill="' + dentro + '"/>';
  }
  function redonda(cor, dentro, r) {
    return '<circle cx="20" cy="24" r="' + r + '" fill="' + cor + '"/><circle cx="80" cy="24" r="' + r + '" fill="' + cor + '"/><circle cx="20" cy="24" r="' + r * 0.55 + '" fill="' + dentro + '"/><circle cx="80" cy="24" r="' + r * 0.55 + '" fill="' + dentro + '"/>';
  }
  var juba = '';
  for (var i = 0; i < 14; i++) {
    var a = i / 14 * Math.PI * 2;
    juba += '<circle cx="' + (50 + Math.cos(a) * 37).toFixed(1) + '" cy="' + (54 + Math.sin(a) * 37).toFixed(1) + '" r="11" fill="#b45309"/>';
  }
  var NARIZ = '<ellipse cx="50" cy="61" rx="4.5" ry="3.2" fill="#3b2314"/>';
  var BIGODE = '<path d="M27 60H37M27 66L37 64M73 60H63M73 66L63 64" stroke="#475569" stroke-width="1.6"/>';
  // atras = orelhas; frente = por cima da cabeça; cara = detalhes do rosto sem foto
  var B = {
    raposa: { cor: '#f97316', pele: '#fff1e0', atras: pontuda('#f97316', '#7c2d12'), cara: NARIZ },
    panda: { cor: '#f8fafc', pele: '#ffffff', atras: redonda('#1f2937', '#475569', 14), cara: '<ellipse cx="39" cy="53" rx="8" ry="9.5" fill="#1f2937"/><ellipse cx="61" cy="53" rx="8" ry="9.5" fill="#1f2937"/>' + NARIZ, olho: '#fff' },
    sapo: { cor: '#22c55e', pele: '#bbf7d0', atras: '<circle cx="27" cy="19" r="14" fill="#22c55e"/><circle cx="73" cy="19" r="14" fill="#22c55e"/>', frente: '<circle cx="27" cy="17" r="8" fill="#fff"/><circle cx="73" cy="17" r="8" fill="#fff"/><circle cx="28" cy="18" r="4" fill="#0f172a"/><circle cx="72" cy="18" r="4" fill="#0f172a"/>', cara: '' },
    leao: { cor: '#fbbf24', pele: '#fef3c7', atras: juba, cara: NARIZ + BIGODE },
    gato: { cor: '#64748b', pele: '#e2e8f0', atras: pontuda('#64748b', '#f9a8d4'), frente: '<path d="M50 15V27M40 17L42 27M60 17L58 27" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>', cara: '<ellipse cx="50" cy="61" rx="3.5" ry="2.6" fill="#ec4899"/>' + BIGODE },
    coelho: { cor: '#f9a8d4', pele: '#fdf2f8', atras: '<ellipse cx="32" cy="20" rx="10" ry="22" fill="#f9a8d4" transform="rotate(-10 32 20)"/><ellipse cx="68" cy="20" rx="10" ry="22" fill="#f9a8d4" transform="rotate(10 68 20)"/><ellipse cx="32" cy="20" rx="4.5" ry="15" fill="#fce7f3" transform="rotate(-10 32 20)"/><ellipse cx="68" cy="20" rx="4.5" ry="15" fill="#fce7f3" transform="rotate(10 68 20)"/>', cara: '<ellipse cx="50" cy="61" rx="3.5" ry="2.6" fill="#ec4899"/><path d="M47 72h6v6h-6z" fill="#fff" stroke="#cbd5e1"/>' },
    unicornio: { cor: '#ddd6fe', pele: '#faf5ff', atras: '<path d="M50 -1L43 26H57Z" fill="#fbbf24"/><path d="M45.5 17L55 12M44 24L56 19" stroke="#b45309" stroke-width="2"/>' + pontuda('#ddd6fe', '#f9a8d4'), frente: '<path d="M50 15C32 12 14 26 11 50C20 36 30 28 50 27Z" fill="#f472b6"/><path d="M50 15C66 13 78 20 84 32C72 26 62 25 50 27Z" fill="#60a5fa"/>', cara: '' },
    urso: { cor: '#92400e', pele: '#fde6c8', atras: redonda('#92400e', '#d6a36b', 15), cara: NARIZ },
    macaco: { cor: '#7c4a21', pele: '#f5d0a9', atras: '<circle cx="9" cy="54" r="11" fill="#7c4a21"/><circle cx="91" cy="54" r="11" fill="#7c4a21"/><circle cx="9" cy="54" r="6" fill="#f5d0a9"/><circle cx="91" cy="54" r="6" fill="#f5d0a9"/>', cara: '<path d="M47 60v2M53 60v2" stroke="#3b2314" stroke-width="2.4" stroke-linecap="round"/>' },
    pinguim: { cor: '#1e3a5f', pele: '#ffffff', atras: '<path d="M50 4C46 8 44 12 45 18H55C56 12 54 8 50 4Z" fill="#fbbf24"/>', cara: '<path d="M43 59H57L50 68Z" fill="#f59e0b"/>', semBoca: true }
  };
  var LISTA = Object.keys(B), n = 0;
  function fotoOk(f) { return typeof f === 'string' && f.length < 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(f); }
  function svg(tipo, foto) {
    var b = B[LISTA.indexOf(tipo) >= 0 ? tipo : LISTA[0]], id = 'bicho' + (++n), olho = b.olho || '#0f172a', rosto;
    if (fotoOk(foto)) {
      rosto = '<clipPath id="' + id + '"><circle cx="50" cy="57" r="29"/></clipPath><image x="21" y="28" width="58" height="58" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')" xlink:href="' + foto + '"/>';
    } else {
      rosto = '<circle cx="50" cy="57" r="29" fill="' + b.pele + '"/>' + b.cara +
        '<circle cx="39" cy="53" r="4" fill="' + olho + '"/><circle cx="61" cy="53" r="4" fill="' + olho + '"/><circle cx="40.4" cy="51.6" r="1.3" fill="' + (b.olho ? '#1f2937' : '#fff') + '"/><circle cx="62.4" cy="51.6" r="1.3" fill="' + (b.olho ? '#1f2937' : '#fff') + '"/>' +
        '<circle cx="30" cy="64" r="4" fill="#fb7185" opacity=".45"/><circle cx="70" cy="64" r="4" fill="#fb7185" opacity=".45"/>' +
        (b.semBoca ? '' : '<path d="M41 67Q50 76 59 67" fill="none" stroke="#3b2314" stroke-width="2.6" stroke-linecap="round"/>');
    }
    return '<svg class="bicho" viewBox="0 -4 100 104" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true">' + b.atras +
      '<circle cx="50" cy="55" r="40" fill="' + b.cor + '"/>' + (b.frente || '') + rosto +
      '<circle cx="50" cy="57" r="29" fill="none" stroke="rgba(15,23,42,.28)" stroke-width="2.5"/></svg>';
  }
  function padrao(texto) { var s = 0; texto = String(texto); for (var i = 0; i < texto.length; i++) s += texto.charCodeAt(i); return LISTA[s % LISTA.length]; }
  window.DG_BICHOS = { lista: LISTA, svg: svg, padrao: padrao, fotoOk: fotoOk, EMOTES: ['😂', '🔥', '😱', '👏', '😎', '😭', '❤️', '👻'] };
})();
