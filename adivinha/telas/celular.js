/* Celular do Adivinha Aí!. A tela só mostra o que o servidor manda e pede. */
(function () {
  'use strict';
  var ADV = window.ADV, A = window.DG_ARTE, BICHOS = window.DG_BICHOS, FIG = window.ADV_FIG;
  var esc = ADV.esc, nome = ADV.nome, guarda = ADV.guarda;

  function $(id) { return document.getElementById(id); }
  function param(n) { var m = new RegExp('[?&]' + n + '=([^&#]*)').exec(location.search); return m ? decodeURIComponent(m[1]) : ''; }
  // ?vaga=2 permite outra pessoa no mesmo navegador (para testar no computador)
  var VAGA = param('vaga').replace(/\W/g, '').slice(0, 4);
  function chave(k) { return 'adv_' + k + VAGA; }

  var codigo = '', segredo = '', eu = null, v = null, chegou = 0, ligacao = null;
  var modo = 'entrar', erro = '', trocou = 0, ultimoHtml = {};
  var meuBicho = guarda.le(chave('bicho')) || BICHOS.lista[Math.floor(Math.random() * BICHOS.lista.length)];
  var meuNome = guarda.le(chave('nome')) || '';

  function letras(t, soAlta) { return A.letras(t, 'petroleo', soAlta); }
  function figura(n, classe) { return '<i class="adv-fig ' + (classe || '') + '">' + FIG.fig(n) + '</i>'; }
  function cara(j, classe) { return '<i class="adv-cara ' + (classe || '') + '">' + ADV.bicho(j) + '</i>'; }
  function botao(acao, texto, cor, extra) { return '<button type="button" class="adv-bt botao-' + (cor || 'creme') + (extra ? ' ' + extra : '') + '" data-a="' + acao + '">' + texto + '</button>'; }
  function resta() { return v && v.restante != null ? Math.max(0, v.restante - (Date.now() - chegou)) : null; }

  function poe(id, html) {
    var novo;
    if (ultimoHtml[id] === html) return false;
    ultimoHtml[id] = html;
    novo = document.createElement('div');
    novo.innerHTML = html;
    molda($(id), novo);
    return true;
  }

  // Acerta a tela sem trocar o que continua nela: um botão que some e volta
  // entre o dedo encostar e soltar engole o toque.
  function marca(n) {
    if (n.nodeType !== 1) return '#' + n.nodeType;
    return n.getAttribute('data-a') ? 'a:' + n.getAttribute('data-a') + ':' + n.getAttribute('data-v') : n.id ? 'i:' + n.id : n.tagName;
  }
  // botão recém-aparecido: por um instante não aceita toque
  function estreia(n) {
    var agora = Date.now();
    if (n.nodeType !== 1) return;
    if (n.getAttribute('data-a')) n.__desde = agora;
    [].forEach.call(n.querySelectorAll('[data-a]'), function (b) { b.__desde = agora; });
  }
  function molda(velho, novo) {
    var querem = [].slice.call(novo.childNodes), i, k, q, tem, m;
    for (i = 0; i < querem.length; i++) {
      q = querem[i]; k = marca(q); tem = velho.childNodes[i];
      if (!tem || marca(tem) !== k) {
        tem = null;
        if (k.charAt(1) === ':') for (m = i + 1; m < velho.childNodes.length; m++) if (marca(velho.childNodes[m]) === k) { tem = velho.childNodes[m]; break; }
        if (!tem) { estreia(q); velho.insertBefore(q, velho.childNodes[i] || null); continue; }
        velho.insertBefore(tem, velho.childNodes[i]);
      }
      if (tem.nodeType !== 1) { if (tem.nodeValue !== q.nodeValue) tem.nodeValue = q.nodeValue; continue; }
      for (m = tem.attributes.length - 1; m >= 0; m--) if (!q.hasAttribute(tem.attributes[m].name)) tem.removeAttribute(tem.attributes[m].name);
      for (m = 0; m < q.attributes.length; m++) if (tem.getAttribute(q.attributes[m].name) !== q.attributes[m].value) tem.setAttribute(q.attributes[m].name, q.attributes[m].value);
      // o desenho (svg) só muda por inteiro
      if (tem.tagName === 'I' || tem.tagName === 'svg') { if (tem.innerHTML !== q.innerHTML) tem.innerHTML = q.innerHTML; } else molda(tem, q);
    }
    while (velho.childNodes.length > querem.length) velho.removeChild(velho.lastChild);
  }

  // ───────── entrar ─────────
  function telaEntrar() {
    var bichos = BICHOS.lista.map(function (b) {
      return '<button type="button" class="adv-bicho' + (b === meuBicho ? ' adv-sel' : '') + '" data-a="bicho" data-v="' + b + '" aria-label="' + b + '">' + BICHOS.svg(b) + '</button>';
    }).join('');
    return '<h1 class="adv-titulo">' + letras('Adivinha Aí!') + '</h1>' +
      '<form class="adv-papel bloco-creme" id="adv-form">' +
      '<label class="adv-rotulo" for="adv-codigo">Código na TV</label>' +
      '<input id="adv-codigo" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD">' +
      '<label class="adv-rotulo" for="adv-nome">Seu nome</label>' +
      '<input id="adv-nome" maxlength="16" autocomplete="off" placeholder="Como te chamam?">' +
      '<div class="adv-bichos">' + bichos + '</div>' +
      '<p class="adv-erro" id="adv-erro" role="alert"></p>' +
      '<button type="submit" class="adv-bt botao-coral">Entrar</button>' +
      '</form>';
  }
  function mostraErro() { if ($('adv-erro')) $('adv-erro').textContent = erro; }
  function pintaEntrar() {
    var novo = !$('adv-form');
    ultimoHtml = {};
    poe('adv-topo', ''); poe('adv-pe', '');
    if (novo) {
      $('adv-tela').innerHTML = telaEntrar();
      $('adv-codigo').value = (param('s') || codigo).toUpperCase().slice(0, 4);
      $('adv-nome').value = meuNome;
      $('adv-form').onsubmit = entrar;
    }
    mostraErro();
  }
  var ERROS = { sala: 'Não achei essa sala. Confira o código na TV.', sala_cheia: 'A sala está cheia.', nome: 'Escreva o seu nome.', devagar: 'Calma! Espere um pouquinho e tente de novo.', indisponivel: 'O jogo não está disponível agora.' };
  var entrando = false;
  function entrar(ev) {
    if (ev) ev.preventDefault();
    var c = $('adv-codigo').value.replace(/[^a-z]/gi, '').toUpperCase(), n = $('adv-nome').value.replace(/^\s+|\s+$/g, '');
    if (entrando) return;
    if (c.length !== 4) { erro = 'O código tem 4 letras.'; mostraErro(); return; }
    if (!n) { erro = ERROS.nome; mostraErro(); return; }
    meuNome = n; guarda.poe(chave('nome'), n); guarda.poe(chave('bicho'), meuBicho);
    entrando = true;
    ADV.posta('entrar', { codigo: c, nome: n, bicho: meuBicho, segredo: guarda.le(chave('seg_' + c)) || undefined, antigo: guarda.le(chave('ex_' + c)) || undefined }, function (status, r) {
      entrando = false;
      if (!r.segredo) { erro = ERROS[r.erro] || 'Não deu para entrar. Tente de novo.'; mostraErro(); return; }
      guarda.poe(chave('seg_' + c), r.segredo); guarda.poe(chave('ultima'), c); guarda.tira(chave('ex_' + c));
      endereco(c);
      comecaLigacao(c, r.segredo);
    });
  }

  // o endereço acompanha a sala: recarregar não volta para um código antigo
  function endereco(c) {
    var q = [];
    if (c) q.push('s=' + c);
    if (VAGA) q.push('vaga=' + VAGA);
    try { history.replaceState({ adv: 1 }, '', location.pathname + (q.length ? '?' + q.join('&') : '')); } catch (e) {}
  }

  function volta(motivo) {
    if (ligacao) ligacao.para();
    ligacao = null; v = null; eu = null; modo = 'entrar';
    erro = motivo || '';
    endereco('');
    fechaJanela();
    $('adv-tela').innerHTML = '';
    pintaEntrar();
  }

  function comecaLigacao(c, s) {
    codigo = c; segredo = s; modo = 'jogo'; erro = '';
    if (ligacao) ligacao.para();
    ligacao = ADV.liga({
      codigo: c, segredo: s,
      estado: recebe,
      ligado: function (ok) { $('adv-rede').className = ok ? 'adv-some' : ''; },
      perdida: function () { guarda.tira(chave('seg_' + c)); guarda.tira(chave('ultima')); volta('Essa sala não existe mais.'); },
      trocada: function () {
        modo = 'outra'; ultimoHtml = {}; fechaJanela();
        poe('adv-topo', ''); poe('adv-pe', '');
        poe('adv-tela', '<div class="adv-meio"><p class="adv-grande">Aberto em outra aba ou aparelho.</p>' + botao('usar-aqui', 'Usar aqui', 'manga') + '</div>');
      }
    });
    poe('adv-tela', '<div class="adv-meio"><p class="adv-grande">Entrando…</p></div>');
  }

  // ───────── jogo ─────────
  function recebe(novo) {
    var antes = v, caixa;
    v = novo; chegou = Date.now(); eu = ADV.acha(v, v.voce);
    if (!eu) return;
    if (!antes || antes.faseId !== v.faseId) {
      if (perguntou) fechaJanela();
      erro = ''; enviado = false; avisaVez();
      trocou = Date.now(); fases++;
      // dica nova, caixa vazia; quem estava com o teclado aberto continua com ele
      caixa = $('adv-palpite');
      if (caixa) caixa.value = '';
      if (v.fase !== 'dica') { if (caixa) caixa.blur(); window.scrollTo(0, 0); }
    }
    pinta();
  }

  // vibra quando chega a hora de fazer alguma coisa
  function possoResponder() { return v.fase === 'dica' && v.meu && v.meu.joga && !v.meu.passou && !v.meu.texto; }
  function avisaVez() {
    var quer = possoResponder() || (v.fase === 'alvo' && v.pendencia && v.pendencia.quem === eu.id);
    if (quer && navigator.vibrate) { try { navigator.vibrate(v.fase === 'alvo' ? [90, 60, 90] : 120); } catch (e) {} }
  }

  function anfitriao() {
    var i;
    for (i = 0; i < v.jogadores.length; i++) if (v.jogadores[i].conectado) return v.jogadores[i].id;
    return '';
  }

  function topo() {
    var casa = v.tabuleiro ? (eu.pos >= v.tabuleiro.fim ? 'na chegada' : 'casa ' + eu.pos + ' de ' + v.tabuleiro.fim) : 'sala ' + v.codigo;
    var marcas = (eu.erros ? '<b class="adv-marca adv-marca-x">1 erro</b>' : '') + (eu.protegido ? '<b class="adv-marca">protegido</b>' : '') + (eu.dobro ? '<b class="adv-marca">dobro</b>' : '');
    return cara(eu) + '<div class="adv-quem"><b>' + esc(eu.nome) + '</b><span>' + casa + '</span>' + marcas + '</div>' +
      '<button type="button" class="adv-sair" data-a="sair">Sair</button>';
  }

  function relogio() { return '<p class="adv-relogio" id="adv-relogio"></p>'; }
  function recado(titulo, texto, fig) {
    return '<div class="adv-meio">' + (fig ? figura(fig, 'adv-fig-g') : '') + '<p class="adv-grande">' + titulo + '</p>' + (texto ? '<p>' + texto + '</p>' : '') + '</div>';
  }
  function telaSala() {
    var chefe = anfitriao() === eu.id, c = v.cfg;
    var gente = v.jogadores.map(function (j) { return '<span class="adv-chip' + (j.conectado ? '' : ' adv-fora') + '">' + cara(j) + esc(j.nome) + '</span>'; }).join('');
    var html = '<div class="adv-sala"><div class="adv-sala-topo"><p class="adv-grande">Você está dentro!</p><button type="button" class="adv-sair" data-a="sair">Sair</button></div><div class="adv-gente">' + gente + '</div>';
    if (chefe) {
      html += '<p class="adv-rotulo">Quem vai jogar?</p><div class="adv-linha">' + Object.keys(ADV.IDADES).map(function (k) {
        var on = ADV.idade(v) === k;
        return botao('idade" aria-pressed="' + on + '" data-v="' + k, '<b>' + ADV.IDADES[k][0] + '</b><small>' + ADV.IDADES[k][1] + '</small>', on ? 'manga' : 'creme', on ? 'adv-sel' : '');
      }).join('') + '</div><p class="adv-rotulo">Duração</p><div class="adv-linha">' + Object.keys(ADV.DURACOES).map(function (k) {
        return botao('duracao" data-v="' + k, '<b>' + ADV.DURACOES[k][0] + '</b><small>' + ADV.DURACOES[k][1].replace('mais ou menos', 'uns') + '</small>', c.duracao === k ? 'manga' : 'creme', c.duracao === k ? 'adv-sel' : '');
      }).join('') + '</div>' + (v.temVoz ? botao('narradora" aria-pressed="' + (c.narradora !== false), 'Narradora: ' + (c.narradora !== false ? 'ligada' : 'desligada'), c.narradora !== false ? 'manga' : 'creme') : '') + botao('comecar', v.jogadores.length < 2 ? 'Esperando mais gente' : 'Começar!', 'coral', v.jogadores.length < 2 ? 'adv-off' : '');
    } else html += '<p>' + esc(nome(v, anfitriao())) + ' escolhe a duração e começa.</p>';
    return html + '<p class="adv-erro">' + esc(erro) + '</p></div>';
  }

  function telaExplica() {
    return '<div class="adv-meio"><p class="adv-grande">Como se joga</p><ol class="adv-regras faixa-creme">' + ADV.REGRAS.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' + botao('pular', 'Pular', 'manga') + '</div>';
  }

  function olhe(titulo, texto) { return '<div class="adv-meio">' + figura('pipoca', 'adv-fig-g') + '<p class="adv-grande">' + titulo + '</p>' + (texto ? '<p>' + texto + '</p>' : '') + '</div>'; }
  function dicas() {
    var c = v.carta;
    return '<ol class="adv-antes">' + c.dicas.slice(0, -1).map(function (t, i) { return '<li><b>' + (i + 1) + '</b> ' + esc(t) + '</li>'; }).reverse().join('') + '</ol>';
  }
  // só conta o resultado depois que as portas da TV abriram
  function telaPortas() {
    var r = v.portas, errou, acertou, depois;
    if (!r || resta() > 1100 + (r.errados.length ? 4000 + 250 * r.errados.length : 0)) return olhe('Olhe na TV!', 'Será que era isso?');
    acertou = r.certos.indexOf(eu.id) >= 0;
    errou = r.errados.some(function (x) { return x.id === eu.id; });
    if (acertou) return olhe('Você acertou!', r.chance ? 'Agora é a última tentativa dos outros. Não conte para ninguém!' : 'Vem aí a resposta.');
    if (!errou && r.passaram.indexOf(eu.id) < 0) return olhe('Olhe na TV!');
    depois = r.acaba ? 'Vem aí a resposta.' : r.chance ? 'Você ainda tem uma última tentativa. Vem aí mais uma dica!' : 'Vem aí a próxima dica.';
    return olhe(errou ? 'Não foi dessa vez!' : r.certos.length > 1 ? r.certos.length + ' pessoas acertaram!' : r.certos.length ? esc(nome(v, r.certos[0])) + ' acertou!' : 'Ninguém acertou', depois);
  }
  function telaDica() {
    var c = v.carta, m = v.meu, faltam = (v.faltam || []).filter(function (id) { return id !== eu.id; });
    var cab = '<div class="adv-cab"><span><b>' + esc(c.tipo) + '</b> · ' + (c.ultima ? 'última tentativa' : 'dica ' + c.k + ' de ' + c.total) + (v.desempate ? '' : ' · vale ' + c.vale) + '</span><b class="adv-relogio" id="adv-relogio"></b></div>';
    var agora = '<div class="adv-agora bloco-creme"><p>' + esc(c.dicas[c.dicas.length - 1]) + '</p></div>';
    if (v.desistiram.indexOf(eu.id) >= 0) return olhe('Você desistiu desta carta', 'Na próxima você volta. Não perde nada!');
    if (!m || !m.joga) return olhe(v.acertaram.indexOf(eu.id) >= 0 ? 'Você já acertou!' : 'Carta final', v.acertaram.indexOf(eu.id) >= 0 ? 'Agora é só assistir. Não conte para ninguém!' : 'Agora é entre os empatados.');
    if (!possoResponder()) return '<div class="adv-responde">' + cab + agora +
      '<div class="adv-meio"><p class="adv-grande">' + (m.passou ? 'Você passou' : 'Seu palpite: ' + esc(m.texto)) + '</p><p>' + (faltam.length ? (faltam.length > 3 ? 'Faltam ' + faltam.length + ' pessoas…' : 'Esperando ' + faltam.map(function (id) { return esc(nome(v, id)); }).join(', ') + '…') : '') + '</p></div></div>';
    return '<div class="adv-responde">' + cab + agora +
      '<input id="adv-palpite" maxlength="60" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" placeholder="O que é?" aria-label="Seu palpite">' +
      '<p class="adv-erro" role="alert">' + esc(erro) + '</p>' +
      '<div class="adv-dois">' + botao('passar', 'Passar', 'creme') + botao('enviar', 'Responder', 'coral') + '</div><button type="button" class="adv-sair adv-desiste" data-a="desistir">Desistir desta carta</button>' + dicas() + '</div>';
  }

  var PERGUNTA = { trocar: 'Trocar de lugar com quem?', carona: 'Quem vai de carona com você?', presente: 'Quem ganha 3 casas?' };
  function telaAlvo() {
    return '<div class="adv-alvo' + (v.pendencia.opcoes.length > 5 ? ' adv-duas' : '') + '"><p class="adv-grande">' + PERGUNTA[v.pendencia.tipo] + '</p>' + relogio() + v.pendencia.opcoes.map(function (id) {
      var j = ADV.acha(v, id);
      return j ? '<button type="button" class="adv-pessoa" data-a="alvo" data-v="' + id + '">' + cara(j) + '<b>' + esc(j.nome) + '</b><span>casa ' + j.pos + '</span></button>' : '';
    }).join('') + '</div>';
  }

  function telaResultado() {
    var ids = Object.keys(v.pontos || {}).filter(function (id) { return ADV.acha(v, id); }), meus = v.pontos && v.pontos[eu.id];
    if (!v.resposta) return olhe('Olhe na TV!');
    return '<div class="adv-meio"><p>A resposta era</p><p class="adv-grande adv-era">' + esc(v.resposta) + '</p>' +
      (meus ? '<p class="adv-pontos">' + (v.desempate ? 'Você acertou!' : 'Você andou +' + meus) + '</p>' : '<p>' + (ids.length ? ids.map(function (id) { return esc(nome(v, id)); }).join(', ') + (ids.length > 1 ? ' acertaram.' : ' acertou.') : v.largada ? 'Todo mundo desistiu. Ninguém anda, ninguém volta!' : 'Ninguém acertou.') + '</p>') + '</div>';
  }

  function telaPodio() {
    var ganhou = v.vencedores.indexOf(eu.id) >= 0;
    return '<div class="adv-meio">' + figura(ganhou ? 'medalha1' : 'chegada', 'adv-fig-g') + '<p class="adv-grande">' +
      (ganhou ? (v.vencedores.length > 1 ? 'Vitória dividida!' : 'Você venceu!') : v.vencedores.map(function (id) { return esc(nome(v, id)); }).join(' e ') + (v.vencedores.length > 1 ? ' venceram!' : ' venceu!')) +
      '</p>' + botao('denovo', 'Jogar de novo', 'manga') + '</div>';
  }

  var PAUSAS = { sozinho: ['Esperando mais gente', 'O jogo volta quando alguém entrar.'], empatados: ['Esperando os finalistas', 'A carta final é só de quem empatou.'] };

  function tela() {
    var f = v.fase, x = v.carta && v.carta.especial;
    if (f === 'sala') return telaSala();
    if (f === 'podio') return telaPodio();
    if (f === 'pausada') return recado(PAUSAS[v.pausa][0], PAUSAS[v.pausa][1], 'relogio');
    if (eu.espera) return olhe('Você entra na próxima carta', 'Começa na casa de quem está em último.');
    if (f === 'explica') return telaExplica();
    if (f === 'tema') return olhe('Carta ' + v.cartas, 'Olhe na TV: a roleta escolhe o tema.');
    if (f === 'dica') return telaDica();
    if (f === 'portas') return telaPortas();
    if (f === 'alvo' && v.pendencia.quem === eu.id) return telaAlvo();
    if (f === 'alvo') return olhe(esc(nome(v, v.pendencia.quem)) + ' está escolhendo alguém');
    return telaResultado();
  }

  // reações: aparecem quando a pessoa não tem nada para responder
  function reacoes() {
    if (possoResponder() || v.fase === 'pausada' || v.fase === 'explica' || (v.fase === 'alvo' && v.pendencia && v.pendencia.quem === eu.id)) return '';
    return '<div class="adv-emotes">' + window.DG_BICHOS.EMOTES.map(function (n, i) { return '<button type="button" data-a="emote" data-v="' + i + '" aria-label="' + n + '">' + window.DG_ARTE.fig('e' + i) + '</button>'; }).join('') + '</div>';
  }
  var ultimoEmote = 0;
  function pinta() {
    if (modo !== 'jogo' || !v || !eu) return;
    poe('adv-topo', v.fase === 'sala' ? '' : topo());
    poe('adv-tela', tela());
    poe('adv-pe', reacoes());
    tique();
  }

  function tique() {
    var r = resta(), e = $('adv-relogio'), s, caixa = $('adv-palpite');
    if (v.fase === 'portas') poe('adv-tela', tela());
    if (!e) return;
    // enquanto a narradora lê, o relógio não corre; já dá para responder
    if (v.fase === 'dica' && r > v.tempo) { e.textContent = 'lendo…'; e.className = 'adv-relogio adv-lendo'; return; }
    s = r == null ? '' : Math.ceil(r / 1000);
    e.textContent = s === '' ? '' : s + ' s';
    e.className = s !== '' && s <= 5 ? 'adv-relogio adv-corre' : 'adv-relogio';
    // acabou o tempo com um palpite escrito: ele vai do jeito que está
    if (s === 0 && caixa && !enviado && possoResponder() && /\S/.test(caixa.value)) enviar();
  }
  setInterval(function () { if (v && modo === 'jogo') tique(); }, 200);

  var enviado = false;
  function enviar() {
    var caixa = $('adv-palpite'), t = caixa ? caixa.value.replace(/\s+/g, ' ').replace(/^ | $/g, '') : '';
    if (enviado || !possoResponder()) return;
    if (!t) { erro = 'Escreva o palpite ou toque em Passar.'; pinta(); if (caixa) caixa.focus(); return; }
    enviado = true;
    pede('palpite', { texto: t });
  }
  document.addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' || ev.keyCode === 13) && ev.target.id === 'adv-palpite') { ev.preventDefault(); enviar(); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) acende(); });

  // tela acesa, quando o navegador deixa (só em https)
  var trava = null;
  function acende() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    navigator.wakeLock.request('screen').then(function (t) { trava = t; }, function () {});
  }

  function pede(tipo, mais) {
    var corpo = { codigo: codigo, segredo: segredo, tipo: tipo, fase: v.faseId, id: ADV.pedido() }, k, fase = v.faseId, tentou = 0;
    for (k in mais) corpo[k] = mais[k];
    function manda() {
      ADV.posta('acao', corpo, function (status, r) {
        if (v && v.faseId === fase && (tipo === 'palpite' || tipo === 'passar' || tipo === 'desistir') && !r.ok) {
          // sem resposta do servidor: manda de novo com o mesmo número, que não vale duas vezes
          if (!r.erro && tentou++ < 4) { setTimeout(manda, 600); return; }
          enviado = false;
        }
        var msg = { precisa_de_duas_pessoas: 'Precisa de pelo menos duas pessoas.', vazio: 'Escreva o palpite com letras.', devagar: 'Calma! Tente de novo.' }[r.erro];
        if (msg) { erro = msg; pinta(); }
      });
    }
    manda();
  }

  function janela(html) { $('adv-janela').innerHTML = '<div class="adv-caixa-j bloco-creme">' + html + '</div>'; $('adv-janela').className = ''; }
  var perguntou = false; // a pergunta de desistir só vale para a dica que está na tela
  function fechaJanela() { perguntou = false; $('adv-janela').className = 'adv-some'; $('adv-janela').innerHTML = ''; }

  var ACOES = {
    bicho: function (val) {
      meuBicho = val;
      [].forEach.call(document.querySelectorAll('.adv-bicho'), function (b) { b.className = 'adv-bicho' + (b.getAttribute('data-v') === val ? ' adv-sel' : ''); });
    },
    'usar-aqui': function () { comecaLigacao(codigo, segredo); },
    sair: function () { janela('<p class="adv-grande">Sair da partida?</p><p>Você perde o seu lugar.</p>' + botao('ficar', 'Ficar', 'manga') + botao('sair-sim', 'Sair', 'coral', 'adv-longe')); },
    ficar: fechaJanela,
    'sair-sim': function () {
      var c = codigo;
      ADV.posta('acao', { codigo: c, segredo: segredo, tipo: 'sair' }, function () {
        guarda.poe(chave('ex_' + c), segredo); // para não ganhar casas saindo e voltando
        guarda.tira(chave('seg_' + c)); guarda.tira(chave('ultima'));
        codigo = ''; volta('');
      });
      if (ligacao) ligacao.para();
    },
    duracao: function (val) { pede('config', { duracao: val }); },
    idade: function (val) { pede('config', { faixas: val === 'todas' ? ['ate7', '8a10', '11a15', '16mais'] : ['ate7', '8a10'] }); },
    comecar: function () { pede('comecar'); },
    narradora: function () { pede('config', { narradora: v.cfg.narradora === false }); },
    pular: function () { pede('pular'); },
    passar: function () { if (!enviado && possoResponder()) { enviado = true; pede('passar'); } },
    desistir: function () {
      if (enviado || !possoResponder()) return;
      var caixa = $('adv-palpite');
      if (caixa) caixa.blur();
      janela('<p class="adv-grande">Desistir desta carta?</p><p>Você fica de fora até a próxima. Não anda, mas também não perde nada.</p>' + botao('ficar', 'Continuar', 'manga') + botao('desistir-sim', 'Desistir', 'coral', 'adv-longe'));
      perguntou = true;
    },
    'desistir-sim': function () { fechaJanela(); if (!enviado && possoResponder()) { enviado = true; pede('desistir'); } },
    enviar: enviar,
    emote: function (val) {
      var b = document.querySelector('.adv-emotes [data-v="' + val + '"]');
      if (Date.now() - ultimoEmote < 650) return;
      ultimoEmote = Date.now();
      if (b) { b.className = ''; void b.offsetWidth; b.className = 'adv-foi'; }
      ADV.posta('acao', { codigo: codigo, segredo: segredo, tipo: 'emote', e: +val });
    },
    alvo: function (val) { pede('alvo', { alvo: val }); },
    rolar: function () { pede('rolar'); },
    ficha: function () { pede('ficha'); },
    denovo: function () { pede('sala_de_novo'); }
  };
  var LIVRES = { bicho: 1, emote: 1, sair: 1, ficar: 1, 'sair-sim': 1 };
  // O que vale é o botão em que o dedo encostou, mesmo que a tela mude antes de soltar.
  var aperto = null, fases = 0, PONTEIRO = !!window.PointerEvent;
  function botaoDe(alvo) {
    while (alvo && alvo !== document.body && !(alvo.getAttribute && alvo.getAttribute('data-a'))) alvo = alvo.parentNode;
    return alvo && alvo !== document.body ? alvo : null;
  }
  function pedido(b) {
    var a = b.getAttribute('data-a');
    // toque duplo não acerta o botão que acabou de aparecer no lugar
    return { a: a, v: b.getAttribute('data-v'), cedo: !LIVRES[a] && Date.now() - Math.max(trocou, b.__desde || 0) < 400, fases: fases };
  }
  function faz(p) {
    if (p.cedo || (!LIVRES[p.a] && p.fases !== fases)) return;
    if (!trava) acende();
    if (ACOES[p.a]) ACOES[p.a](p.v);
  }
  if (PONTEIRO) {
    document.addEventListener('pointerdown', function (ev) {
      var b = ev.button ? null : botaoDe(ev.target);
      aperto = b ? pedido(b) : null;
      if (aperto) { aperto.id = ev.pointerId; aperto.x = ev.clientX; aperto.y = ev.clientY; }
    });
    // arrastou (rolar a tela) ou o navegador tomou o gesto: não é toque
    window.addEventListener('pointercancel', function () { aperto = null; });
    window.addEventListener('pointerup', function (ev) {
      var p = aperto;
      if (!p || ev.pointerId !== p.id) return;
      aperto = null;
      if (Math.abs(ev.clientX - p.x) < 16 && Math.abs(ev.clientY - p.y) < 16) faz(p);
    });
  }
  // teclado e leitor de tela (e navegador sem PointerEvent)
  document.addEventListener('click', function (ev) {
    var b = botaoDe(ev.target);
    if (b && (!PONTEIRO || !ev.detail)) faz(pedido(b));
  });

  // o gesto de voltar não tira ninguém da partida
  try { history.pushState({ adv: 1 }, ''); } catch (e) {}
  window.addEventListener('popstate', function () {
    if (modo !== 'jogo') return;
    try { history.pushState({ adv: 1 }, ''); } catch (e) {}
    ACOES.sair();
  });

  // recarregou: volta para a própria vaga
  var pedida = param('s').toUpperCase(), ultima = guarda.le(chave('ultima'));
  var alvo = pedida || ultima, guardado = alvo && guarda.le(chave('seg_' + alvo));
  if (guardado) comecaLigacao(alvo, guardado);
  else pintaEntrar();
})();
