// Partidas inteiras, só por toques, com o servidor de verdade.
//   node adivinha/teste/navegador/partidas.mjs [quantas pessoas…]
// Em cada fase nova recarrega a TV e um celular; a toda hora procura a resposta
// onde ela não pode estar; no fim joga de novo sem recarregar a TV.
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, monta, jogador, semente, toca, errosDe } from './mesa.mjs';

const MESAS = process.argv.slice(2).map(Number).filter(Boolean);
const NOMES = ['Ana', 'Bruno', 'Carla', 'Davi', 'Eva', 'Fabio', 'Gil', 'Heloisa', 'Iris', 'Joao', 'Lia', 'Manu', 'Nina'];
// só o teste escuta a ligação, para saber em que fase cada tela está
const ESCUTA = `(() => { const R = window.EventSource; window.__avisos = JSON.parse(sessionStorage.getItem('__avisos') || '[]');
  window.EventSource = function (u) { const f = new R(u); f.addEventListener('message', (ev) => { try { const m = JSON.parse(ev.data); if (m.t === 'estado') { window.__v = m.v; for (const a of m.avisos || []) window.__avisos.push(a.tipo + ':' + (a.evento || a.surpresa || a.motivo || '')); sessionStorage.setItem('__avisos', JSON.stringify(window.__avisos)); } } catch (e) {} }); return f; };
  Object.assign(window.EventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 }); })();`;
const TELA = { sala: 'adv-sala', explica: 'adv-explica', podio: 'adv-podio' };

const problemas = [];
const ruim = (m) => { problemas.push(m); console.log('✖ ' + m); };

async function vazou(mesa) {
  const vistas = await Promise.all(mesa.celulares.map((c) => c.eval('window.__v && window.__v.secreto ? window.__v.secreto.resposta : null')));
  const resposta = vistas.find(Boolean);
  if (!resposta) return;
  for (const p of mesa.todos) {
    const [aberta, fase, achou] = await p.eval(`[!!(window.__v && window.__v.resposta), window.__v && window.__v.fase, document.documentElement.outerHTML.includes(${JSON.stringify(resposta)})]`);
    if (achou && !aberta) ruim(`resposta na tela de ${p.nome} antes da hora (fase ${fase})`);
  }
}

async function recarrega(p, ehTv, fase) {
  await p.recarrega();
  try {
    await p.espera('window.__v', 8000);
    await dorme(250);
    if (ehTv) {
      const [tela, f] = await p.eval(`[document.querySelector('.adv-tela:not(.adv-some)').id, window.__v.fase]`);
      const certas = TELA[f] ? [TELA[f]] : ['adv-carta', 'adv-tabuleiro'];
      if (!certas.includes(tela)) ruim(`TV recarregada na fase ${f} mostrou ${tela}`);
    } else if (await p.eval(`!!document.getElementById('adv-form')`)) ruim(`${p.nome} recarregou em ${fase} e voltou ao formulário`);
  } catch (e) { ruim(`recarga de ${p.nome} na fase ${fase}: ${e.message}`); }
}

async function partida(mesa, sorteio, fases, rotulo) {
  const jogada = jogador(mesa, sorteio), t0 = Date.now();
  if (!fases.has('sala')) { fases.add('sala'); await recarrega(mesa.telao, true, 'sala'); await recarrega(mesa.celulares[1], false, 'sala'); }
  await toca(mesa.celulares[0], 'duracao', 0);
  await toca(mesa.celulares[0], 'comecar');
  await mesa.telao.espera(`window.__v && window.__v.fase !== 'sala'`);
  let passos = 0, iconesAMais = false;
  while (Date.now() - t0 < 600000) {
    const [fase, tela] = await mesa.telao.eval(`[window.__v.fase, document.querySelector('.adv-tela:not(.adv-some)').id]`);
    if (!fases.has(fase)) {
      fases.add(fase);
      await recarrega(mesa.telao, true, fase);
      await recarrega(mesa.celulares[Math.floor(sorteio() * mesa.celulares.length)], false, fase);
    }
    if (fase === 'podio') return (Date.now() - t0) / 1000;
    if (tela === 'adv-tabuleiro' && !iconesAMais) {
      const [icones, vistas] = await mesa.telao.eval(`[document.querySelectorAll('#adv-mapa .adv-casa i').length, Object.keys(window.__v.tabuleiro.casas).length]`);
      if (icones > vistas) { iconesAMais = true; ruim(`${rotulo}: o mapa mostra ${icones} surpresas e a partida só abriu ${vistas}`); }
    }
    if (passos++ % 3 === 0) await vazou(mesa);
    await jogada();
  }
  ruim(`${rotulo}: não chegou ao pódio em 10 min`);
  return 600;
}

const chrome = await abreChrome(), srv = await servidor();
try {
  for (const n of MESAS.length ? MESAS : [2, 4, 12]) {
    const sorteio = semente(n * 7), fases = new Set();
    const mesa = await monta(chrome, srv, NOMES.slice(0, n), { antesTv: ESCUTA, antesCel: ESCUTA });
    const s1 = await partida(mesa, sorteio, fases, `${n} pessoas`);
    await dorme(3500);
    await mesa.telao.clica('#adv-denovo');
    await mesa.telao.espera(`window.__v.fase === 'sala'`);
    for (const c of mesa.celulares) await c.espera(`document.querySelector('.adv-sala')`);
    const s2 = await partida(mesa, sorteio, new Set(['sala', 'explica']), `${n} pessoas, de novo`);
    const avisos = [...new Set(await mesa.telao.eval('window.__avisos'))].sort();
    console.log(`${n} pessoas: ${Math.round(s1)} s e, jogando de novo, ${Math.round(s2)} s\n  fases recarregadas: ${[...fases].join(' ')}\n  avisos que a TV recebeu: ${avisos.join(' ')}`);
    for (const e of errosDe(mesa).slice(0, 8)) ruim(e);
    for (const p of mesa.todos) await p.manda('Page.close').catch(() => {});
  }
} finally {
  await chrome.fecha(); await srv.mata();
}
console.log(`${problemas.length} problemas`);
process.exit(problemas.length ? 1 : 0);
