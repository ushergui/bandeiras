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
  var modo = 'entrar', erro = '', trocou = 0, ultimoHtml = {}, vezDe = '';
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
    esconde(); fechaJanela();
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
        modo = 'outra'; ultimoHtml = {}; esconde(); fechaJanela();
        poe('adv-topo', ''); poe('adv-pe', '');
        poe('adv-tela', '<div class="adv-meio"><p class="adv-grande">Aberto em outra aba ou aparelho.</p>' + botao('usar-aqui', 'Usar aqui', 'manga') + '</div>');
      }
    });
    poe('adv-tela', '<div class="adv-meio"><p class="adv-grande">Entrando…</p></div>');
  }

  // ───────── jogo ─────────
  function recebe(novo) {
    var antes = v;
    v = novo; chegou = Date.now(); eu = ADV.acha(v, v.voce);
    if (!eu) return;
    if (!antes || antes.faseId !== v.faseId) {
      esconde(); erro = ''; avisaVez();
      // fase nova: ninguém aperta sem querer o que acabou de mudar. O tempo acabar
      // não conta, porque os botões de quem lê ficam onde estavam.
      if (!antes || !((antes.fase === 'contagem' && v.fase === 'tolerancia') || (antes.fase === 'ficha' && v.fase === 'ficha_tolerancia'))) {
        trocou = Date.now(); fases++;
        window.scrollTo(0, 0);
      }
    }
    if (antes && antes.leitor !== v.leitor) esconde();
    pinta();
  }

  // vibra quando chega a vez de fazer alguma coisa
  function avisaVez() {
    var k = minhaAcao(), quer = k === 'escolhe' || k === 'alvo' || k === 'dado' || k === 'le';
    var novo = quer ? k + ':' + v.cartas + ':' + v.vez : '';
    if (novo && novo !== vezDe && navigator.vibrate) { try { navigator.vibrate(k === 'le' ? [90, 60, 90] : 200); } catch (e) {} }
    vezDe = novo;
  }
  function minhaAcao() {
    if (v.fase === 'escolha' && v.vez === eu.id) return 'escolhe';
    if (v.fase === 'alvo' && v.pendencia && v.pendencia.quem === eu.id) return 'alvo';
    if (v.fase === 'dado' && v.pendencia && v.pendencia.quem === eu.id) return 'dado';
    if (v.leitor === eu.id && (v.fase === 'leitura' || v.fase === 'escolha')) return 'le';
    return '';
  }

  function anfitriao() {
    var i;
    for (i = 0; i < v.jogadores.length; i++) if (v.jogadores[i].conectado) return v.jogadores[i].id;
    return '';
  }

  function topo() {
    var casa = v.tabuleiro ? (eu.pos >= v.tabuleiro.fim ? 'na chegada' : 'casa ' + eu.pos + ' de ' + v.tabuleiro.fim) : 'sala ' + v.codigo;
    var marcas = (eu.fichas ? '<b class="adv-marca">' + eu.fichas + (eu.fichas > 1 ? ' fichas' : ' ficha') + '</b>' : '') +
      (eu.protegido ? '<b class="adv-marca">protegido</b>' : '') + (eu.dobro ? '<b class="adv-marca">dica em dobro</b>' : '');
    return cara(eu) + '<div class="adv-quem"><b>' + esc(eu.nome) + '</b><span>' + casa + '</span>' + marcas + '</div>' +
      '<button type="button" class="adv-sair" data-a="sair">Sair</button>';
  }

  function ultimaDica() {
    var i, a = v.carta ? v.carta.abertas : [];
    for (i = a.length - 1; i >= 0; i--) if (a[i].tipo === 'dica') return a[i];
    return null;
  }
  function caixaDica() {
    var d = ultimaDica();
    if (!d) return '';
    return '<div class="adv-dica faixa-creme"><small>Última dica: número ' + d.n + '</small><p>' + esc(d.texto) + '</p></div>';
  }
  function relogio() { return '<p class="adv-relogio" id="adv-relogio"></p>'; }
  function recado(titulo, texto, fig) {
    return '<div class="adv-meio">' + (fig ? figura(fig, 'adv-fig-g') : '') + '<p class="adv-grande">' + titulo + '</p>' + (texto ? '<p>' + texto + '</p>' : '') + '</div>';
  }
  function falta() { return v.faltam ? '<p class="adv-falta">' + (v.faltam === 1 ? 'falta 1' : 'faltam ' + v.faltam) + ' para a sua vez</p>' : ''; }
  function espera(titulo, texto) { return '<div class="adv-meio"><p class="adv-grande">' + titulo + '</p>' + (texto ? '<p>' + texto + '</p>' : '') + falta() + caixaDica() + '</div>'; }

  function caixaNaoLeio(classe) {
    return '<label class="adv-naoleio ' + classe + '"><button type="button" class="adv-caixa" data-a="naoleio" aria-pressed="' + eu.naoLe + '">' + (eu.naoLe ? '✓' : '') + '</button> Não leio (só quero adivinhar)</label>';
  }
  function telaSala() {
    var chefe = anfitriao() === eu.id, c = v.cfg;
    var gente = v.jogadores.map(function (j) { return '<span class="adv-chip' + (j.conectado ? '' : ' adv-fora') + '">' + cara(j) + esc(j.nome) + '</span>'; }).join('');
    var html = '<div class="adv-sala"><div class="adv-sala-topo"><p class="adv-grande">Você está dentro!</p><button type="button" class="adv-sair" data-a="sair">Sair</button></div><div class="adv-gente">' + gente + '</div>';
    if (chefe) {
      html += '<p class="adv-rotulo">Duração</p><div class="adv-linha">' + Object.keys(ADV.DURACOES).map(function (k) {
        return botao('duracao" data-v="' + k, '<b>' + ADV.DURACOES[k][0] + '</b><small>' + ADV.DURACOES[k][1].replace('mais ou menos', 'uns') + '</small>', c.duracao === k ? 'manga' : 'creme', c.duracao === k ? 'adv-sel' : '');
      }).join('') + '</div><p class="adv-rotulo">Idades das cartas</p><div class="adv-linha adv-faixas">' + Object.keys(ADV.FAIXAS).map(function (k) {
        var on = c.faixas.indexOf(k) >= 0;
        return botao('faixa" aria-pressed="' + on + '" data-v="' + k, ADV.FAIXAS[k], on ? 'manga' : 'creme', on ? 'adv-sel' : '');
      }).join('') + '</div>';
    } else html += '<p>' + esc(nome(v, anfitriao())) + ' escolhe a duração e começa.</p>';
    html += caixaNaoLeio('');
    html += '<p class="adv-miudo">Na dúvida, a mesa decide.</p>';
    if (chefe) html += botao('comecar', v.jogadores.length < 2 ? 'Esperando mais gente' : 'Começar!', 'coral', v.jogadores.length < 2 ? 'adv-off' : '');
    return html + '<p class="adv-erro">' + esc(erro) + '</p></div>';
  }

  function telaExplica() {
    return '<div class="adv-meio"><p class="adv-grande">Como se joga</p><ol class="adv-regras faixa-creme">' + ADV.REGRAS.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' + botao('pular', 'Pular', 'manga') + '</div>';
  }

  function segredoCarta() {
    return '<button type="button" class="adv-segredo" id="adv-segredo"><span>Segure para ver a resposta</span><b id="adv-resposta"></b><small id="adv-tambem"></small></button>';
  }

  function telaLeitor() {
    var s = v.secreto, f = v.fase, c = v.carta;
    var cab = '<p class="adv-selo">Você lê · ' + esc(c.tipo) + ' · ' + ADV.FAIXAS[c.faixa] + '</p>';
    if (f === 'escolha') return '<div class="adv-meio">' + cab + '<p class="adv-grande">' + esc(nome(v, v.vez)) + ' está escolhendo um número</p>' + relogio() + segredoCarta() + desfazer() + '</div>';
    if (f === 'leitura') {
      var item = s.lendo, ev = item.tipo === 'evento';
      var texto = ev ? ADV.evento(v, item.evento).curto : item.texto;
      return '<div class="adv-meio">' + cab + '<p>Número ' + item.n + (ev ? ' é um <b>evento</b>' : '') + '. Leia em voz alta:</p>' +
        '<div class="adv-item bloco-creme">' + (ev ? figura('ev_' + item.evento) : '') + '<p>' + esc(texto) + '</p></div>' +
        botao('abrir', 'Abrir na TV', 'manga', 'adv-grandao') + '<p class="adv-aviso" id="adv-avisa"></p>' + segredoCarta() + desfazer() + '</div>';
    }
    if (f === 'confirmando') {
      var certo = v.confirma.veredito === 'acertou';
      return '<div class="adv-meio">' + cab + '<p class="adv-grande">' + (certo ? esc(nome(v, v.confirma.quem)) + ' acertou!' : 'Ninguém acertou') + '</p>' +
        botao('confirmar', 'Confirmar', 'manga', 'adv-grandao') + botao('desfazer', 'Desfazer', 'creme', 'adv-longe') + '</div>';
    }
    if (f === 'contagem' || f === 'tolerancia' || f === 'ficha' || f === 'ficha_tolerancia' || f === 'julgar') {
      var quem = nome(v, v.respondendo), ficha = f.indexOf('ficha') === 0;
      var titulo = f === 'tolerancia' || f === 'ficha_tolerancia' ? 'Tempo! Ainda vale se acertou' : f === 'julgar' ? 'E aí: ' + esc(quem) + ' acertou?' : ficha ? esc(quem) + ' usou uma ficha!' : 'Palpite de ' + esc(quem);
      return '<div class="adv-julga">' + cab + '<p class="adv-grande">' + titulo + '</p>' + relogio() +
        botao('acertou', 'Acertou', 'verde', 'adv-grandao') + segredoCarta() + desfazer() + botao('errou', 'Errou', 'coral', 'adv-grandao adv-longe') + '</div>';
    }
    return '';
  }
  function desfazer() { return v.secreto && v.secreto.podeDesfazer && v.fase !== 'confirmando' ? botao('desfazer', 'Desfazer', 'creme', 'adv-pequeno') : ''; }

  function telaNumeros() {
    var i, n = '', abertos = {};
    v.carta.abertas.forEach(function (a) { abertos[a.n] = a.tipo; });
    for (i = 1; i <= v.carta.total; i++) {
      n += abertos[i] ? '<span class="adv-num adv-usado">' + i + '</span>' : '<button type="button" class="adv-num" data-a="escolher" data-v="' + i + '">' + i + '</button>';
    }
    return '<div class="adv-escolhe"><p class="adv-grande">Sua vez! Escolha um número</p>' + relogio() + '<div class="adv-numeros">' + n + '</div>' + caixaDica() + '</div>';
  }

  var PERGUNTA = { trocar: 'Trocar de lugar com quem?', voltar: 'Quem volta 5 casas?', carona: 'Quem vai de carona com você?', presente: 'Quem ganha 3 casas?' };
  function telaAlvo() {
    return '<div class="adv-alvo' + (v.pendencia.opcoes.length > 5 ? ' adv-duas' : '') + '"><p class="adv-grande">' + PERGUNTA[v.pendencia.tipo] + '</p>' + relogio() + v.pendencia.opcoes.map(function (id) {
      var j = ADV.acha(v, id);
      return j ? '<button type="button" class="adv-pessoa" data-a="alvo" data-v="' + id + '">' + cara(j) + '<b>' + esc(j.nome) + '</b><span>casa ' + j.pos + '</span></button>' : '';
    }).join('') + '</div>';
  }

  function telaResultado() {
    var r = v.resultado, html = '<div class="adv-meio">';
    if (v.descartada) return recado('Carta descartada', 'Quem lia saiu. Vem outra já já.', 'cartas');
    if (!r) return recado('Olhe na TV', '');
    html += '<p>A resposta era</p><p class="adv-grande adv-era">' + esc(v.resposta) + '</p>';
    var pts = r.acertou === eu.id ? r.pontos : r.leitor === eu.id ? r.pontosLeitor : 0;
    if (r.acertou) html += '<p>' + esc(nome(v, r.acertou)) + ' acertou!</p>';
    else html += '<p>Ninguém acertou.</p>';
    if (pts) html += '<p class="adv-pontos">Você andou +' + pts + '</p>';
    return html + '</div>';
  }

  function telaPodio() {
    var ganhou = v.vencedores.indexOf(eu.id) >= 0;
    return '<div class="adv-meio">' + figura(ganhou ? 'medalha1' : 'chegada', 'adv-fig-g') + '<p class="adv-grande">' +
      (ganhou ? (v.vencedores.length > 1 ? 'Vitória dividida!' : 'Você venceu!') : v.vencedores.map(function (id) { return esc(nome(v, id)); }).join(' e ') + (v.vencedores.length > 1 ? ' venceram!' : ' venceu!')) +
      '</p>' + botao('denovo', 'Jogar de novo', 'manga') + '</div>';
  }

  var PAUSAS = { sozinho: ['Esperando mais gente', 'O jogo volta quando alguém entrar.'], leitor: ['Quem lê caiu', 'Esperando voltar…'], volta: ['Voltando…', 'Esperando todo mundo religar.'], empatados: ['Esperando os finalistas', 'A carta final é só de quem empatou.'] };

  function tela() {
    var f = v.fase, souLeitor = v.leitor === eu.id;
    if (f === 'sala') return telaSala();
    if (f === 'podio') return telaPodio();
    if (f === 'pausada') return recado(PAUSAS[v.pausa][0], PAUSAS[v.pausa][1], 'relogio');
    if (eu.espera) return espera('Você entra na próxima carta', 'Começa na casa de quem está em último.');
    if (f === 'explica') return telaExplica();
    if (f === 'alvo' && v.pendencia.quem === eu.id) return telaAlvo();
    if (f === 'dado' && v.pendencia.quem === eu.id) return '<div class="adv-meio">' + figura('dado', 'adv-fig-g') + '<p class="adv-grande">Dado maluco!</p>' + relogio() + botao('rolar', 'Rolar o dado', 'manga', 'adv-grandao') + '</div>';
    if (f === 'revelada' || f === 'fim_carta' || v.resultado) return telaResultado();
    if (f === 'alvo' || f === 'dado') return espera(esc(nome(v, v.pendencia.quem)) + (f === 'dado' ? ' vai rolar o dado' : ' está escolhendo alguém'), '');
    if (souLeitor && v.secreto) return telaLeitor();
    if (f === 'escolha' && v.vez === eu.id) return telaNumeros();
    if (v.desempate && v.desempate.empatados.indexOf(eu.id) < 0) return espera('Carta final', 'Agora é entre os empatados.');
    if (f === 'escolha') return espera('Vez de ' + esc(nome(v, v.vez)), 'Escolhendo um número…');
    if (f === 'leitura') return espera(v.vez === eu.id ? 'Escute com atenção!' : 'Vez de ' + esc(nome(v, v.vez)), esc(nome(v, v.leitor)) + ' vai ler.');
    var quem = v.respondendo === eu.id;
    return '<div class="adv-meio"><p class="adv-grande">' + (quem ? 'Fale o seu palpite!' : esc(nome(v, v.respondendo)) + ' vai responder') + '</p>' + relogio() + (quem ? '' : falta()) + caixaDica() + '</div>';
  }

  function pinta() {
    if (modo !== 'jogo' || !v || !eu) return;
    poe('adv-topo', v.fase === 'sala' ? '' : topo());
    poe('adv-tela', tela());
    if (segurando) mostra();
    // "não leio" também no meio da partida e para quem entrou atrasado
    // some enquanto a pessoa tem uma escolha a tocar, para não disputar a tela
    var escolhendo = (v.fase === 'escolha' && v.vez === eu.id) || (v.pendencia && v.pendencia.quem === eu.id);
    var naoLeio = v.fase !== 'sala' && v.fase !== 'podio' && v.fase !== 'explica' && v.leitor !== eu.id && !escolhendo;
    poe('adv-pe', (v.podeFicha ? botao('ficha', 'Usar ficha de palpite', 'rosa', 'adv-grandao') : '') + (naoLeio ? caixaNaoLeio('adv-no-pe') : ''));
    tique();
  }

  function tique() {
    var r = resta(), e = $('adv-relogio'), a = $('adv-avisa');
    if (e) e.textContent = r == null ? '' : Math.ceil(r / 1000) + ' s';
    if (a && v.secreto && v.secreto.avisoEm != null) {
      a.textContent = Date.now() - chegou >= v.secreto.avisoEm ? 'Vai abrir sozinho em ' + Math.ceil(r / 1000) + ' s!' : '';
    }
  }
  setInterval(function () { if (v && modo === 'jogo') tique(); }, 200);

  // a resposta só existe na página enquanto o dedo está em cima
  var segurando = false;
  function tambem() {
    var certa = v.secreto.resposta.toLowerCase();
    var outras = v.secreto.aceitas.filter(function (a) { return a.toLowerCase() !== certa; });
    return outras.length ? 'também vale: ' + outras.join(', ') : '';
  }
  function mostra() { if ($('adv-resposta') && v && v.secreto) { segurando = true; $('adv-resposta').textContent = v.secreto.resposta; $('adv-tambem').textContent = tambem(); $('adv-segredo').className = 'adv-segredo adv-vendo'; } }
  function esconde() { segurando = false; if ($('adv-resposta')) { $('adv-resposta').textContent = ''; $('adv-tambem').textContent = ''; $('adv-segredo').className = 'adv-segredo'; } }
  function noSegredo(alvo) { while (alvo && alvo !== document.body) { if (alvo.id === 'adv-segredo') return true; alvo = alvo.parentNode; } return false; }
  ['touchstart', 'mousedown'].forEach(function (t) { document.addEventListener(t, function (ev) { if (noSegredo(ev.target)) mostra(); }, { passive: true }); });
  ['touchend', 'touchcancel', 'mouseup', 'blur'].forEach(function (t) { window.addEventListener(t, esconde); });
  document.addEventListener('contextmenu', function (ev) { if (noSegredo(ev.target)) ev.preventDefault(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) esconde(); else acende(); });

  // tela acesa, quando o navegador deixa (só em https)
  var trava = null;
  function acende() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    navigator.wakeLock.request('screen').then(function (t) { trava = t; }, function () {});
  }

  // "acertou" que chegou junto com o alarme: manda de novo, já na fase de tolerância
  function repete(carta, quem, tentativas) {
    if (!v || v.cartas !== carta || v.respondendo !== quem) return;
    if (v.fase === 'tolerancia' || v.fase === 'ficha_tolerancia') pede('acertou', null, true);
    else if (tentativas < 10) setTimeout(function () { repete(carta, quem, tentativas + 1); }, 150);
  }
  function pede(tipo, mais, repetido) {
    var corpo = { codigo: codigo, segredo: segredo, tipo: tipo, fase: v.faseId, id: ADV.pedido() }, k, carta = v.cartas, quem = v.respondendo;
    for (k in mais) corpo[k] = mais[k];
    ADV.posta('acao', corpo, function (status, r) {
      var msg = { precisa_de_duas_pessoas: 'Precisa de pelo menos duas pessoas.', ninguem_quer_ler: 'Alguém precisa ler: desmarquem "não leio".' }[r.erro];
      if (msg) { erro = msg; pinta(); }
      if (tipo === 'acertou' && r.erro === 'atrasado' && !repetido) repete(carta, quem, 0);
    });
  }

  function janela(html) { $('adv-janela').innerHTML = '<div class="adv-caixa-j bloco-creme">' + html + '</div>'; $('adv-janela').className = ''; }
  function fechaJanela() { $('adv-janela').className = 'adv-some'; $('adv-janela').innerHTML = ''; }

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
    faixa: function (val) {
      var f = v.cfg.faixas.slice(), i = f.indexOf(val);
      if (i >= 0) f.splice(i, 1); else f.push(val);
      if (f.length) pede('config', { faixas: f });
    },
    naoleio: function () { pede('nao_leio', { valor: !eu.naoLe }); },
    comecar: function () { pede('comecar'); },
    pular: function () { pede('pular'); },
    escolher: function (val) { pede('escolher', { numero: Number(val) }); },
    abrir: function () { pede('abrir'); },
    acertou: function () { pede('acertou'); },
    errou: function () { pede('errou'); },
    confirmar: function () { pede('confirmar'); },
    desfazer: function () { pede('desfazer'); },
    alvo: function (val) { pede('alvo', { alvo: val }); },
    rolar: function () { pede('rolar'); },
    ficha: function () { pede('ficha'); },
    denovo: function () { pede('sala_de_novo'); }
  };
  var LIVRES = { bicho: 1, sair: 1, ficar: 1, 'sair-sim': 1 };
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
