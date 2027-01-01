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
const TAMANHOS_TV = [[1280, 720], [1920, 700], [1920, 1080]], TAMANHOS_CEL = [[360, 640], [390, 844], [360, 360]];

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
  Object.assign(e.carta, { ordem: Array.from({ length: 10 }, (_, i) => i), k: 1, vale: 10, especial: null });
  e.prazo = 41_000 + VALORES.folga;
  muda?.(e, { sala, explica });
  return e;
}
const vista = (e, quem, mais = {}) => ({ codigo: 'WMWM', ...visao(e, quem, baralho, 1000), ...mais });

const PALPITE = 'Um palpite errado e comprido demais, com sessenta letras!!!!';
const dica = (k, mais = {}) => (e) => { e.fase = 'dica'; Object.assign(e.carta, { k, vale: 11 - k, ...mais }); };
const revelada = (e) => { dica(5)(e); e.fase = 'revelada'; e.carta.mostrada = true; e.carta.acertos = { p1: 16, p2: 8, p3: 8 }; };
const juntos = (casa) => (e) => {
  revelada(e); e.fase = 'fim_carta';
  for (const id of e.ordem) Object.assign(e.jogadores[id], { pos: casa, erros: 1 });
  for (const x of Object.values(e.tabuleiro.casas)) x.vista = true;
  Object.assign(e.jogadores.p1, { protegido: true, dobro: true });
};
const espalhados = (e) => { juntos(0)(e); e.ordem.forEach((id, i) => { e.jogadores[id].pos = i < 4 ? 30 + i : i < 8 ? 30 : e.tabuleiro.fim; }); };
// ce = quantos acertam, er = quantos erram; o resto passou
const portas = (ce, er, cena = 0, mais = {}) => (e) => {
  dica(3)(e); e.fase = 'portas'; e.prazo = 1000 + 12_000;
  const ids = e.ordem.slice(), certos = ids.splice(0, ce), errados = ids.splice(0, er).map((id, i) => ({ id, texto: i % 2 ? 'palpite errado ' + i : PALPITE }));
  for (const x of errados) e.jogadores[x.id].erros = Number(x.id.slice(1)) % 2;
  e.carta.rodada = { certos, errados, passaram: ids, vale: 8, cena: { erro: cena, acerto: cena }, acaba: false, chance: ce > 0, ...mais };
};
const alvo = (e) => { revelada(e); e.fase = 'alvo'; e.pendencia = { tipo: 'presente', quem: 'p1', opcoes: e.ordem.filter((x) => x !== 'p1') }; };

