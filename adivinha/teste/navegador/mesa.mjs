// Sala de verdade: deploy/server.mjs, uma TV e os celulares no Chrome, jogando por toques.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dorme } from './cdp.mjs';

const SERVIDOR = fileURLToPath(new URL('../../../deploy/server.mjs', import.meta.url));
export const BARALHO = fileURLToPath(new URL('../baralho-falso.json', import.meta.url));
const livre = () => new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });

export async function servidor({ baralho = BARALHO, dadosDir = mkdtempSync(join(tmpdir(), 'adv-nav-')), porta } = {}) {
  porta = porta || await livre();
  const proc = spawn(process.execPath, [SERVIDOR], { env: { ...process.env, PORT: String(porta), ADIVINHA_BARALHO: baralho, DADOS_DIR: dadosDir, ADIVINHA_HOST: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = '';
  proc.stdout.on('data', (d) => (saida += d)); proc.stderr.on('data', (d) => (saida += d));
  for (let i = 0; !saida.includes('na porta'); i++) { if (i > 500 || proc.exitCode !== null) throw new Error(saida); await dorme(20); }
  return { base: `http://127.0.0.1:${porta}`, porta, dadosDir, saida: () => saida, mata: () => new Promise((ok) => { if (proc.exitCode !== null) return ok(); proc.on('exit', ok); proc.kill(); }) };
}

// só os testes escutam a ligação: fase de cada tela, avisos, surpresa que ficou pela metade
// e um jeito de atrasar as mensagens de um aparelho (window.__segura = true)
export const ESCUTA = `(() => { const R = window.EventSource;
  const guarda = (k, v) => sessionStorage.setItem(k, JSON.stringify(v)), le = (k) => JSON.parse(sessionStorage.getItem(k) || '[]');
  window.__avisos = le('__avisos'); window.__cortes = le('__cortes'); window.__surpresas = le('__surpresas'); window.__presas = [];
  setInterval(() => { const f = document.querySelector('#adv-flash.adv-surpresa:not(.adv-some)'); if (f && !window.__surpresas.includes(f.textContent)) { window.__surpresas.push(f.textContent); guarda('__surpresas', window.__surpresas); } }, 100);
  window.EventSource = function (u) { const f = new R(u); window.__fonte = f; f.addEventListener('message', (ev) => {
    if (window.__segura) { window.__presas.push(ev.data); ev.stopImmediatePropagation(); return; }
    try { const m = JSON.parse(ev.data); if (m.t !== 'estado') return;
      const tab = document.querySelector('#adv-tabuleiro:not(.adv-some)');
      if (tab && window.__v && window.__v.fase === 'fim_carta' && m.v.fase !== 'fim_carta' && document.querySelector('.adv-andando, #adv-flash:not(.adv-some)')) { window.__cortes.push(m.v.cartas); guarda('__cortes', window.__cortes); }
      window.__v = m.v;
      for (const a of m.avisos || []) window.__avisos.push(a.tipo + ':' + (a.evento || a.surpresa || a.motivo || ''));
      guarda('__avisos', window.__avisos);
    } catch (e) {} }); return f; };
  window.__solta = () => { window.__segura = false; for (const data of window.__presas.splice(0)) window.__fonte.dispatchEvent(new MessageEvent('message', { data })); };
  Object.assign(window.EventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 }); })();`;

export async function monta(chrome, srv, nomes, { tv = [1280, 720], cel = [390, 844], antesTv, antesCel } = {}) {
  const telao = await chrome.pagina('tv', ...tv, { antes: antesTv });
  await telao.vai(srv.base + '/adivinha/tv');
  await telao.espera(`document.querySelector('#adv-sala:not(.adv-some)')`);
  const codigo = await telao.eval(`JSON.parse(localStorage.getItem('adv_tv')).codigo`);
  const celulares = [];
  for (const [i, nome] of nomes.entries()) {
    const c = await chrome.pagina(nome, ...cel, { movel: true, antes: antesCel });
    await c.vai(`${srv.base}/adivinha?s=${codigo}`);
    await c.espera(`document.querySelector('#adv-form')`);
    await c.escreve('#adv-nome', nome);
    await c.clica('.adv-bicho', i % 12);
    await c.clica('#adv-form button[type=submit]');
    await c.espera(`document.querySelector('.adv-sala')`);
    celulares.push(c);
  }
  return { telao, celulares, codigo, todos: [telao, ...celulares] };
}

export async function toca(pagina, acao, indice = 0) {
  await dorme(420); // a tela ignora o toque logo depois de trocar
  return pagina.clica(`[data-a="${acao}"]`, indice);
}

export function semente(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// a resposta certa do baralho falso sai do número escrito na própria dica
const CERTA = `(() => { const m = /DICA-(\\d\\d)/.exec(document.querySelector('.adv-agora')?.textContent || ''); return m ? 'resposta secreta ' + m[1] : ''; })()`;

// uma jogada de alguém, olhando só os botões que a pessoa vê; devolve o que tocou
export function jogador(mesa, sorteio, { sabe = 0.2 } = {}) {
  return async () => {
    const vistas = await Promise.all(mesa.celulares.map((c) => c.eval(`[...document.querySelectorAll('button[data-a]')].map((b) => b.getAttribute('data-a'))`)));
    const pode = (a) => vistas.map((l, i) => (l.includes(a) ? i : -1)).filter((i) => i >= 0);
    if (sorteio() < 0.3 && pode('emote').length) await mesa.celulares[pode('emote')[0]].clica('[data-a="emote"]', Math.floor(sorteio() * 8)).catch(() => {});
    for (const acao of ['pular', 'alvo', 'enviar']) {
      const quem = pode(acao);
      if (!quem.length) continue;
      const i = quem[Math.floor(sorteio() * quem.length)], c = mesa.celulares[i], n = vistas[i].filter((a) => a === acao).length;
      if (acao !== 'enviar') { if (await toca(c, acao, Math.floor(sorteio() * n))) return acao; continue; }
      // todos os que devem respondem ao mesmo tempo, como na sala de verdade
      const planos = quem.map(() => sorteio());
      await Promise.all(quem.map(async (q, k) => {
        const cel = mesa.celulares[q];
        if (planos[k] < 0.06) { await toca(cel, 'desistir'); await dorme(500); return toca(cel, 'desistir-sim'); }
        if (planos[k] < 0.4) return toca(cel, 'passar');
        const texto = planos[k] > 1 - sabe ? await cel.eval(CERTA) : 'chute errado ' + 'abcdefghijklm'[q];
        await cel.escreve('#adv-palpite', texto).catch(() => {});
        return toca(cel, 'enviar');
      }));
      return acao;
    }
    await dorme(300);
    return '';
  };
}

export const telaDaTv = (tv) => tv.eval(`document.querySelector('.adv-tela:not(.adv-some)').id`);
export const errosDe = (mesa) => mesa.todos.flatMap((p) => p.erros.map((e) => `${p.nome}: ${e}`).concat((p.tapados || []).map((t) => `${p.nome} tapado: ${t}`)));
