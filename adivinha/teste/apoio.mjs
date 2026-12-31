// Apoio dos testes pela rede: servidor com relógio de mentira, clientes SSE que
// guardam tudo o que recebem, e um jogador automático.
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarAdivinha } from '../servidor/rotas.mjs';

export const BARALHO = fileURLToPath(new URL('./baralho-falso.json', import.meta.url));
export const cartas = JSON.parse(readFileSync(BARALHO, 'utf8'));
export const pastaNova = () => mkdtempSync(join(tmpdir(), 'adv-teste-'));
export const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function relogio() {
  let t = 1_000_000, n = 0;
  const fila = new Map();
  return {
    agora: () => t,
    agendar(fn, ms) { fila.set(++n, { fn, em: t + ms }); return n; },
    cancelar(id) { fila.delete(id); },
    avanca(ms) {
      const ate = t + ms;
      for (;;) {
        const prox = [...fila].filter(([, x]) => x.em <= ate).sort((a, b) => a[1].em - b[1].em)[0];
        if (!prox) break;
        fila.delete(prox[0]); t = Math.max(t, prox[1].em); prox[1].fn();
      }
      t = ate;
    },
  };
}

// o sorteio do servidor tem semente nos testes: o que falhar falha de novo
export async function sobe({ dadosDir = pastaNova(), tempo = relogio(), baralho = BARALHO, vozes, porta = 0, sorteio = semente(12345) } = {}) {
  const jogo = criarAdivinha({ baralho, vozes, dadosDir, sorteio, ...tempo });
  const srv = createServer((req, res) => jogo.tratar(req, res, new URL(req.url, 'http://x').pathname));
  await new Promise((ok) => srv.listen(porta, '127.0.0.1', ok));
  return {
    base: `http://127.0.0.1:${srv.address().port}`, porta: srv.address().port, dadosDir, tempo, jogo,
    async desce() { jogo.fechar(); srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); },
  };
}

export async function posta(base, rota, corpo, cabecalhos = {}) {
  const r = await fetch(`${base}/adivinha/api/${rota}`, { method: 'POST', headers: cabecalhos, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
  const bruto = await r.text();
  let json = null;
  try { json = JSON.parse(bruto); } catch {}
  return { status: r.status, json, bruto };
}

let chegadas = 0;
// espera tudo o que o servidor já escreveu chegar aos clientes
export async function assentar() {
  for (let calmo = 0, antes = -1; calmo < 2;) {
    await dorme(4);
    calmo = chegadas === antes ? calmo + 1 : 0;
    antes = chegadas;
  }
}

export class Cliente {
  constructor(nome) { this.nome = nome; this.mensagens = []; this.bruto = ''; this.v = null; }
  async liga(base, codigo) {
    this.base = base; this.codigo = codigo;
    this.corta = new AbortController();
    const r = await fetch(`${base}/adivinha/api/eventos?codigo=${codigo}&segredo=${this.segredo}`, { signal: this.corta.signal });
    if (r.status !== 200) throw new Error('eventos ' + r.status);
    this.cabecalhos = r.headers;
    const leitor = r.body.getReader(), texto = new TextDecoder();
    let resto = '';
    (async () => {
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) return;
        const pedaco = texto.decode(value, { stream: true });
        this.bruto += pedaco; resto += pedaco; chegadas++;
        let i;
        while ((i = resto.indexOf('\n\n')) >= 0) {
          const bloco = resto.slice(0, i); resto = resto.slice(i + 2);
          if (bloco.startsWith('data: ')) { const m = JSON.parse(bloco.slice(6)); this.mensagens.push(m); this.v = m.v; }
        }
      }
    })().catch(() => {});
    await assentar();
  }
  desliga() { this.corta?.abort(); }
  async faz(tipo, mais = {}) {
    const r = await posta(this.base, 'acao', { codigo: this.codigo, segredo: this.segredo, tipo, fase: this.v.faseId, ...mais });
    this.bruto += r.bruto;
    await assentar();
    return r;
  }
}