// nome: [estado, avisos, opções]
const CENAS_TV = {
  sala: [(e, a) => Object.assign(e, a.sala)],
  explica: [(e, a) => Object.assign(e, a.explica)],
  tema: [(e) => { e.fase = 'tema'; e.prazo = 6500; e.carta.k = 0; }, [], { espera: 3900 }],
  'tema-especial': [(e) => { e.fase = 'tema'; e.prazo = 9500; e.carta.k = 0; e.carta.especial = 'troca'; }, [], { espera: 5200 }],
  'carta-1': [dica(1)],
  'carta-10': [dica(10, { especial: 'troca' })],
  'carta-desistiram': [(e) => { dica(4)(e); e.carta.desistiu = { p0: true, p1: true, p4: true }; }],
  emotes: [dica(4)],
  'carta-chance': [(e) => { dica(7, { ultima: true, especial: 'dobro' })(e); e.carta.acertos = { p0: 8, p4: 8 }; e.carta.respostas = { p1: { passou: true }, p2: { texto: 'x', certo: false } }; e.prazo = 5000 + VALORES.folga; }],
  'carta-final': [(e) => { dica(9)(e); e.desempate = { empatados: e.ordem.slice(0, 4) }; }],
  'portas-fim-12': [portas(3, 9), [], { espera: 6800 }],
  'portas-fim-errados-12': [portas(0, 12, 1), [], { espera: 6800 }],
  'portas-chance-uma': [portas(1, 5), [], { espera: 6800 }],
  'voltam-dois': [juntos(12), [{ tipo: 'anda', causa: 'erros', passos: [{ id: 'p0', de: 12, ate: 11 }, { id: 'p1', de: 12, ate: 11 }] }], { espera: 500 }],
  'portas-fim-2': [portas(1, 1, 3), [], { n: 2, espera: 6800 }],
  'portas-fim-6': [portas(2, 4, 2), [], { n: 8, espera: 6800 }],
  resposta: [revelada, [], { espera: 1200 }],
  'tabuleiro-rapida-juntos': [juntos(12), [], { duracao: 'rapida' }],
  'tabuleiro-longa-juntos': [juntos(40), [], { n: 2 }],
  'tabuleiro-espalhados': [espalhados],
  surpresa: [juntos(12), [{ tipo: 'surpresa', surpresa: 'passaporte', quem: 'p1', casa: 12 }], { espera: 700 }],
  alvo: [alvo],
  pausa: [(e) => { dica(3)(e); e.pausa = { motivo: 'sozinho', fase: 'dica' }; e.fase = 'pausada'; }],
  podio: [(e) => { juntos(45)(e); e.fase = 'podio'; e.vencedores = ['p1', 'p2', 'p3']; e.carta = null; }],
};
const CENAS_CEL = {
  entrar: [() => {}, null],
  'entrar-com-erro': [() => {}, null],
  sair: [dica(3), 'p3'],
  'sala-chefe': [(e, a) => Object.assign(e, a.sala), 'p0'],
  'sala-outra': [(e, a) => Object.assign(e, a.sala), 'p3'],
  explica: [(e, a) => Object.assign(e, a.explica), 'p2'],
  tema: [(e) => { e.fase = 'tema'; e.carta.k = 0; }, 'p1'],
  dica: [dica(1), 'p1'],
  'dica-10': [(e) => { dica(10, { ultima: true })(e); Object.assign(e.jogadores.p1, { erros: 1, protegido: true, dobro: true }); }, 'p1'],
  respondeu: [(e) => { dica(4)(e); e.carta.respostas = { p1: { texto: PALPITE, certo: false } }; }, 'p1'],
  desistiu: [(e) => { dica(4)(e); e.carta.desistiu = { p1: true }; }, 'p1'],
  acertou: [(e) => { dica(4, { ultima: true })(e); e.carta.acertos = { p1: 8 }; }, 'p1'],
  portas: [portas(2, 4), 'p1'],
  'portas-acertou': [(e) => { portas(2, 4)(e); e.prazo = 2000; }, 'p1'],
  'portas-errou': [(e) => { portas(1, 4)(e); e.prazo = 2000; }, 'p2'],
  'portas-passou': [(e) => { portas(1, 4)(e); e.prazo = 2000; }, 'p9'],
  'dica-ultima': [(e) => { dica(4, { ultima: true })(e); e.carta.acertos = { p0: 8 }; }, 'p1'],
  alvo: [alvo, 'p1'],
  resultado: [revelada, 'p1'],
  podio: [(e) => { e.fase = 'podio'; e.vencedores = ['p1', 'p2', 'p3']; e.carta = null; }, 'p4'],
  pausa: [(e) => { dica(3)(e); e.pausa = { motivo: 'empatados', fase: 'dica' }; e.fase = 'pausada'; }, 'p4'],
};
// cada animação das portas, fotografada no meio, e as surpresas
for (const c of [0, 1, 2, 3]) CENAS_TV['cena-' + c] = [portas(2, 2, c), [], { n: 5, espera: 5150 }];
CENAS_TV['cena-duvida'] = [portas(2, 3), [], { n: 6, espera: 2500 }];
for (const s of ['mala', 'carona', 'vento', 'ima', 'tunel', 'dobro', 'presente']) CENAS_TV['sur-' + s] = [juntos(12), [{ tipo: 'surpresa', surpresa: s, quem: 'p1', casa: 12 }], { espera: 700 }];

const FALSA = (chaves) => `(() => {
  ${Object.entries(chaves).map(([k, val]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(val)});`).join('')}
  function Fonte() { this.readyState = 1; window.__fonte = this; }
  Fonte.prototype.addEventListener = function (n, f) { if (n === 'emote') window.__emote = function (q, e) { f({ data: JSON.stringify({ quem: q, e: e }) }); }; }; Fonte.prototype.close = function () {};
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
    if (e.closest('#adv-tiras, .adv-papeis, .adv-porta, .adv-ator') || e.id === 'adv-grao' || e.closest('#adv-fundo, #adv-confete')) continue;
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
    // reações voam por cima de tudo, menos do texto das dicas
    const voa = (x) => x.e.closest('#adv-emotes'), dica = (x) => x.e.closest('#adv-nova, #adv-lista');
    if ((voa(a) || voa(b)) && !dica(a) && !dica(b)) continue;
    const peca = (x) => x.e.closest('.adv-peca'), casa = (x) => x.e.closest('.adv-casa');
    if (a.e.closest('.adv-qr') && b.e.closest('.adv-qr')) continue; // o cartaz é inclinado
    if ((peca(a) && casa(b)) || (peca(b) && casa(a))) continue; // bichinho em cima da casa é o certo
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    const folga = peca(a) && peca(b) ? a.r.width * 0.3 : a.e.closest('.adv-mini') ? 6 : 4;
    if (x > folga && y > folga) ruins.push(`sobre: ${a.rot} × ${b.rot} (${Math.round(x)}x${Math.round(y)})`);
  }
  const rola = document.documentElement.scrollHeight - H;
  if (!ehTv && rola > 1 && !document.querySelector('.adv-antes li')) ruins.push('rola ' + rola + 'px');
  return ruins;
}

