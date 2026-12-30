// Mede as telas nos piores casos: nada fora da tela, cortado ou em cima de outra coisa.
//   node adivinha/teste/navegador/medir.mjs [pasta-das-fotos]
// Os estados saem das próprias regras (visao) e entram por uma ligação falsa,
// posta só aqui: o produto não tem gancho de teste.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { novoEstado, aplicar, visao, VALORES } from '../../servidor/regras.mjs';
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, semente } from './mesa.mjs';

const FOTOS = process.argv[2];
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
// 360x360: o celular pequeno com o teclado aberto (só na tela de entrar)
const TAMANHOS_TV = [[1280, 720], [1920, 850], [1920, 1080]], TAMANHOS_CEL = [[360, 640], [390, 844], [360, 360]];

const enche = (s, n) => (s + ' ' + 'uma frase comprida de mentira para medir a tela com folga '.repeat(3)).slice(0, n - 1) + '.';
const NOMES = ['Maximiliano Wwww', 'Mariana Mmmmmmmm', 'Guilherme Wagner', 'Bernadete Moraes', 'Sebastião Mendes', 'Wanderley Amaral', 'Francisca Mamede', 'Henrique Montoya', 'Margarida Womack', 'Leonardo Wemmers', 'Antonella Moreno', 'Washington Mello'];
const BICHOS = ['raposa', 'panda', 'sapo', 'leao', 'gato', 'coelho', 'unicornio', 'urso', 'macaco', 'pinguim', 'tucano', 'capivara'];
const baralho = [{ id: 'm1', faixa: '16mais', tipo: 'Pessoa', resposta: 'Resposta comprida de mentira quarentas!!', aceitas: ['Outro jeito comprido de dizer', 'Mais um apelido bem grande', 'Terceira forma de falar isso', 'Quarta maneira aceita tambem'], dicas: Array.from({ length: VALORES.dicas }, (_, i) => ({ t: enche(`Dica ${i + 1}: sou`, 90) })) }];

function dois(duracao) {
  const s = semente(11);
  let e = novoEstado({ duracao });
  const manda = (c) => { e = aplicar(e, c, 1000, s, baralho).estado; };
  for (let i = 0; i < 2; i++) { manda({ tipo: 'entrar', quem: 'p' + i, nome: NOMES[i], bicho: BICHOS[i] }); manda({ tipo: 'conexao', quem: 'p' + i, ligado: true }); }
  manda({ tipo: 'comecar', quem: 'tv' });
  return e.tabuleiro;
}

// uma partida montada na mão, com 12 pessoas
function estado(muda, { n = 12, duracao = 'longa', fim } = {}) {
  const s = semente(11);
  let e = novoEstado({ duracao });
  const manda = (c) => { e = aplicar(e, c, 1000, s, baralho).estado; };
  for (let i = 0; i < n; i++) { manda({ tipo: 'entrar', quem: 'p' + i, nome: NOMES[i], bicho: BICHOS[i] }); manda({ tipo: 'conexao', quem: 'p' + i, ligado: true }); }
  const sala = structuredClone(e);
  manda({ tipo: 'comecar', quem: 'tv' });
  // 125 casas com 12: a partida longa de 2 em que os outros 10 entraram no meio
  if (fim) e.tabuleiro = dois(duracao);
  const explica = structuredClone(e);
  manda({ tipo: 'pular', quem: 'tv', fase: e.faseId });
  e.leitor = 'p0'; e.vez = 'p1'; e.prazo = 11_000;
  e.carta.itens = [...Array.from({ length: 15 }, (_, i) => ({ dica: i })), ...['trocar', 'voltar', 'avancar', 'perder', 'palpite'].map((ev) => ({ evento: ev }))];
  muda?.(e, { sala, explica });
  return e;
}
const vista = (e, quem, mais = {}) => ({ codigo: 'WMWM', ...visao(e, quem, baralho, 1000), ...mais });

