// As fases que uma partida ao acaso quase nunca mostra. A sala é de verdade e os
// toques também; só a posição na trilha, as fichas e a ordem da carta são postas
// no banco temporário do teste, com o servidor parado.
//   node adivinha/teste/navegador/cenas.mjs [pasta-das-fotos]
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, monta, toca, errosDe, ESCUTA } from './mesa.mjs';

const FOTOS = process.argv[2];
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const falhas = [];
const confere = (ok, o) => { console.log((ok ? '  ok  ' : '  ✖   ') + o); if (!ok) falhas.push(o); };
const chrome = await abreChrome();
const foto = (p, nome) => FOTOS && p.foto(join(FOTOS, nome + '.png'));
const faseDe = (p) => p.eval('window.__v.fase');
const naFase = (p, f, ms = 25000) => p.espera(`window.__v && window.__v.fase === '${f}'`, ms);

// começa a partida por toques, para o servidor, mexe no banco e volta com a pausa "volta"
async function prepara(muda, { fotoVolta, nomes = ['Ana', 'Bruno', 'Carla'] } = {}) {
  let srv = await servidor();
  const mesa = await monta(chrome, srv, nomes, { antesTv: ESCUTA, antesCel: ESCUTA });
  const { telao, celulares, codigo } = mesa;
  await toca(celulares[0], 'comecar');
  await toca(celulares[0], 'pular');
  await naFase(telao, 'escolha');
  const ids = await Promise.all(celulares.map((c) => c.eval('window.__v.voce')));
  const { porta, dadosDir } = srv;
  await srv.mata();
  for (const c of celulares) await c.vai('about:blank');
  const db = new DatabaseSync(join(dadosDir, readdirSync(dadosDir).find((a) => /\.(db|sqlite3?)$/.test(a))));
  const linha = db.prepare('SELECT dados FROM adv_salas WHERE codigo = ?').get(codigo);
  const d = JSON.parse(linha.dados), e = d.estado;
  e.carta.itens.sort((a, b) => (a.dica === undefined) - (b.dica === undefined)); // o nº 1 é sempre dica
  const papel = { leitor: e.leitor, vez: e.vez, outro: ids.find((i) => i !== e.leitor && i !== e.vez) };
  muda(e, papel);
  db.prepare('UPDATE adv_salas SET dados = ? WHERE codigo = ?').run(JSON.stringify(d), codigo);
  db.close();
  srv = await servidor({ porta, dadosDir });
  await telao.vai(srv.base + '/adivinha/tv');
  await telao.espera('window.__v', 30000);
  const abreCel = async (c) => { await c.vai(`${srv.base}/adivinha?s=${codigo}`); await c.espera('window.__v'); };
  const na = (p) => celulares[ids.indexOf(papel[p])];
  // primeiro voltam dois, sem a pessoa da vez: é quando aparece a espera por quem falta
  for (const c of celulares) if (c !== na('vez')) await abreCel(c);
  if (fotoVolta) {
    await dorme(600);
    confere(await telao.eval(`window.__v.pausa === 'volta' && !!document.querySelector('#adv-pausa:not(.adv-some)')`), 'servidor reiniciado: a TV mostra a pausa de volta');
    await foto(telao, fotoVolta);
  }
  await abreCel(na('vez'));
  await naFase(telao, 'escolha', 40000);
  const de = (p) => celulares[ids.indexOf(papel[p])];
  return { srv, mesa, telao, celulares, codigo, papel, de, volta: `${srv.base}/adivinha?s=${codigo}` };
}
async function abreDica(c) {
  await dorme(420);
  await c.de('vez').clica('[data-a=escolher][data-v="1"]');
  await naFase(c.telao, 'leitura');
  await toca(c.de('leitor'), 'abrir');
  await naFase(c.telao, 'contagem');
}
async function recarrega(c, quem, fase) {
  await c.telao.recarrega(); await quem.recarrega();
  await Promise.all([c.telao.espera('window.__v', 1500), quem.espera('window.__v', 1500)]);
  confere((await faseDe(c.telao)) === fase && (await faseDe(quem)) === fase && !(await quem.eval(`!!document.getElementById('adv-form')`)), `recarregar TV e celular em ${fase} volta ao lugar`);
}
const fecha = async (c) => { falhas.push(...errosDe(c.mesa).filter((x) => !/ERR_|Failed to|EventSource/.test(x))); for (const p of c.mesa.todos) await p.manda('Page.close').catch(() => {}); await c.srv.mata(); };

