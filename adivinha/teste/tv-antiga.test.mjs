// A TV é uma LG antiga: os arquivos que ela carrega ficam em ES5 e sem CSS novo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const le = (a) => readFileSync(new URL('../telas/' + a, import.meta.url), 'utf8');
// tira comentários e textos, para procurar só no código
const codigo = (s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, (x) => (x[0] === '/' ? ' ' : "''"));
const NOVO = [/=>/, /\b(let|const|async|await)\s/, /`/, /\bclass\s+[A-Z]/, /\.\.\./, /\bfor\s*\([^;)]*\sof\s/,
  /\.(includes|find|findIndex|startsWith|endsWith|padStart|repeat|closest|remove|append|prepend)\(/, /Object\.(assign|entries|values)|Array\.from|Number\.is|URLSearchParams|querySelectorAll\([^()]*\)\.forEach|new (Promise|Set|Map)\b|\bfetch\(/];
const CSS_NOVO = [/display\s*:\s*(inline-)?(grid|flex)/, /(^|[;{\s])gap\s*:/, /\bclamp\(|\bmin\(|\bmax\(/, /(^|[;{\s])inset\s*:/, /(^|[;{\s])aspect-ratio\s*:/, /var\(--/];

test('os scripts da TV são ES5', () => {
  for (const a of ['comum.js', 'figuras.js', 'tabuleiro.js', 'tv.js']) {
    const linhas = codigo(le(a)).split('\n');
    for (const r of NOVO) linhas.forEach((l, i) => assert.ok(!r.test(l), `${a}:${i + 1} ${r}: ${l.trim().slice(0, 100)}`));
  }
});

test('o CSS da TV não usa o que a LG não entende', () => {
  const css = le('tv.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const r of CSS_NOVO) assert.doesNotMatch(css, r);
  // animação e transformação precisam do par -webkit-
  // os @keyframes sem prefixo são para navegador novo; cada um precisa do irmão -webkit-
  const QUADROS = /@keyframes\s+([\w-]+)\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g;
  for (const [, nome] of css.matchAll(QUADROS)) assert.ok(css.includes('@-webkit-keyframes ' + nome), nome);
  for (const [bloco] of css.replace(QUADROS, '').matchAll(/[^{}]+\{[^{}]*\}/g)) {
    for (const p of ['transform', 'animation', 'transition']) {
      if (new RegExp(`(^|[;{\\s])${p}\\s*:`).test(bloco)) assert.match(bloco, new RegExp(`-webkit-${p}\\s*:`), bloco.trim().slice(0, 90));
    }
  }
});
