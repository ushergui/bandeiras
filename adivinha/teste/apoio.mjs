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
export async function sobe({ dadosDir = pastaNova(), tempo = relogio(), baralho = BARALHO, porta = 0, sorteio = semente(12345) } = {}) {
  const jogo = criarAdivinha({ baralho, dadosDir, sorteio, ...tempo });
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

// faz uma jogada conforme o que a TV mostra; o que não é jogada é deixar o tempo passar
export function jogador(mesa, srv, semeia = 1, { guardaFicha = false } = {}) {
  const s = semente(semeia);
  return async function jogada() {
    const v = mesa.tv.v, leitor = mesa.de(v.leitor);
    const passa = async (ms) => { srv.tempo.avanca(ms ?? (v.restante ?? 1000) + 1); await assentar(); };
    srv.tempo.avanca(150);
    if (v.fase === 'explica') return mesa.tv.faz('pular');
    if (v.fase === 'escolha') {
      const c = mesa.de(v.vez), fechados = Array.from({ length: v.carta.total }, (_, i) => i + 1).filter((n) => !v.carta.abertas.some((a) => a.n === n));
      if (s() < 0.05) return passa();
      return c.faz('escolher', { numero: fechados[Math.floor(s() * fechados.length)] });
    }
    if (v.fase === 'leitura') return s() < 0.05 ? passa() : leitor.faz('abrir');
    if (v.fase === 'contagem') {
      const comFicha = !guardaFicha && mesa.gente.find((c) => c.v.podeFicha);
      if (comFicha && s() < 0.3) return comFicha.faz('ficha');
    }
    if (['contagem', 'ficha', 'julgar', 'tolerancia', 'ficha_tolerancia'].includes(v.fase)) {
      const r = s();
      if (r < 0.14 + v.carta.abertas.length * 0.02) return leitor.faz('acertou');
      if (r < 0.75) return leitor.faz('errou');
      return passa();
    }
    if (v.fase === 'confirmando') {
      if (s() < 0.1) return leitor.faz('desfazer');
      return s() < 0.5 ? leitor.faz('confirmar') : passa();
    }
    if (v.fase === 'alvo') return s() < 0.1 ? passa() : mesa.de(v.pendencia.quem).faz('alvo', { alvo: v.pendencia.opcoes[Math.floor(s() * v.pendencia.opcoes.length)] });
    if (v.fase === 'dado') return mesa.de(v.pendencia.quem).faz('rolar');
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
  // cada dica que ficou pública passou antes pela leitura de quem lê
  const lidas = new Set();
  for (const c of mesa.gente) for (const m of c.mensagens) if (m.v.secreto?.lendo?.tipo === 'dica') lidas.add(m.v.secreto.lendo.texto.slice(0, 10));
  for (const c of mesa.todos) {
    for (const m of c.mensagens) {
      const v = m.v, souLeitor = v.voce !== 'tv' && v.voce === v.leitor;
      const texto = JSON.stringify(m);
      if (souLeitor) continue;
      assert.equal(v.secreto, undefined, `${c.nome} recebeu o segredo sem ser quem lê`);
      assert.ok(!texto.includes('ACEITA-SECRETA'), `${c.nome} recebeu as respostas aceitas`);
      if (texto.includes('RESPOSTA-SECRETA')) assert.ok(v.resultado && v.resposta, `${c.nome} recebeu a resposta antes da hora (fase ${v.fase})`);
      const abertas = (v.carta?.abertas || []).filter((a) => a.tipo === 'dica').map((a) => a.texto.slice(0, 10));
      for (const marca of texto.match(/DICA-\d\d-\d\d/g) || []) {
        assert.ok(abertas.includes(marca), `${c.nome} recebeu dica fechada ${marca}`);
        assert.ok(lidas.has(marca), `${marca} ficou pública sem passar por quem lê`);
      }
    }
    // o texto cru não traz nada além do que as mensagens trazem
    const marcasNasMensagens = new Set(c.mensagens.flatMap((m) => JSON.stringify(m).match(/(DICA-\d\d-\d\d|RESPOSTA-SECRETA-\d\d)/g) || []));
    for (const marca of c.bruto.match(/(DICA-\d\d-\d\d|RESPOSTA-SECRETA-\d\d)/g) || []) assert.ok(marcasNasMensagens.has(marca));
  }
}
