// Chrome sem janela controlado pelo protocolo de depuração, sem instalar nada.
// Cada aparelho tem o seu perfil (localStorage próprio), como numa sala de verdade.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const CHROMES = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'];

export async function abreChrome() {
  const exe = CHROMES.find((c) => c && existsSync(c));
  if (!exe) throw new Error('Chrome não encontrado: defina a variável CHROME');
  const perfil = mkdtempSync(join(tmpdir(), 'adv-chr-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--mute-audio', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  const porta = join(perfil, 'DevToolsActivePort');
  for (let i = 0; !existsSync(porta) || readFileSync(porta, 'utf8').split('\n').length < 2; i++) { if (i > 300) throw new Error('o Chrome não abriu'); await dorme(50); }
  const [num, caminho] = readFileSync(porta, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${num}${caminho}`);
  await new Promise((ok, ruim) => { ws.onopen = ok; ws.onerror = ruim; });
  let id = 0;
  const esperas = new Map(), paginas = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id) { const e = esperas.get(m.id); esperas.delete(m.id); if (e) (m.error ? e.ruim(new Error(e.metodo + ': ' + m.error.message)) : e.ok(m.result)); return; }
    paginas.get(m.sessionId)?.evento(m.method, m.params);
  };
  const manda = (metodo, params = {}, sessionId) => new Promise((ok, ruim) => { esperas.set(++id, { ok, ruim, metodo }); ws.send(JSON.stringify({ id, method: metodo, params, sessionId })); });

  async function pagina(nome, largura, altura, { movel = false, antes } = {}) {
    const { browserContextId } = await manda('Target.createBrowserContext');
    const { targetId } = await manda('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await manda('Target.attachToTarget', { targetId, flatten: true });
    const p = new Pagina(nome, (m, x) => manda(m, x, sessionId));
    paginas.set(sessionId, p);
    for (const d of ['Runtime', 'Page', 'Network']) await p.manda(`${d}.enable`);
    await p.tamanho(largura, altura, movel);
    if (antes) await p.manda('Page.addScriptToEvaluateOnNewDocument', { source: antes });
    return p;
  }
  async function fecha() {
    try { await manda('Browser.close'); } catch {}
    ws.close(); proc.kill();
    for (let i = 0; i < 20; i++) { try { rmSync(perfil, { recursive: true, force: true }); return; } catch { await dorme(200); } }
  }
  return { pagina, fecha };
}

export class Pagina {
  constructor(nome, manda) { this.nome = nome; this.manda = manda; this.erros = []; this.pedidos = []; }
  evento(metodo, p) {
    if (metodo === 'Runtime.exceptionThrown') this.erros.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    if (metodo === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) this.erros.push(p.args.map((a) => a.value ?? a.description).join(' '));
    if (metodo === 'Network.requestWillBeSent') this.pedidos.push(p.request.url);
    if (metodo === 'Network.responseReceived' && p.response.status >= 400 && p.response.url.includes('127.0.0.1') && !p.response.url.includes('/api/acao')) this.erros.push(`${p.response.status} ${p.response.url}`);
  }
  async tamanho(largura, altura, movel = false) {
    await this.manda('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: movel });
    this.largura = largura; this.altura = altura;
  }
  async vai(url) { await this.manda('Page.navigate', { url }); await this.espera('document.readyState === "complete"'); }
  async recarrega() { await this.manda('Page.reload'); await dorme(150); await this.espera('document.readyState === "complete"'); }
  async eval(expr) {
    const r = await this.manda('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`${this.nome}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
  async espera(expr, ms = 15000) {
    const ate = Date.now() + ms;
    for (;;) {
      try { if (await this.eval(expr)) return; } catch (e) { if (Date.now() > ate) throw e; }
      if (Date.now() > ate) throw new Error(`${this.nome}: não aconteceu: ${expr}`);
      await dorme(60);
    }
  }
  // toque de verdade no meio do elemento; recusa se outra coisa estiver por cima
  async clica(seletor, indice = 0) {
    const r = await this.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(seletor)})[${indice}]; if (!e) return null;
      e.scrollIntoView({ block: 'nearest' }); const c = e.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2;
      const em = document.elementFromPoint(x, y); return { x, y, livre: !!em && (e === em || e.contains(em)), por: em && (em.id || em.className) }; })()`);
    if (!r) return false;
    if (!r.livre) { this.tapados = (this.tapados || []).concat(`${seletor} por ${r.por}`); return false; }
    await this.manda('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await this.manda('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    return true;
  }
  async escreve(seletor, texto) {
    await this.eval(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}); e.value = ''; e.focus(); })()`);
    await this.manda('Input.insertText', { text: texto });
  }
  async foto(arquivo) {
    const { data } = await this.manda('Page.captureScreenshot', { format: 'png' });
    writeFileSync(arquivo, Buffer.from(data, 'base64'));
  }
}