const todas = (e, quantas = 19) => { e.carta.abertas = Array.from({ length: quantas }, (_, i) => quantas - i); };
const revelada = (e) => {
  todas(e, 5); e.fase = 'revelada'; e.resultado = { acertou: 'p1', pontos: 16, leitor: 'p0', pontosLeitor: 5, abertos: 5 };
};
const juntos = (casa) => (e) => {
  revelada(e); e.fase = 'fim_carta';
  for (const id of e.ordem) e.jogadores[id].pos = casa;
  for (const x of Object.values(e.tabuleiro.casas)) x.vista = true;
  Object.assign(e.jogadores.p1, { protegido: true, fichas: 2 });
};
const espalhados = (e) => { juntos(0)(e); e.ordem.forEach((id, i) => { e.jogadores[id].pos = i < 4 ? 40 + i : i < 8 ? 40 : e.tabuleiro.fim; }); };

// nome: [estado, quem vê, avisos, opções]
const CENAS_TV = {
  sala: [(e, a) => Object.assign(e, a.sala)],
  explica: [(e, a) => Object.assign(e, a.explica)],
  'carta-cheia': [(e) => { todas(e); e.fase = 'contagem'; }],
  'carta-leitura': [(e) => { todas(e, 1); e.fase = 'leitura'; e.carta.lendo = 7; }],
  'carta-escolha': [(e) => { e.carta.abertas = []; e.fase = 'escolha'; }],
  'carta-desempate': [(e) => { todas(e, 14); e.carta.itens = e.carta.itens.slice(0, 15); e.desempate = { empatados: e.ordem.slice(0, 4), pontua: false }; e.fase = 'contagem'; }],
  evento: [(e) => { todas(e, 6); e.fase = 'alvo'; e.pendencia = { tipo: 'trocar', quem: 'p1', opcoes: ['p2'] }; }, [{ tipo: 'evento', evento: 'trocar', quem: 'p1' }]],
  'evento-ficha': [(e) => { todas(e, 6); e.fase = 'ficha'; e.juiz = { quem: 'p2' }; }, [{ tipo: 'evento', evento: 'palpite', quem: 'p1' }]],
  resposta: [revelada, [], { espera: 500 }],
  'tabuleiro-30-juntos': [juntos(12), [], { duracao: 'rapida' }],
  'tabuleiro-125-juntos': [juntos(62), [], { n: 2 }],
  'tabuleiro-45-espalhados': [espalhados],
  'tabuleiro-125-doze': [juntos(104), [], { duracao: 'longa', fim: 125 }],
  surpresa: [juntos(12), [{ tipo: 'surpresa', surpresa: 'passaporte', quem: 'p1', casa: 12 }], { espera: 700 }],
  descartada: [(e) => { todas(e, 3); e.fase = 'fim_carta'; e.descartada = true; }],
  dado: [(e) => { revelada(e); e.pendencia = { tipo: 'dado', quem: 'p1', opcoes: [] }; e.fase = 'dado'; }],
  pausa: [(e) => { todas(e, 3); e.pausa = { motivo: 'leitor', fase: 'contagem' }; e.fase = 'pausada'; }],
  'sem-dica': [(e) => { e.carta.abertas = [16]; e.fase = 'escolha'; }, [{ tipo: 'evento', evento: 'voltar', quem: 'p1' }, { tipo: 'nada', motivo: 'sem_dica' }], { espera: 2300 }],
  podio: [(e) => { juntos(45)(e); e.fase = 'podio'; e.vencedores = ['p1', 'p2', 'p3']; e.carta = null; e.resultado = null; }],
};
const CENAS_CEL = {
  entrar: [() => {}, null],
  'entrar-com-erro': [() => {}, null],
  'le-resposta': [(e) => { todas(e, 4); e.fase = 'contagem'; e.desfaz = {}; }, 'p0'],
  sair: [(e) => { todas(e, 3); e.fase = 'escolha'; }, 'p3'],
  'sala-chefe': [(e, a) => Object.assign(e, a.sala), 'p0'],
  'sala-outra': [(e, a) => Object.assign(e, a.sala), 'p3'],
  explica: [(e, a) => Object.assign(e, a.explica), 'p2'],
  numeros: [(e) => { todas(e, 3); e.fase = 'escolha'; e.carta.abertas = [3, 9, 5]; e.jogadores.p1.fichas = 1; }, 'p1'],
  'le-escolha': [(e) => { todas(e, 3); e.fase = 'escolha'; e.desfaz = {}; }, 'p0'],
  'le-dica': [(e) => { e.fase = 'leitura'; e.carta.lendo = 7; e.carta.abertas = [1]; }, 'p0'],
  'le-evento': [(e) => { e.fase = 'leitura'; e.carta.lendo = 16; e.carta.abertas = [1]; }, 'p0'],
  'le-julga': [(e) => { todas(e, 4); e.fase = 'contagem'; e.desfaz = {}; }, 'p0'],
  'le-dica-desfazer': [(e) => { e.fase = 'leitura'; e.carta.lendo = 7; e.carta.abertas = [1]; e.desfaz = {}; }, 'p0'],
  'le-dica-segredo': [(e) => { e.fase = 'leitura'; e.carta.lendo = 7; e.carta.abertas = [1]; e.desfaz = {}; }, 'p0'],
  'le-julga-segredo': [(e) => { todas(e, 4); e.fase = 'contagem'; e.desfaz = {}; }, 'p0'],
  'ficha-e-naoleio': [(e) => { todas(e, 4); e.fase = 'escolha'; e.jogadores.p2.fichas = 2; }, 'p2'],
  'espera-falta': [(e) => { todas(e, 4); e.fase = 'escolha'; }, 'p11'],
  'le-confirma': [(e) => { todas(e, 4); e.fase = 'confirmando'; e.confirma = { quem: 'p1', veredito: 'acertou' }; }, 'p0'],
  'vez-fala': [(e) => { todas(e, 4); e.fase = 'contagem'; }, 'p1'],
  'com-ficha': [(e) => { todas(e, 4); e.fase = 'contagem'; e.jogadores.p2.fichas = 2; e.jogadores.p2.protegido = true; e.jogadores.p2.dobro = true; }, 'p2'],
  alvo: [(e) => { todas(e, 4); e.fase = 'alvo'; e.pendencia = { tipo: 'voltar', quem: 'p1', opcoes: e.ordem.filter((x) => x !== 'p1') }; }, 'p1'],
  dado: [(e) => { revelada(e); e.pendencia = { tipo: 'dado', quem: 'p1', opcoes: [] }; e.fase = 'dado'; }, 'p1'],
  resultado: [revelada, 'p1'],
  podio: [(e) => { e.fase = 'podio'; e.vencedores = ['p1', 'p2', 'p3']; e.carta = null; }, 'p4'],
  pausa: [(e) => { todas(e, 3); e.pausa = { motivo: 'empatados', fase: 'contagem' }; e.fase = 'pausada'; }, 'p4'],
};