const chrome = await abreChrome(), srv = await servidor();
const [PARTE, PARTES] = (process.env.PARTE || '0/1').split('/').map(Number); // para rodar em paralelo
let total = 0, medidas = 0, vez = 0;
const erros = [], trabalhos = [];
try {
  for (const [ehTv, cenas, tamanhos] of [[true, CENAS_TV, TAMANHOS_TV], [false, CENAS_CEL, TAMANHOS_CEL]]) {
    for (const [w, h] of tamanhos) {
      for (const [nomeCena, def] of Object.entries(cenas)) {
        if (process.env.CENA && !`${ehTv ? 'tv' : 'cel'}-${nomeCena}`.includes(process.env.CENA)) continue;
        const muda = def[0], quem = ehTv ? 'tv' : def[1], avisos = ehTv ? def[1] || [] : [], op = (ehTv && def[2]) || {};
        if (!ehTv && h === 360 && !/^(entrar|dica)/.test(nomeCena)) continue;
        if (/^(cena|sur)-/.test(nomeCena) && w !== 1280) continue;
        if (vez++ % PARTES !== PARTE) continue;
        trabalhos.push(async () => {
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
        if (nomeCena === 'sair') { await dorme(450); await p.clica('[data-a=sair]'); }
        if (nomeCena === 'resposta') {
          const antes = structuredClone(e); antes.fase = 'dica'; antes.carta.mostrada = false; antes.faseId--;
          await p.eval(`__manda(${JSON.stringify(vista(antes, quem))}); __manda(${JSON.stringify(vista(e, quem))})`);
        }
        if (avisos.length) await p.eval(`__manda(${JSON.stringify(vista(e, quem))}, ${JSON.stringify(avisos)})`);
        if (nomeCena.startsWith('emotes')) await p.eval(`for (let i = 0; i < 8; i++) __emote('p' + i, i)`);
        await dorme(op.espera || (ehTv ? 900 : 300));
        const ruins = await p.eval(`(${mede})(${ehTv})`);
        // caixa e botões acima da dobra, mesmo com o teclado aberto
        if (!ehTv && nomeCena.startsWith('dica')) {
          const fundo = await p.eval("document.querySelector('.adv-dois').getBoundingClientRect().bottom");
          if (fundo > h + 1) ruins.push('botão abaixo da tela: ' + Math.round(fundo));
        }
        // a dica tem de ser lida do sofá
        if (ehTv && nomeCena.startsWith('carta') && w === 1280) {
          const letra = await p.eval("Math.min(999, ...[...document.querySelectorAll('#adv-lista li, #adv-nova p')].filter((x) => x.offsetHeight && x.textContent).map((x) => parseFloat(getComputedStyle(x).fontSize)))");
          if (letra < 18) ruins.push('letra da dica pequena: ' + letra.toFixed(1) + 'px');
        }
        medidas++;
        if (ruins.length) { total += ruins.length; console.log(`✖ ${ehTv ? 'TV' : 'celular'} ${nomeCena} ${w}x${h}\n   ${ruins.slice(0, 6).join('\n   ')}${ruins.length > 6 ? `\n   … mais ${ruins.length - 6}` : ''}`); }
        if (FOTOS && ((ehTv && w === 1280) || (!ehTv && w === 360))) await p.foto(join(FOTOS, `${ehTv ? 'tv' : 'cel'}-${nomeCena}.png`));
        erros.push(...p.erros.map((x) => `${nomeCena}: ${x}`));
        await p.manda('Page.close').catch(() => {});
        });
      }
    }
  }
  // várias telas ao mesmo tempo: quase tudo é espera
  await Promise.all(Array.from({ length: 4 }, async () => { while (trabalhos.length) await trabalhos.shift()(); }));
} finally {
  await chrome.fecha(); await srv.mata();
}
console.log(`${medidas} medidas, ${total} problemas, ${erros.length} erros no console`);
if (erros.length) console.log([...new Set(erros)].slice(0, 10).join('\n'));
process.exit(total || erros.length ? 1 : 0);