export async function monta(srv, n) {
  const tv = new Cliente('tv');
  const s = (await posta(srv.base, 'sala', {})).json;
  tv.segredo = s.segredo; tv.familia = s.familia;
  await tv.liga(srv.base, s.codigo);
  const gente = [];
  for (let i = 0; i < n; i++) {
    srv.tempo.avanca(3000); // dá fôlego ao limite de entradas
    const c = new Cliente('j' + i);
    const r = (await posta(srv.base, 'entrar', { codigo: s.codigo, nome: 'Pessoa ' + i, bicho: 'gato' })).json;
    c.segredo = r.segredo; c.id = r.id;
    await c.liga(srv.base, s.codigo);
    gente.push(c);
  }
  return { tv, gente, codigo: s.codigo, todos: [tv, ...gente], de: (id) => gente.find((c) => c.id === id) };
}

function semente(n) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const certa = (v) => cartas.find((c) => v.carta.dicas.some((d) => c.dicas.some((x) => x.t === d))).resposta;

// responde por todos conforme o que a TV mostra; o que não é resposta é deixar o tempo passar
export function jogador(mesa, srv, semeia = 1, { sabe = 0.09 } = {}) {
  const s = semente(semeia);
  return async function jogada() {
    const v = mesa.tv.v;
    const passa = async (ms) => { srv.tempo.avanca(ms ?? (v.restante ?? 1000) + 1300); await assentar(); };
    srv.tempo.avanca(150);
    if (v.fase === 'explica') return mesa.tv.faz('pular');
    if (v.fase === 'dica') {
      const c = mesa.de(v.faltam[Math.floor(s() * v.faltam.length)]), r = s();
      if (r < 0.03) return passa();
      if (r < sabe) return c.faz('palpite', { texto: certa(v).toLowerCase() });
      if (r > 0.95) return c.faz('desistir');
      return r < 0.5 ? c.faz('palpite', { texto: 'ERRADO-' + c.nome }) : c.faz('passar');
    }
    if (v.fase === 'alvo') return s() < 0.1 ? passa() : mesa.de(v.pendencia.quem).faz('alvo', { alvo: v.pendencia.opcoes[Math.floor(s() * v.pendencia.opcoes.length)] });
    return passa();
  };
}

export async function ate(jogada, mesa, serve, maximo = 6000) {
  for (let i = 0; !serve(mesa.tv.v); i++) {
    if (i > maximo) throw new Error('não chegou lá; fase ' + mesa.tv.v.fase);
    await jogada();
  }
}

// prova do segredo sobre tudo o que um aparelho recebeu
export function confere(mesa, assert) {
  for (const c of mesa.todos) {
    for (const m of c.mensagens) {
      const v = m.v, texto = JSON.stringify(m).toUpperCase();
      assert.ok(!texto.includes('ACEITA-SECRETA'), `${c.nome} recebeu as respostas aceitas`);
      // a única exceção é o próprio palpite, no aparelho de quem escreveu
      const semMeu = JSON.stringify({ ...m, v: { ...v, meu: null } }).toUpperCase();
      if (semMeu.includes('RESPOSTA-SECRETA')) assert.ok(['revelada', 'alvo', 'fim_carta', 'pausada'].includes(v.fase) && v.resposta, `${c.nome} recebeu a resposta antes da hora (fase ${v.fase})`);
      if (v.fase === 'dica') assert.ok(!semMeu.includes('ERRADO-'), `${c.nome} viu palpite alheio antes da hora`);
      const abertas = (v.carta?.dicas || []).map((t) => t.slice(0, 10));
      assert.equal(abertas.length, v.carta ? v.carta.k : 0);
      for (const marca of texto.match(/DICA-\d\d-\d\d/g) || []) assert.ok(abertas.includes(marca), `${c.nome} recebeu dica fechada ${marca}`);
    }
  }
}
