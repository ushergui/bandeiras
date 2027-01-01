// Nenhum toque pode sumir porque a tela mudou enquanto o dedo estava nela, e o
// toque duplo não pode acertar o botão que acabou de aparecer.
//   node adivinha/teste/navegador/toques.mjs [rodadas]
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, monta, toca, errosDe, ESCUTA } from './mesa.mjs';

const naFase = (p, f, ms = 25000) => p.espera(`window.__v && window.__v.fase === '${f}'`, ms);

const RODADAS = Number(process.argv[2]) || 2;
const falhas = [];
const confere = (ok, o) => { console.log((ok ? '  ok  ' : '  ✖   ') + o); if (!ok) falhas.push(o); };
const chrome = await abreChrome();

const centro = (p, seletor) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' });
  const c = e.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 }; })()`);
// encosta, deixa acontecer alguma coisa e só então solta, no mesmo lugar
async function aperta(p, seletor, { dedo, durante, segura = 60 } = {}) {
  const ponto = await centro(p, seletor);
  if (!ponto) throw new Error(`${p.nome}: não há ${seletor}`);
  if (dedo) await p.manda('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] });
  else await p.manda('Input.dispatchMouseEvent', { type: 'mousePressed', ...ponto, button: 'left', clickCount: 1 });
  if (durante) await durante();
  await dorme(segura);
  if (dedo) await p.manda('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await p.manda('Input.dispatchMouseEvent', { type: 'mouseReleased', ...ponto, button: 'left', clickCount: 1 });
}
const aconteceu = (p, expr) => p.espera(expr, 2500).then(() => true, () => false);
const COMO = [['mouse', false], ['dedo', true]];

try {
  console.log('sala: tocar na duração enquanto outra pessoa mexe no nome');
  {
    const srv = await servidor(), m = await monta(chrome, srv, ['Ana', 'Bruno'], { antesTv: ESCUTA, antesCel: ESCUTA });
    const [chefe, outra] = m.celulares;
    const segredo = await outra.eval(`localStorage.getItem('adv_seg_${m.codigo}')`);
    let n = 0;
    const renomeia = () => fetch(srv.base + '/adivinha/api/acao', { method: 'POST', body: JSON.stringify({ codigo: m.codigo, segredo, tipo: 'perfil', nome: ++n % 2 ? 'Bruna Maria Silva' : 'Bia', bicho: 'panda' }) });
    for (const agito of [true, false]) for (const [como, dedo] of COMO) for (let r = 1; r <= RODADAS; r++) {
      let ligado = agito, perdidos = 0;
      const mexendo = (async () => { while (ligado) { await renomeia().catch(() => {}); await dorme(150 + Math.random() * 500); } })();
      for (let i = 0; i < 10; i++) {
        const k = ['rapida', 'normal', 'longa'][(i + 1) % 3];
        await dorme(450 + Math.random() * 200);
        // com agito, garante que a tela muda bem no meio do toque
        await aperta(chefe, `[data-a="duracao"][data-v="${k}"]`, { dedo, durante: agito && i % 2 ? async () => { await renomeia(); await dorme(120); } : null });
        if (!(await aconteceu(chefe, `window.__v.cfg.duracao === '${k}'`))) perdidos++;
      }
      ligado = false; await mexendo;
      confere(!perdidos, `${agito ? 'com agito' : 'parada'}, ${como}, rodada ${r}: ${perdidos} perdidos de 10`);
    }
    // "Começar!" no celular e na TV, com gente entrando no meio do toque
    const entra = (nome) => async () => {
      const x = await chrome.pagina(nome, 390, 844, { movel: true });
      await x.vai(`${srv.base}/adivinha?s=${m.codigo}`); await x.espera(`document.querySelector('#adv-form')`);
      await x.escreve('#adv-nome', nome); await x.clica('#adv-form button[type=submit]'); await x.espera(`document.querySelector('.adv-sala')`);
      m.todos.push(x);
    };
    await dorme(500);
    await aperta(m.telao, '#adv-comecar', { durante: entra('Carla') });
    confere(await aconteceu(m.telao, `window.__v.fase !== 'sala'`), '"Começar" na TV com alguém entrando no meio');
    falhas.push(...errosDe(m));
    for (const p of m.todos) await p.manda('Page.close').catch(() => {});
    await srv.mata();
  }
  {
    const srv = await servidor(), m = await monta(chrome, srv, ['Ana', 'Bruno'], { antesTv: ESCUTA, antesCel: ESCUTA });
    console.log('sala: "Começar!" no celular');
    await dorme(500);
    await aperta(m.celulares[0], '[data-a="comecar"]', { dedo: true, durante: async () => {
      const x = await chrome.pagina('Davi', 390, 844, { movel: true });
      await x.vai(`${srv.base}/adivinha?s=${m.codigo}`); await x.espera(`document.querySelector('#adv-form')`);
      await x.escreve('#adv-nome', 'Davi'); await x.clica('#adv-form button[type=submit]'); await x.espera(`document.querySelector('.adv-sala')`);
    } });
    confere(await aconteceu(m.telao, `window.__v.fase !== 'sala'`), 'com alguém entrando no meio do toque');
    for (const p of m.todos) await p.manda('Page.close').catch(() => {});
    await srv.mata();
  }

  for (const [como, dedo] of COMO) {
    console.log(`dica, ${como}: escrever e responder enquanto a mesa mexe`);
    const srv = await servidor(), m = await monta(chrome, srv, ['Ana', 'Bruno', 'Carla', 'Davi'], { antesTv: ESCUTA, antesCel: ESCUTA });
    const [ana, bruno, carla, davi] = m.celulares, valor = (p) => p.eval(`(document.getElementById('adv-palpite') || {}).value`);
    await toca(ana, 'comecar'); await toca(ana, 'pular');
    await naFase(m.telao, 'dica');
    const dicaN = () => m.telao.eval('window.__v.carta.k');

    // o que já foi escrito e o cursor ficam quando os outros respondem
    await ana.escreve('#adv-palpite', 'meio palpi');
    await toca(bruno, 'passar'); await dorme(400);
    confere((await valor(ana)) === 'meio palpi' && await ana.eval(`document.activeElement.id === 'adv-palpite'`), 'o texto e o teclado ficam quando outra pessoa responde');
    // vazio não vale, e avisa
    await dorme(300); await aperta(carla, '[data-a="enviar"]', { dedo });
    confere(await aconteceu(carla, `/Escreva/.test(document.querySelector('.adv-responde .adv-erro').textContent)`), '"Responder" vazio só avisa');
    // o dedo no botão enquanto a tela muda
    await dorme(500);
    await aperta(ana, '[data-a="enviar"]', { dedo, durante: async () => { await davi.clica('[data-a="passar"]'); await dorme(150); } });
    confere(await aconteceu(ana, `window.__v.meu && window.__v.meu.texto === 'meio palpi'`), '"Responder" com outra pessoa passando no meio do toque');
    // toque duplo em Passar não passa também a próxima dica
    const k = await dicaN(), ponto = await centro(carla, '[data-a="passar"]');
    await aperta(carla, '[data-a="passar"]', { dedo, segura: 30 }); await dorme(90);
    if (dedo) { await carla.manda('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] }); await dorme(30); await carla.manda('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else for (const type of ['mousePressed', 'mouseReleased']) await carla.manda('Input.dispatchMouseEvent', { type, ...ponto, button: 'left', clickCount: 1 });
    await naFase(m.telao, 'portas', 5000);
    confere(true, 'todos responderam: vai para as portas na hora');
    await naFase(m.telao, 'dica');
    confere((await dicaN()) === k + 1 && (await m.telao.eval('window.__v.faltam.length')) === 4, 'dica nova com todos devendo');
    confere((await valor(ana)) === '', 'a caixa começa vazia na dica nova');
    // toque duplo com todo mundo já respondido: a dica seguinte não perde ninguém
    for (const p of [ana, bruno, davi]) await toca(p, 'passar');
    await dorme(500);
    const p2 = await centro(carla, '[data-a="passar"]');
    for (let i = 0; i < 2; i++) { await aperta(carla, '[data-a="passar"]', { dedo, segura: 30 }).catch(() => {}); await dorme(70); }
    await dorme(500);
    confere((await dicaN()) === k + 2 && (await m.telao.eval(`window.__v.faltam.length`)) === 4, 'toque duplo em "Passar" passa uma dica só' + (p2 ? '' : ' (?)'));
    // Enter responde; o tempo que acaba manda o que estava escrito
    await bruno.escreve('#adv-palpite', 'com enter');
    for (const type of ['keyDown', 'keyUp']) await bruno.manda('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    confere(await aconteceu(bruno, `window.__v.meu && window.__v.meu.texto === 'com enter'`), 'Enter responde');
    if (dedo) {
      await davi.escreve('#adv-palpite', 'no fim do tempo');
      for (const p of [ana, carla]) await toca(p, 'passar');
      await naFase(m.telao, 'portas', 45000);
      confere(await m.telao.eval(`window.__v.portas.errados.some((x) => x.texto === 'no fim do tempo')`), 'o tempo acabou: o palpite escrito foi sozinho');
    }
    falhas.push(...errosDe(m).filter((x) => !/ERR_|Failed to|EventSource|tapado/.test(x)));
    for (const p of m.todos) await p.manda('Page.close').catch(() => {});
    await srv.mata();
  }
} finally {
  await chrome.fecha();
}
console.log(falhas.length ? `${falhas.length} falhas:\n` + falhas.join('\n') : 'sem falhas');
process.exit(falhas.length ? 1 : 0);
