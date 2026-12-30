// Nenhum toque pode sumir porque a tela mudou enquanto o dedo estava nela, e o
// toque duplo não pode acertar o botão que acabou de aparecer.
//   node adivinha/teste/navegador/toques.mjs [rodadas]
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, monta, toca, errosDe, ESCUTA } from './mesa.mjs';
import { prepara, naFase } from './preparada.mjs';

const RODADAS = Number(process.argv[2]) || 3;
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

  for (const [como, dedo] of COMO) for (let r = 1; r <= RODADAS; r++) {
    console.log(`partida, ${como}, rodada ${r}: alguém cai e volta enquanto o dedo está no botão`);
    // o nº 1 da carta é "volta 5"; uma quarta pessoa só olha e é ela quem cai
    const c = await prepara(chrome, (e, papel) => {
      const i = e.carta.itens.findIndex((x) => x.evento === 'voltar');
      e.carta.itens.unshift(...e.carta.itens.splice(i, 1));
      // quem começa na vez passa a vez no meio e aí pode usar a ficha
      e.jogadores[papel.vez].fichas = 1;
      e.jogadores[papel.vez].pos = 10;
    }, { nomes: ['Ana', 'Bruno', 'Carla', 'Davi'] });
    const ids = await Promise.all(c.celulares.map((x) => x.eval('window.__v && window.__v.voce')));
    const olha = c.celulares[ids.findIndex((id) => ![c.papel.leitor, c.papel.vez, c.papel.outro].includes(id))];
    const cai = async () => {
      await olha.vai('about:blank'); await dorme(150);
      await olha.vai(c.volta); await olha.espera('window.__v'); await dorme(150);
    };
    const leitor = c.de('leitor'), vez = c.de('vez');
    const tenta = async (p, seletor, espera, nome) => {
      await dorme(500);
      await aperta(p, seletor, { dedo, durante: cai });
      confere(await aconteceu(c.telao, espera), nome);
    };
    // toque duplo: dois toques seguidos no mesmo ponto
    const duplo = async (p, seletor) => { await dorme(500); const ponto = await centro(p, seletor); await aperta(p, seletor, { dedo, segura: 30 }); await dorme(90);
      if (dedo) { await p.manda('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] }); await dorme(30); await p.manda('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else for (const type of ['mousePressed', 'mouseReleased']) await p.manda('Input.dispatchMouseEvent', { type, ...ponto, button: 'left', clickCount: 1 });
      await dorme(900); };

    await tenta(vez, '[data-a="escolher"][data-v="1"]', `window.__v.fase === 'leitura'`, 'escolher o número');
    await duplo(leitor, '[data-a="abrir"]');
    confere((await c.telao.eval('window.__v.fase')) === 'alvo', 'toque duplo em "Abrir na TV" só abre');
    await tenta(vez, '[data-a="alvo"]', `window.__v.fase !== 'alvo'`, 'escolher o alvo');
    await naFase(c.telao, 'escolha');
    // passou a vez: a nova pessoa escolhe uma dica
    const agora = await c.telao.eval('window.__v.vez');
    const daVez = c.celulares[ids.indexOf(agora)];
    await dorme(500);
    await duplo(daVez, '[data-a="escolher"][data-v="2"]');
    confere((await c.telao.eval(`window.__v.fase + ':' + window.__v.carta.escolhido`)) === 'leitura:2', 'toque duplo num número escolhe um só');
    await tenta(leitor, '[data-a="abrir"]', `window.__v.fase === 'contagem'`, '"Abrir na TV"');
    await tenta(vez, '[data-a="ficha"]', `window.__v.fase === 'ficha'`, 'usar a ficha');
    await tenta(leitor, '[data-a="errou"]', `window.__v.fase !== 'ficha'`, '"Errou" depois da ficha');
    await naFase(c.telao, 'confirmando', 3000).catch(() => {});
    if ((await c.telao.eval('window.__v.fase')) === 'confirmando') await toca(leitor, 'confirmar');
    await c.telao.espera(`['contagem', 'escolha'].includes(window.__v.fase)`, 8000);
    await c.telao.espera(`window.__v.fase === 'contagem' || window.__v.fase === 'escolha'`);
    if ((await c.telao.eval('window.__v.fase')) === 'escolha') {
      const q = c.celulares[ids.indexOf(await c.telao.eval('window.__v.vez'))];
      await toca(q, 'escolher', 5); await naFase(c.telao, 'leitura'); await toca(leitor, 'abrir');
      await c.telao.espera(`['contagem', 'escolha', 'alvo'].includes(window.__v.fase)`);
    }
    if ((await c.telao.eval('window.__v.fase')) === 'contagem') await tenta(leitor, '[data-a="acertou"]', `['confirmando', 'revelada', 'fim_carta'].includes(window.__v.fase)`, '"Acertou"');
    falhas.push(...errosDe(c.mesa).filter((x) => !/ERR_|Failed to|EventSource|tapado/.test(x)));
    for (const p of c.mesa.todos) await p.manda('Page.close').catch(() => {});
    await c.srv.mata();
  }

  console.log('toque que atravessa uma mudança de fase não vale; "Jogar de novo" na TV');
  {
    let fim;
    const c = await prepara(chrome, (e, papel) => { fim = e.tabuleiro.fim; e.jogadores[papel.outro].fichas = 1; e.jogadores[papel.outro].pos = fim - 1; e.carta.itens.sort((a, b) => (a.dica === undefined) - (b.dica === undefined)); });
    await dorme(500);
    await aperta(c.de('vez'), '[data-a="escolher"][data-v="1"]'); await naFase(c.telao, 'leitura');
    await toca(c.de('leitor'), 'abrir'); await naFase(c.telao, 'contagem'); await dorme(600);
    await aperta(c.de('leitor'), '[data-a="errou"]', { dedo: true, durante: async () => { await c.de('outro').clica('[data-a="ficha"]'); await naFase(c.telao, 'ficha'); await dorme(150); } });
    await dorme(800);
    confere((await c.telao.eval('window.__v.fase')) === 'ficha', '"Errou" apertado antes da ficha não derruba o palpite da ficha');
    await toca(c.de('leitor'), 'acertou'); await naFase(c.telao, 'confirmando', 3000).catch(() => {});
    if ((await c.telao.eval('window.__v.fase')) === 'confirmando') await toca(c.de('leitor'), 'confirmar');
    await naFase(c.telao, 'podio', 40000);
    await dorme(1500);
    await aperta(c.telao, '#adv-denovo', { durante: async () => { await c.de('outro').vai('about:blank'); await dorme(400); } });
    confere(await aconteceu(c.telao, `window.__v.fase === 'sala'`), '"Jogar de novo" na TV com alguém saindo no meio');
    for (const p of c.mesa.todos) await p.manda('Page.close').catch(() => {});
    await c.srv.mata();
  }
} finally {
  await chrome.fecha();
}
console.log(falhas.length ? `${falhas.length} falhas:\n` + falhas.join('\n') : 'sem falhas');
process.exit(falhas.length ? 1 : 0);
