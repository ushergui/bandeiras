/* Trilha de viagem num mapa de papel. Desenhada uma vez por partida; depois só os
   bichinhos se mexem, por transform. ES5 puro (TV antiga). */
(function () {
  'use strict';
  var ADV = window.ADV, FIG = window.ADV_FIG;
  var SALTA = { trocar: 1, ima: 1, tunel: 1 }; // esses vão de uma vez, sem passar casa por casa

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
          if (c >= melhor) { melhor = c; mcols = cols; }
        }
        linhas = Math.ceil(n / mcols);
        cel = Math.min(melhor, H * 0.22);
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

    // cada um fica no lugar livre mais perto da sua casa: ninguém esconde ninguém
    function arruma(jogadores, onde) {
      var lista = jogadores.slice(), postos = [], vivos = {}, id;
      if (!camada) return;
      lista.sort(function (a, b) { return onde[a.id] - onde[b.id] || (a.id < b.id ? -1 : 1); });
      // a casa de quem está lá fica marcada, mesmo com os bichinhos espalhados em volta
      var ocupadas = {};
      lista.forEach(function (j) { ocupadas[Math.max(0, Math.min(fim, onde[j.id]))] = 1; });
      casas.forEach(function (c, i) { c.className = c.className.replace(/ adv-ocupada/g, '') + (ocupadas[i] ? ' adv-ocupada' : ''); });
      lista.forEach(function (j) {
        var c = centros[Math.max(0, Math.min(fim, onde[j.id]))], x = c[0], y = c[1], volta, k, ang, px, py;
        function livre(px, py) {
          if (px < tam / 2 || px > W - tam / 2 || py < tam / 2 || py > H - tam / 2) return false;
          for (var i = 0; i < postos.length; i++) {
            var dx = px - postos[i][0], dy = py - postos[i][1];
            if (Math.abs(dx) < tam * 0.86 && Math.abs(dy) < tam * 0.96) return false;
          }
          return true;
        }
        x = Math.max(tam / 2, Math.min(W - tam / 2, x)); y = Math.max(tam / 2, Math.min(H - tam / 2, y));
        if (!livre(x, y)) {
          procura: for (volta = 1; volta <= 9; volta++) {
            for (k = 0; k < volta * 8; k++) {
              ang = k / (volta * 8) * Math.PI * 2;
              px = c[0] + Math.cos(ang) * volta * tam * 0.62; py = c[1] + Math.sin(ang) * volta * tam * 0.62;
              if (livre(px, py)) { x = px; y = py; break procura; }
            }
          }
        }
        postos.push([x, y]);
        vivos[j.id] = 1;
        transforma(peca(j), x - tam / 2, y - tam * 0.54);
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
          if (e && c) { e.className = 'adv-peca adv-andando'; transforma(e, c[0] - tam / 2, c[1] - tam * 0.54 - (k % 2 ? tam * 0.18 : 0)); }
        });
        if (k < max) { if (passo) passo(); return; }
        clearInterval(relogio);
        passos.forEach(function (p) { onde[p.id] = p.ate; if (pecas[p.id]) pecas[p.id].className = 'adv-peca'; });
        arruma(jogadores, onde);
        pronto();
      }, ritmo);
    }

    return { monta: monta, arruma: arruma, anda: anda, revela: revela, para: function () { clearInterval(relogio); } };
  }
  window.ADV_TAB = cria;
})();