// os 5 eventos e as 10 surpresas, um de cada vez, na tela em que aparecem
for (const ev of ['trocar', 'voltar', 'avancar', 'perder', 'palpite']) CENAS_TV['ev-' + ev] = [(e) => { todas(e, 3); e.fase = 'escolha'; }, [{ tipo: 'evento', evento: ev, quem: 'p1' }]];
for (const s of ['dado', 'mala', 'carona', 'vento', 'ima', 'tunel', 'passaporte', 'palpite', 'dobro', 'presente']) CENAS_TV['sur-' + s] = [juntos(12), [{ tipo: 'surpresa', surpresa: s, quem: 'p1', casa: 12 }], { espera: 700 }];

const FALSA = (chaves) => `(() => {
  ${Object.entries(chaves).map(([k, val]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(val)});`).join('')}
  function Fonte() { this.readyState = 1; window.__fonte = this; }
  Fonte.prototype.addEventListener = function () {}; Fonte.prototype.close = function () {};
  window.EventSource = Fonte;
  window.__manda = function (v, avisos) { window.__fonte.onmessage({ data: JSON.stringify({ t: 'estado', v: v, avisos: avisos || [] }) }); };
})();`;

// roda dentro da página
function mede(ehTv) {
  const W = innerWidth, H = innerHeight, ruins = [];
  const nome = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className.baseVal ?? e.className).split(' ')[0]);
  const visivel = (e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false; } const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const camada = ['adv-pausa', 'adv-resposta', 'adv-janela'].map((i) => document.getElementById(i)).find((e) => e && visivel(e));
  const raiz = camada || document.body, flash = document.getElementById('adv-flash');
  const itens = [];
  for (const e of raiz.querySelectorAll('*')) {
    if (e.closest('svg') && e.tagName !== 'svg') continue;
    if (e.parentElement.closest('.letras') || e.parentElement.closest('li')) continue; // a linha vale como uma coisa só
    if (e.id === 'adv-grao' || e.closest('#adv-fundo, #adv-confete')) continue;
    const texto = e.matches('li') || [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
    if (!(texto || e.matches('button, input, .letras, .bicho, .ad, canvas')) || !visivel(e)) continue;
    const r = e.getBoundingClientRect(), rot = nome(e) + ' "' + (e.textContent || '').trim().slice(0, 24) + '"';
    if (r.left < -1.5 || r.right > W + 1.5 || r.top < -1.5 || (ehTv && r.bottom > H + 1.5)) ruins.push('fora: ' + rot + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    // cortado por reticências ou por uma caixa que esconde o que passa
    if (texto && getComputedStyle(e).overflow === 'hidden' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4)) ruins.push('cortado: ' + rot);
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) {
      if (getComputedStyle(x).overflow !== 'hidden') continue;
      const c = x.getBoundingClientRect();
      if (r.right > c.right + 2 || r.bottom > c.bottom + 4 || r.left < c.left - 2) { ruins.push('cortado por ' + nome(x) + ': ' + rot); break; }
    }
    if (texto || e.matches('button, input, canvas, .letras') || (e.matches('.bicho') && e.closest('.adv-peca, .adv-mini'))) itens.push({ e, r, rot });
  }
  // uma coisa em cima da outra (o recado que aparece por cima é de propósito)
  for (let i = 0; i < itens.length; i++) for (let j = i + 1; j < itens.length; j++) {
    const a = itens[i], b = itens[j];
    if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (flash && (flash.contains(a.e) !== flash.contains(b.e))) continue;
    const peca = (x) => x.e.closest('.adv-peca'), casa = (x) => x.e.closest('.adv-casa');
    if (a.e.closest('.adv-qr') && b.e.closest('.adv-qr')) continue; // o cartaz é inclinado
    if ((peca(a) && casa(b)) || (peca(b) && casa(a))) continue; // bichinho em cima da casa é o certo
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    const folga = peca(a) && peca(b) ? a.r.width * 0.3 : a.e.closest('.adv-mini') ? 6 : 4;
    if (x > folga && y > folga) ruins.push(`sobre: ${a.rot} × ${b.rot} (${Math.round(x)}x${Math.round(y)})`);
  }
  const rola = document.documentElement.scrollHeight - H;
  if (!ehTv && rola > 1) ruins.push('rola ' + rola + 'px');
  return ruins;
}

const chrome = await abreChrome(), srv = await servidor();
let total = 0, medidas = 0;
const erros = [];
try {
  for (const [ehTv, cenas, tamanhos] of [[true, CENAS_TV, TAMANHOS_TV], [false, CENAS_CEL, TAMANHOS_CEL]]) {
    for (const [w, h] of tamanhos) {
      for (const [nomeCena, def] of Object.entries(cenas)) {
        if (process.env.CENA && !`${ehTv ? 'tv' : 'cel'}-${nomeCena}`.includes(process.env.CENA)) continue;
        const muda = def[0], quem = ehTv ? 'tv' : def[1], avisos = ehTv ? def[1] || [] : [], op = (ehTv && def[2]) || {};
        if (!ehTv && h === 360 && !nomeCena.startsWith('entrar')) continue;
        if (/^(ev|sur)-/.test(nomeCena) && w !== 1280) continue;
        const e = estado(muda, op);
        const entrando = !ehTv && !quem;
        const chaves = ehTv ? { adv_tv: JSON.stringify({ codigo: 'WMWM', segredo: 'x', familia: 'x' }) } : entrando ? { adv_nome: NOMES[1] } : { adv_seg_WMWM: 'x', adv_ultima: 'WMWM' };
        const p = await chrome.pagina(`${nomeCena} ${w}x${h}`, w, h, { movel: !ehTv, antes: FALSA(chaves) });
        await p.vai(srv.base + (ehTv ? '/adivinha/tv' : '/adivinha'));
        await p.espera(entrando ? "document.getElementById('adv-nome')" : 'window.__fonte');
        await p.eval('document.fonts.ready.then(() => true)');
        // a primeira mensagem não anima; os avisos vêm numa segunda, como na vida real
        if (!entrando) await p.eval(`__manda(${JSON.stringify(vista(e, quem))})`);
        if (nomeCena === 'entrar-com-erro') { await p.eval("document.querySelector('#adv-form [type=submit]').click()"); }
        // "segure para ver": o dedo encosta e não solta
        if (nomeCena === 'le-resposta' || nomeCena.endsWith('-segredo')) await p.eval("document.getElementById('adv-segredo').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))");
        if (nomeCena === 'sair') { await dorme(450); await p.clica('[data-a=sair]'); }
        if (nomeCena === 'resposta') {
          const antes = structuredClone(e); antes.fase = 'contagem'; antes.resultado = null; antes.faseId--;
          await p.eval(`__manda(${JSON.stringify(vista(antes, quem))}); __manda(${JSON.stringify(vista(e, quem))})`);
        }
        if (avisos.length) await p.eval(`__manda(${JSON.stringify(vista(e, quem))}, ${JSON.stringify(avisos)})`);
        await dorme(op.espera || (ehTv ? 900 : 300));
        const ruins = await p.eval(`(${mede})(${ehTv})`);
        // "não leio" longe do botão da ficha, para o dedo não errar
        if (nomeCena === 'ficha-e-naoleio') {
          const folga = await p.eval("document.querySelector('#adv-pe .adv-naoleio .adv-caixa').getBoundingClientRect().top - document.querySelector('#adv-pe [data-a=ficha]').getBoundingClientRect().bottom");
          if (!(folga >= 16)) ruins.push('"não leio" a ' + Math.round(folga) + 'px do botão da ficha');
        }
        // o que quem lê precisa tocar não pode ficar abaixo da dobra
        if (!ehTv && nomeCena.startsWith('le-')) {
          const fundo = await p.eval("Math.max(0, ...[...document.querySelectorAll('#adv-tela [data-a], #adv-segredo')].map((x) => x.getBoundingClientRect().bottom))");
          if (fundo > h + 1) ruins.push('botão abaixo da tela: ' + Math.round(fundo));
        }
        // a dica tem de ser lida do sofá
        if (ehTv && nomeCena.startsWith('carta') && w === 1280) {
          const letra = await p.eval("Math.min(999, ...[...document.querySelectorAll('#adv-lista li, #adv-nova')].filter((x) => x.offsetHeight && x.textContent).map((x) => parseFloat(getComputedStyle(x).fontSize)))");
          if (letra < 18) ruins.push('letra da dica pequena: ' + letra.toFixed(1) + 'px');
        }
        if (nomeCena === 'le-resposta' && !(await p.eval("document.getElementById('adv-resposta').textContent.length === 40"))) ruins.push('resposta não apareceu');
        medidas++;
        if (ruins.length) { total += ruins.length; console.log(`✖ ${ehTv ? 'TV' : 'celular'} ${nomeCena} ${w}x${h}\n   ${ruins.slice(0, 6).join('\n   ')}${ruins.length > 6 ? `\n   … mais ${ruins.length - 6}` : ''}`); }
        if (FOTOS && ((ehTv && w === 1280) || (!ehTv && w === 360))) await p.foto(join(FOTOS, `${ehTv ? 'tv' : 'cel'}-${nomeCena}.png`));
        erros.push(...p.erros.map((x) => `${nomeCena}: ${x}`));
        await p.manda('Page.close').catch(() => {});
      }
    }
  }
} finally {
  await chrome.fecha(); await srv.mata();
}
console.log(`${medidas} medidas, ${total} problemas, ${erros.length} erros no console`);
if (erros.length) console.log([...new Set(erros)].slice(0, 10).join('\n'));
process.exit(total || erros.length ? 1 : 0);
