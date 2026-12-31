/* O que a TV e o celular têm em comum: pedidos, ligação que não desiste e textos.
   ES5 puro: a TV é uma LG antiga. */
(function () {
  'use strict';
  var BICHOS = window.DG_BICHOS;

  var SURPRESAS = {
    carona: { nome: 'Carona', efeito: 'Anda 3 e leva mais alguém junto.' },
    mala: { nome: 'Mala perdida', efeito: 'Volta 4 casas para procurar.' },
    vento: { nome: 'Vento a favor', efeito: 'Quem está por último anda 5.' },
    ima: { nome: 'Ímã', efeito: 'Puxa a pessoa mais perto para cá.' },
    tunel: { nome: 'Túnel', efeito: 'Vai direto para a próxima saída.' },
    passaporte: { nome: 'Passaporte carimbado', efeito: 'Protege da próxima coisa ruim.' },
    dobro: { nome: 'Pontos em dobro', efeito: 'O próximo acerto vale o dobro.' },
    presente: { nome: 'Presente', efeito: 'Dê 3 casas para outra pessoa.' }
  };
  var ESPECIAIS = {
    dobro: { nome: 'Vale o dobro!', efeito: 'Cada dica vale duas vezes mais.', curto: 'vale o dobro' },
    rapida: { nome: 'Carta relâmpago!', efeito: 'Só 20 segundos para cada dica.', curto: '20 segundos' },
    troca: { nome: 'Troca-troca!', efeito: 'Quem acertar primeiro troca de lugar com alguém à frente.', curto: 'troca de lugar' }
  };
  var FAIXAS = { ate7: 'até 7 anos', '8a10': '8 a 10 anos', '11a15': '11 a 15 anos', '16mais': '16 ou mais' };
  var DURACOES = { rapida: ['Rápida', 'mais ou menos 20 min'], normal: ['Normal', 'mais ou menos 40 min'], longa: ['Longa', 'mais ou menos 60 min'] };
  var IDADES = { todas: ['Todas as idades', 'fáceis e difíceis'], criancada: ['Criançada', 'só as mais fáceis'] };
  var REGRAS = [
    'Cada carta tem 10 dicas, da mais difícil para a mais fácil.',
    'Todo mundo responde ao mesmo tempo, em segredo, no celular.',
    'Acertou cedo? Anda mais: a 1ª dica vale 10 casas; a última, 1.',
    'Passar ou desistir da carta não custa nada. A cada 2 erros, volta 1 casa.',
    'Alguém acertou? Os outros têm uma última chance.'
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (x) { return '&#' + x.charCodeAt(0) + ';'; }); }
  function bicho(j) { return BICHOS.svg(j.bicho || BICHOS.padrao(j.id)); }
  function acha(v, id) {
    var i;
    for (i = 0; v && i < v.jogadores.length; i++) if (v.jogadores[i].id === id) return v.jogadores[i];
    return null;
  }
  function nome(v, id) { var j = acha(v, id); return j ? j.nome : 'alguém'; }
  function surpresa(id) { return SURPRESAS[id]; }
  function idade(v) { return v.cfg.faixas.indexOf('16mais') >= 0 || v.cfg.faixas.indexOf('11a15') >= 0 ? 'todas' : 'criancada'; }

  // armazenamento que não quebra quando o navegador não deixa
  var guarda = {
    le: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    poe: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} },
    tira: function (k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  };

  function posta(rota, corpo, volta) {
    var x = new XMLHttpRequest();
    x.open('POST', '/adivinha/api/' + rota);
    x.timeout = 10000;
    x.onreadystatechange = function () {
      var r = null;
      if (x.readyState !== 4) return;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (volta) volta(x.status, r || {});
    };
    x.send(JSON.stringify(corpo));
  }

  // Ligação com o servidor. O EventSource desiste de vez quando leva um erro e
  // não diz qual foi: aqui ele é religado, e a sala só é dada como perdida com um
  // 404 confirmado (um reinício do servidor não pode fazer a TV criar outra sala).
  function liga(op) {
    var fonte = null, ultimo = 0, parado = false, espera = null, vigia;
    function fecha() { if (fonte) { fonte.onerror = fonte.onmessage = null; fonte.close(); fonte = null; } }
    function para() { parado = true; fecha(); clearTimeout(espera); clearInterval(vigia); }
    function depois() { clearTimeout(espera); espera = setTimeout(confere, 2000); }
    function confere() {
      if (parado) return;
      posta('acao', { codigo: op.codigo, segredo: op.segredo, tipo: 'eco' }, function (status) {
        if (parado) return;
        if (status === 404) { para(); op.perdida(); }
        else if (status === 400 || status === 409 || status === 200) abre();
        else depois();
      });
    }
    function abre() {
      if (parado) return;
      fecha();
      ultimo = Date.now();
      fonte = new window.EventSource('/adivinha/api/eventos?codigo=' + encodeURIComponent(op.codigo) + '&segredo=' + encodeURIComponent(op.segredo));
      fonte.onmessage = function (ev) {
        var m;
        ultimo = Date.now(); op.ligado(true);
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        op.estado(m.v, m.avisos || []);
      };
      fonte.addEventListener('vivo', function () { ultimo = Date.now(); op.ligado(true); });
      if (op.emote) fonte.addEventListener('emote', function (ev) {
        var m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        op.emote(m.quem, m.e);
      });
      fonte.addEventListener('trocada', function () { para(); op.trocada(); });
      fonte.onerror = function () {
        op.ligado(false);
        if (fonte && fonte.readyState === 2) { fecha(); depois(); }
      };
    }
    vigia = setInterval(function () { if (!parado && fonte && Date.now() - ultimo > 40000) { op.ligado(false); abre(); } }, 5000);
    document.addEventListener('visibilitychange', function () {
      if (!parado && !document.hidden && (!fonte || fonte.readyState !== 1 || Date.now() - ultimo > 20000)) abre();
    });
    abre();
    return { para: para };
  }

  var conta = 0;
  function pedido() { return (++conta).toString(36) + '-' + Math.floor(Math.random() * 1e12).toString(36); }

  window.ADV = { surpresa: surpresa, idade: idade, SURPRESAS: SURPRESAS, ESPECIAIS: ESPECIAIS, IDADES: IDADES, FAIXAS: FAIXAS, DURACOES: DURACOES, REGRAS: REGRAS, esc: esc, bicho: bicho, acha: acha, nome: nome, guarda: guarda, posta: posta, liga: liga, pedido: pedido };
})();