try {
  console.log('empate, tolerância e desempate');
  {
    let fim;
    const c = await prepara((e, p) => { fim = e.tabuleiro.fim; e.jogadores[p.vez].pos = fim - 20; e.jogadores[p.leitor].pos = fim - 1; }, { fotoVolta: 'tv-pausa-volta', nomes: ['Ana', 'Bruno', 'Carla', 'Davi'] });
    await abreDica(c);
    const leitor = c.de('leitor');
    await naFase(c.telao, 'tolerancia');
    await recarrega(c, c.de('outro'), 'tolerancia');
    await toca(leitor, 'acertou').catch(() => {});
    await naFase(c.telao, 'revelada', 6000).catch(() => {});
    confere(['revelada', 'fim_carta'].includes(await faseDe(c.telao)), '"Acertou" na tolerância vale');
    await c.telao.espera('window.__v.desempate', 30000);
    const pos = await c.telao.eval('window.__v.jogadores.map((j) => j.pos)');
    confere(pos.filter((x) => x === fim).length === 2, `empate na chegada leva ao desempate (${pos.join(' ')} de ${fim})`);
    await naFase(c.telao, 'escolha');
    await foto(c.telao, 'tv-desempate');
    const empatados = [c.de('vez'), c.de('leitor')];
    for (const x of empatados) await x.vai('about:blank');
    await c.telao.espera(`window.__v.pausa === 'empatados'`, 30000);
    await dorme(500); await foto(c.telao, 'tv-pausa-empatados');
    confere(true, 'sem os empatados o jogo pausa');
    for (const x of empatados) { await x.vai(c.volta); await x.espera('window.__v'); }
    await c.telao.espera(`window.__v.fase !== 'pausada'`, 30000);
    for (let i = 0; i < 60 && (await faseDe(c.telao)) !== 'podio'; i++) {
      for (const x of c.celulares) {
        const acoes = await x.eval(`[...document.querySelectorAll('button[data-a]')].map((b) => b.dataset.a)`);
        const a = ['pular', 'alvo', 'rolar', 'escolher', 'abrir', 'confirmar', 'acertou'].find((n) => acoes.includes(n));
        if (a) { await toca(x, a); break; }
      }
      await dorme(500);
    }
    confere((await faseDe(c.telao)) === 'podio', 'o desempate vai até o pódio');
    await dorme(1500); await foto(c.telao, 'tv-podio-desempate');
    await fecha(c);
  }

  console.log('"Acertou" no instante em que o tempo acaba');
  {
    const c = await prepara((e) => e);
    await abreDica(c);
    const leitor = c.de('leitor');
    await dorme(600);
    await leitor.eval('window.__segura = true'); // o celular ainda acha que está contando
    await naFase(c.telao, 'tolerancia');
    await leitor.clica('[data-a=acertou]');
    await dorme(250);
    await leitor.eval('window.__solta()');
    await naFase(c.telao, 'revelada', 4000).catch(() => {});
    confere((await faseDe(c.telao)) === 'revelada', 'o toque com a fase velha é mandado de novo e vale');
    await dorme(2500);
    const pos = await c.telao.eval(`window.__v.jogadores.map((j) => j.pos).sort((a, b) => a - b)`);
    confere(pos.join(' ') === '0 1 20', `o acerto conta uma vez só (casas ${pos.join(' ')})`);
    await fecha(c);
  }

  console.log('ficha, tolerância da ficha e entrada no meio');
  {
    const c = await prepara((e, p) => { e.jogadores[p.outro].fichas = 1; });
    await abreDica(c);
    const novo = await chrome.pagina('Davi', 390, 844, { movel: true, antes: ESCUTA });
    await novo.vai(c.volta); await novo.espera(`document.querySelector('#adv-form')`);
    await novo.escreve('#adv-nome', 'Davi'); await novo.clica('#adv-form button[type=submit]');
    await novo.espera('window.__v');
    c.mesa.todos.push(novo);
    await c.de('outro').clica('[data-a=ficha]');
    await naFase(c.telao, 'ficha');
    await foto(c.telao, 'tv-ficha'); await foto(c.de('leitor'), 'cel-le-ficha');
    await naFase(c.telao, 'ficha_tolerancia');
    await recarrega(c, c.de('vez'), 'ficha_tolerancia');
    await toca(c.de('leitor'), 'acertou').catch(() => {});
    await naFase(c.telao, 'revelada', 6000).catch(() => {});
    confere((await c.telao.eval('window.__v.resultado && window.__v.resultado.acertou')) === c.papel.outro, 'o palpite da ficha vale na tolerância');
    await c.telao.espera('window.__v.cartas === 2', 40000);
    const j = await c.telao.eval(`window.__v.jogadores.find((x) => x.nome === 'Davi')`);
    confere(j && !j.espera, 'quem entrou no meio joga a carta seguinte');
    await fecha(c);
  }

  console.log('duas surpresas na mesma carta');
  {
    const c = await prepara((e) => { e.tabuleiro.casas = { 20: { tipo: 'passaporte', vista: false }, 1: { tipo: 'dobro', vista: false } }; });
    await abreDica(c);
    await toca(c.de('leitor'), 'acertou');
    await c.telao.espera('window.__v.cartas === 2', 40000);
    const [s, cortes] = await c.telao.eval('[window.__surpresas, window.__cortes]');
    confere(s.length === 2, `as duas surpresas aparecem (${s.length})`);
    confere(!cortes.length, 'a carta nova não corta a animação');
    await fecha(c);
  }

  console.log('segurar para ver com o dedo, endereço antigo e TV sem som próprio');
  {
    const srv = await servidor();
    const mesa = await monta(chrome, srv, ['Ana', 'Bruno'], { antesTv: ESCUTA, antesCel: ESCUTA });
    await toca(mesa.celulares[0], 'comecar'); await toca(mesa.celulares[0], 'pular');
    await naFase(mesa.telao, 'escolha'); await dorme(500);
    let leitor;
    for (const x of mesa.celulares) if (await x.eval(`!!document.getElementById('adv-segredo')`)) leitor = x;
    const texto = () => leitor.eval(`document.getElementById('adv-resposta').textContent`);
    const r = await leitor.eval(`(() => { const c = document.getElementById('adv-segredo').getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 }; })()`);
    await leitor.manda('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [r] });
    await dorme(2000);
    confere((await texto()).length > 0, 'segurar o dedo por 2 s mostra a resposta');
    confere((await leitor.eval(`window.getSelection().toString()`)) === '', 'o toque longo não seleciona texto');
    await leitor.manda('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await dorme(100);
    confere((await texto()) === '', 'soltar tira a resposta do HTML');

    const velho = await chrome.pagina('Eva', 390, 844, { movel: true, antes: ESCUTA });
    await velho.vai(srv.base + '/adivinha?s=ZZZZ'); await velho.espera(`document.querySelector('#adv-form')`);
    await velho.escreve('#adv-codigo', mesa.codigo); await velho.escreve('#adv-nome', 'Eva');
    await velho.clica('#adv-form button[type=submit]'); await velho.espera('window.__v');
    await velho.recarrega();
    await velho.espera('window.__v', 5000).catch(() => {});
    confere(await velho.eval(`!!window.__v && !document.getElementById('adv-form')`), 'entrar por um endereço antigo e recarregar fica na sala certa');

    // LG antiga: AudioContext sem state e com o relógio parado
    const muda = await chrome.pagina('tv muda', 1280, 720, { antes: `(() => { window.__tags = 0;
      function C() { this.currentTime = 0; this.destination = {}; } const no = () => ({ connect() {}, start() {}, stop() {}, gain: {} });
      C.prototype.createBuffer = () => ({}); C.prototype.createBufferSource = no; C.prototype.createGain = no; C.prototype.decodeAudioData = (d, ok) => ok({});
      window.AudioContext = C; window.webkitAudioContext = C;
      window.Audio = function () { this.play = () => { window.__tags++; }; this.pause = () => {}; }; })();` });
    await muda.vai(srv.base + '/adivinha/tv'); await muda.espera(`document.querySelector('#adv-sala:not(.adv-some)')`);
    await dorme(11000);
    const novo = await chrome.pagina('Gil', 390, 844, { movel: true });
    const cod = await muda.eval(`JSON.parse(localStorage.getItem('adv_tv')).codigo`);
    for (const [i, x] of [novo, await chrome.pagina('Lia', 390, 844, { movel: true })].entries()) {
      await x.vai(`${srv.base}/adivinha?s=${cod}`); await x.espera(`document.querySelector('#adv-form')`);
      await x.escreve('#adv-nome', i ? 'Lia' : 'Gil'); await x.clica('#adv-form button[type=submit]'); await x.espera(`document.querySelector('.adv-sala')`);
      mesa.todos.push(x);
    }
    await toca(novo, 'comecar'); await dorme(2500);
    confere((await muda.eval('window.__tags')) > 0, 'com o relógio do som parado a TV passa para o <audio>');
    mesa.todos.push(velho, muda);
    await fecha({ mesa, srv });
  }
} finally {
  await chrome.fecha();
}
console.log(falhas.length ? `${falhas.length} falhas:\n` + falhas.join('\n') : 'sem falhas');
process.exit(falhas.length ? 1 : 0);
