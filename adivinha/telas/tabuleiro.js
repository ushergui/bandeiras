/* Trilha de viagem num mapa de papel. Desenhada uma vez por partida; depois só os
   bichinhos se mexem, por transform. ES5 puro (TV antiga). */
(function () {
  'use strict';
  var ADV = window.ADV, FIG = window.ADV_FIG;
  var SALTA = { trocar: 1, ima: 1, tunel: 1 }; // esses vão de uma vez, sem passar casa por casa

  // o mapa por baixo da trilha: papel rasgado, mar, continentes e rosa dos ventos
  function fundo(W, H) {
    var s = 7, i, x, y, borda = [], o;
    function r() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    function mancha(cx, cy, raio, cor) {
      var pts = [], k, a, d;
      for (k = 0; k < 16; k++) { a = k / 16 * Math.PI * 2; d = raio * (0.6 + r() * 0.65); pts.push(Math.round(cx + Math.cos(a) * d * 1.45) + ',' + Math.round(cy + Math.sin(a) * d * 0.8)); }
      return '<polygon points="' + pts.join(' ') + '" transform="translate(3 6)" fill="#000" opacity=".13"/><polygon points="' + pts.join(' ') + '" fill="' + cor + '"/>';
    }
    for (x = 6; x < W - 6; x += 26) borda.push(Math.round(x) + ',' + Math.round(3 + r() * 8));
    for (y = 6; y < H - 6; y += 26) borda.push(Math.round(W - 3 - r() * 8) + ',' + Math.round(y));
    for (x = W - 6; x > 6; x -= 26) borda.push(Math.round(x) + ',' + Math.round(H - 3 - r() * 8));
    for (y = H - 6; y > 6; y -= 26) borda.push(Math.round(3 + r() * 8) + ',' + Math.round(y));
    o = '<polygon points="' + borda.join(' ') + '" fill="#8fd0e8"/>';
    o += mancha(W * 0.13, H * 0.3, H * 0.2, '#7cc48a') + mancha(W * 0.24, H * 0.74, H * 0.17, '#e8cf8f') + mancha(W * 0.5, H * 0.42, H * 0.24, '#9bd07f') +
      mancha(W * 0.74, H * 0.2, H * 0.16, '#e8cf8f') + mancha(W * 0.82, H * 0.7, H * 0.23, '#7cc48a') + mancha(W * 0.6, H * 0.88, H * 0.08, '#e8cf8f');
    for (i = 0; i < 14; i++) { x = r() * (W - 60) + 30; y = r() * (H - 30) + 15; o += '<path d="M' + Math.round(x) + ' ' + Math.round(y) + 'q8 -7 16 0t16 0" fill="none" stroke="#fff8e7" stroke-width="3" stroke-linecap="round" opacity=".8"/>'; }
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + o + '</svg>';
  }

  function cria(el) {
    var W = 0, H = 0, cel = 0, tam = 0, fim = 0, desenhado = '', casas = [], centros = [], pecas = {}, camada, relogio = null, mostradas = '';

    function medida() { return parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16; }
    function transforma(e, x, y) { e.style.webkitTransform = e.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'; }

    function monta(tab) {
      var w = el.clientWidth, h = el.clientHeight, n = tab.fim + 1, cols, linhas, c, melhor = 0, mcols = 6, i, lin, col, x, y, ox, oy, pts = [], d, div, chave;
      if (!w || !h) return;
      chave = w + 'x' + h + ':' + tab.fim + ':' + tab.saidas.join();
      if (chave !== desenhado) {
        desenhado = chave; W = w; H = h; fim = tab.fim; casas = []; centros = []; pecas = {}; mostradas = '';
        for (cols = 6; cols <= 30; cols++) {
          c = Math.min(W / cols, H / Math.ceil(n / cols));
          if (n % cols && n % cols < cols * 0.4) c *= 0.9; // evita a última fileira quase vazia
          if (c >= melhor) { melhor = c; mcols = cols; }
        }
        linhas = Math.ceil(n / mcols);
        cel = Math.min(W / mcols, H / linhas, H * 0.22);
        tam = Math.min(cel * 0.82, medida() * 2.5);
        ox = (W - mcols * cel) / 2; oy = (H - linhas * cel) / 2;
        el.innerHTML = '';
        for (i = 0; i < n; i++) {
          lin = Math.floor(i / mcols); col = i % mcols;
          if (lin % 2) col = mcols - 1 - col;
          x = ox + (col + 0.5) * cel; y = oy + (lin + 0.5) * cel + Math.sin(col * 0.9 + lin) * cel * 0.06;
          centros.push([x, y]); pts.push(Math.round(x) + ',' + Math.round(y));
        }
        d = document.createElement('div');
        d.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><polyline points="' + pts.join(' ') + '" fill="none" stroke="#1d1a2b" stroke-opacity=".45" stroke-width="' + Math.max(4, cel * 0.16) + '" stroke-dasharray="' + cel * 0.2 + ' ' + cel * 0.14 + '" stroke-linejoin="round"/></svg>';
        el.appendChild(d.firstChild);
        d.innerHTML = fundo(W, H);
        el.insertBefore(d.firstChild, el.firstChild);
        for (i = 0; i < n; i++) {
          div = document.createElement('div');
          div.className = 'adv-casa adv-c' + (i % 4) + (i === 0 ? ' adv-inicio' : '') + (i === fim ? ' adv-fim' : '') + (tab.saidas.indexOf(i) >= 0 ? ' adv-saida' : '');
          div.style.width = div.style.height = cel * 0.84 + 'px';
          div.style.left = centros[i][0] - cel * 0.42 + 'px'; div.style.top = centros[i][1] - cel * 0.42 + 'px';
          div.style.fontSize = Math.max(10, cel * 0.26) + 'px';
          div.innerHTML = '<span>' + (i === 0 ? 'Saída' : i === fim ? 'Fim' : i) + '</span>';
          el.appendChild(div); casas.push(div);
        }
        camada = document.createElement('div'); camada.className = 'adv-pecas'; el.appendChild(camada);
      }
      revela(tab.casas);
    }

    // casas já abertas; a que abre agora dá uma virada
    function revela(vistas) {
      var k, div, ja = ' ' + mostradas + ' ', primeira = !mostradas;
      for (k in vistas) {
        div = casas[+k];
        if (!div || ja.indexOf(' ' + k + ' ') >= 0) continue;
        div.innerHTML += '<i>' + FIG.surpresa(vistas[k]) + '</i>';
        div.className += ' adv-aberta' + (primeira ? '' : ' adv-vira');
        mostradas += ' ' + k;
      }
      if (!mostradas) mostradas = ' ';
    }

    function peca(j) {
      var p = pecas[j.id];
      if (!p) {
        p = pecas[j.id] = document.createElement('div');
        p.className = 'adv-peca';
        p.style.width = tam + 'px'; p.style.height = tam * 1.08 + 'px';
        p.innerHTML = ADV.bicho(j);
        camada.appendChild(p);
      }
      return p;
    }

    // quem está na mesma casa fica junto, centrado nela, e encolhe o quanto for preciso;
    // ninguém esconde ninguém, nem o grupo da casa do lado
    function arruma(jogadores, onde) {
      var grupos = {}, ordem = [], postos = [], vivos = {}, id;
      if (!camada) return;
      jogadores.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (j) {
        var i = Math.max(0, Math.min(fim, onde[j.id]));
        if (!grupos[i]) { grupos[i] = []; ordem.push(i); }
        grupos[i].push(j);
      });
      casas.forEach(function (c, i) { c.className = c.className.replace(/ adv-ocupada/g, '') + (grupos[i] ? ' adv-ocupada' : ''); });
      ordem.sort(function (a, b) { return grupos[b].length - grupos[a].length || a - b; }).forEach(function (i) {
        var turma = grupos[i], k = turma.length, cols = k < 2 ? 1 : k < 5 ? 2 : k < 10 ? 3 : 4, linhas = Math.ceil(k / cols);
        var s = k < 2 ? tam : Math.max(tam * 0.72, Math.min(tam, cel * 1.6 / cols)), lw = cols * s * 0.9, lh = linhas * s * 0.98;
        var c = centros[i], caixa = null, volta, n, ang, raio;
        function tenta(cx, cy) {
          var x = Math.max(0, Math.min(W - lw, cx - lw / 2)), y = Math.max(0, Math.min(H - lh, cy - lh / 2)), m;
          for (m = 0; m < postos.length; m++) {
            var p = postos[m];
            if (x < p[0] + p[2] && p[0] < x + lw && y < p[1] + p[3] && p[1] < y + lh) return null;
          }
          return [x, y, lw, lh];
        }
        caixa = tenta(c[0], c[1]);
        for (volta = 1; !caixa && volta <= 14; volta++) {
          raio = volta * tam * 0.4;
          for (n = 0; !caixa && n < 16; n++) { ang = -Math.PI / 2 + n / 16 * Math.PI * 2; caixa = tenta(c[0] + Math.cos(ang) * raio, c[1] + Math.sin(ang) * raio); }
        }
        if (!caixa) caixa = [c[0] - lw / 2, c[1] - lh / 2, lw, lh];
        postos.push(caixa);
        turma.forEach(function (j, m) {
          var naLinha = Math.min(cols, k - Math.floor(m / cols) * cols), folga = (cols - naLinha) * s * 0.45, e = peca(j);
          vivos[j.id] = 1;
          e.style.width = s + 'px'; e.style.height = s * 1.08 + 'px';
          transforma(e, caixa[0] + folga + (m % cols) * s * 0.9 - s * 0.05, caixa[1] + Math.floor(m / cols) * s * 0.98 - s * 0.05);
        });
      });
      for (id in pecas) if (!vivos[id]) { camada.removeChild(pecas[id]); delete pecas[id]; }
    }

    // passos = [{id, de, ate}]: anda casa por casa (ou salta) e avisa quando acabar
    function anda(passos, causa, onde, jogadores, passo, pronto) {
      var max = 0, k = 0, ritmo;
      passos.forEach(function (p) { max = Math.max(max, Math.abs(Math.min(fim, p.ate) - Math.min(fim, p.de))); });
      if (SALTA[causa]) max = 1;
      ritmo = Math.max(45, Math.min(170, 1900 / Math.max(1, max)));
      clearInterval(relogio);
      relogio = setInterval(function () {
        k++;
        passos.forEach(function (p) {
          var de = Math.min(fim, p.de), ate = Math.min(fim, p.ate), d = Math.abs(ate - de), aqui = SALTA[causa] ? ate : de + (ate > de ? 1 : -1) * Math.min(k, d), c = centros[Math.max(0, aqui)], e = pecas[p.id];
          onde[p.id] = aqui;
          if (e && c) { e.className = 'adv-peca adv-andando'; e.style.width = tam + 'px'; e.style.height = tam * 1.08 + 'px'; transforma(e, c[0] - tam / 2, c[1] - tam * 0.54 - (k % 2 ? tam * 0.18 : 0)); }
        });
        if (k < max) { if (passo) passo(); return; }
        clearInterval(relogio);
        passos.forEach(function (p) { onde[p.id] = p.ate; if (pecas[p.id]) pecas[p.id].className = 'adv-peca'; });
        arruma(jogadores, onde);
        pronto();
      }, ritmo);
    }

    return { limpa: function () { clearInterval(relogio); desenhado = ''; }, monta: monta, arruma: arruma, anda: anda, revela: revela, para: function () { clearInterval(relogio); } };
  }
  window.ADV_TAB = cria;
})();
