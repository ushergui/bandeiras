/* Entende o nome do país mesmo com erro: sem acento, letra trocada, faltando ou
   escrito como se fala ("suissa", "ejito"). TV e celular usam o mesmo. Só ES5. */
(function () {
  // países de verdade que não estão no jogo principal: valem na Bomba-relógio
  var EXTRAS = [['Armênia', 'am', 'Ásia'], ['Chipre', 'cy', 'Europa'], ['Congo', 'cg', 'África'], ['Vaticano', 'va', 'Europa'], ['Palestina', 'ps', 'Ásia'], ['Taiwan', 'tw', 'Ásia'], ['Kosovo', 'xk', 'Europa']];
  var OUTROS = { nl: 'holanda', cz: 'tchequia,chequia,republica checa,tcheca', us: 'eua,usa,estados unidos da america', gb: 'inglaterra,gra bretanha,escocia,pais de gales', sz: 'essuatini,eswatini', mm: 'birmania,mianmar',
    by: 'belarus,bielorussia', cd: 'congo kinshasa,zaire', cg: 'republica do congo', bh: 'bahrein,bahrain', tl: 'timor', mk: 'macedonia', md: 'moldova', sg: 'cingapura', qa: 'qatar', vn: 'vietnam', bw: 'botswana', ba: 'bosnia', ae: 'emirados,emirados arabes,dubai',
    st: 'sao tome', kn: 'sao cristovao', vc: 'sao vicente', ag: 'antigua', tt: 'trinidad e tobago,trinidad,trindade', cf: 'centro africana', pg: 'papua', sb: 'salomao', mh: 'marshall', kr: 'coreia', sa: 'arabia', ir: 'iran,irao', iq: 'irak', bj: 'benim', mg: 'madagascar',
    ci: 'costa de marfim', do: 'dominicana', ke: 'kenya', zw: 'zimbabwe', va: 'cidade do vaticano,santa se', lv: 'latvia', nz: 'nova zelandia', kz: 'casaquistao', mw: 'malawi', dj: 'djibouti', sr: 'surinam', bs: 'baamas', sc: 'seychelles', mu: 'mauricio,ilhas mauricio', km: 'ilhas comores', cv: 'ilhas de cabo verde', fj: 'ilhas fiji', mv: 'ilhas maldivas' };
  var DOIS = { ru: 'Ásia', tr: 'Europa', kz: 'Europa', ge: 'Europa', az: 'Europa', am: 'Europa', cy: 'Ásia', eg: 'Ásia' }; // ficam entre dois continentes
  function limpa(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    else s = s.replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i').replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c').replace(/ñ/g, 'n');
    return s.replace(/[^a-z]+/g, ' ').replace(/^ | $/g, '').replace(/^(o|a|os|as) (?=...)/, '');
  }
  // como se fala
  function som(s) {
    return s.replace(/ /g, '').replace(/ph/g, 'f').replace(/sch|sh|ch/g, 'x').replace(/th/g, 't').replace(/lh/g, 'li').replace(/nh/g, 'ni').replace(/h/g, '').replace(/w/g, 'v').replace(/y/g, 'i')
      .replace(/sc(?=[ei])/g, 's').replace(/c(?=[ei])/g, 's').replace(/qu|q|c/g, 'k').replace(/g(?=[ei])/g, 'j').replace(/gu(?=[ei])/g, 'g').replace(/z/g, 's').replace(/m(?=[^aeioubp]|$)/g, 'n').replace(/(.)\1+/g, '$1');
  }
  // quantos erros separam as duas palavras; vizinhas trocadas ("acetro") contam um só
  function erros(a, b) {
    var i, j, d = [], c;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function folga(n) { return n < 4 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3; }
  function perto(a, b) { // 99 = longe demais
    var f = folga(Math.min(a.length, b.length)), d;
    if (Math.abs(a.length - b.length) > f) return 99;
    d = erros(a, b); return d > f ? 99 : d;
  }
  var lista = null;
  function todos() {
    if (lista) return lista;
    lista = countries.map(function (c) { return { cod: c.codigo, nome: c.nome, cont: c.continente }; }).concat(EXTRAS.map(function (e) { return { cod: e[1], nome: e[0], cont: e[2], extra: true }; }));
    lista.forEach(function (p) {
      p.cont = /^América/.test(p.cont) ? 'América' : p.cont;
      p.formas = [p.nome].concat((OUTROS[p.cod] || '').split(',')).filter(Boolean).map(function (f) { var l = limpa(f); return { l: l, j: l.replace(/ /g, ''), s: som(l) }; });
    });
    return lista;
  }
  function vale(p, cont) { return p.cont === cont || DOIS[p.cod] === cont; }
  // o país mais parecido com o texto, ou null; no empate, o preferido (do continente e ainda não dito)
  function acha(texto, prefere) {
    var t = limpa(texto), j = t.replace(/ /g, ''), s = som(t), bom = null, melhor = 99;
    if (j.length < 3) return null;
    todos().forEach(function (p) {
      p.formas.forEach(function (f) {
        var d = f.j === j ? -1 : f.s === s ? 0.5 : Math.min(perto(j, f.j), perto(s, f.s) + 0.5);
        if (d < melhor || (d === melhor && d < 99 && prefere && prefere(p) && !prefere(bom))) { melhor = d; bom = p; }
      });
    });
    return bom;
  }
  window.DG_NOMES = { acha: acha, duplo: function (cod) { return !!DOIS[cod]; }, vale: vale, todos: todos, pega: function (cod) { return todos().filter(function (p) { return p.cod === cod; })[0]; } };
})();
