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

// uma jogada de alguém, olhando só os botões que a pessoa vê; devolve o que tocou
export function jogador(mesa, sorteio) {
  const PRIORIDADE = ['pular', 'alvo', 'rolar', 'abrir', 'escolher', 'ficha', 'desfazer', 'confirmar', 'acertou', 'errou'];
  return async () => {
    const vistas = await Promise.all(mesa.celulares.map((c) => c.eval(`[...document.querySelectorAll('button[data-a]')].map((b) => b.getAttribute('data-a'))`)));
    const pode = (a) => vistas.map((l, i) => (l.includes(a) ? i : -1)).filter((i) => i >= 0);
    for (const acao of PRIORIDADE) {
      let quem = pode(acao);
      if (!quem.length) continue;
      if (acao === 'ficha' && sorteio() > 0.25) continue;
      if (acao === 'desfazer' && sorteio() > 0.08) continue;
      if (acao === 'acertou' && sorteio() > 0.3) continue;
      const i = quem[Math.floor(sorteio() * quem.length)], n = vistas[i].filter((a) => a === acao).length;
      if (await toca(mesa.celulares[i], acao, Math.floor(sorteio() * n))) return acao;
    }
    await dorme(400);
    return '';
  };
}

export const telaDaTv = (tv) => tv.eval(`document.querySelector('.adv-tela:not(.adv-some)').id`);
export const errosDe = (mesa) => mesa.todos.flatMap((p) => p.erros.map((e) => `${p.nome}: ${e}`).concat((p.tapados || []).map((t) => `${p.nome} tapado: ${t}`)));
