// Pausas, entrada no meio, "voltar" do navegador e sair, numa sala de verdade.
//   node adivinha/teste/navegador/pausas.mjs [pasta-das-fotos]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { abreChrome, dorme } from './cdp.mjs';
import { servidor, monta, toca, errosDe } from './mesa.mjs';

const FOTOS = process.argv[2];
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const falhas = [];
const texto = (p) => p.eval('document.body.innerText.replace(/\\s+/g, " ")');
async function ve(p, rotulo, nome) {
  await dorme(500);
  const t = await texto(p);
  console.log(`${rotulo}\n   ${t.slice(0, 230)}`);
  if (FOTOS && nome) await p.foto(join(FOTOS, nome + '.png'));
  return t;
}
const pausada = (tv) => tv.espera(`document.querySelector('#adv-pausa:not(.adv-some)')`, 20000);
const andando = (tv) => tv.espera(`!document.querySelector('#adv-pausa:not(.adv-some)')`, 20000);

const chrome = await abreChrome();
let srv = await servidor();
try {
  const mesa = await monta(chrome, srv, ['Ana', 'Bruno', 'Carla']);
  const { telao, celulares, codigo } = mesa;
  await toca(celulares[0], 'comecar');
  await toca(celulares[0], 'pular');
  await telao.espera(`document.querySelector('#adv-carta:not(.adv-some)')`, 20000);
  await dorme(500);
  const outros = celulares.slice(1);
  const volta = `${srv.base}/adivinha?s=${codigo}`;

  // quem cai não segura a mesa: os outros passam e a dica anda
  await telao.espera(`window.__v ? true : document.querySelector('#adv-estado').textContent.length > 1`);
  await celulares[2].vai('about:blank');
  await dorme(4600);
  const dica = await telao.eval(`document.getElementById('adv-qual').textContent`);
  await toca(celulares[0], 'passar'); await toca(celulares[1], 'passar');
  await telao.espera(`document.getElementById('adv-qual').textContent !== ${JSON.stringify(dica)}`, 4000).catch(() => falhas.push('quem caiu segurou a dica'));
  await celulares[2].vai(volta);
  await celulares[2].espera(`document.getElementById('adv-palpite')`).catch(() => falhas.push('quem caiu não voltou a responder'));
  await ve(celulares[2], 'voltou depois de cair (celular)', 'voltou');

  const novo = await chrome.pagina('Davi', 390, 844, { movel: true });
  await novo.vai(volta);
  await novo.espera(`document.querySelector('#adv-form')`);
  await novo.escreve('#adv-nome', 'Davi');
  await novo.clica('#adv-form button[type=submit]');
  await novo.espera(`!document.querySelector('#adv-form')`);
  await ve(novo, 'entrou no meio (celular)', 'entrada-no-meio');
  mesa.todos.push(novo);

  // o "voltar" do navegador não tira da partida
  await celulares[0].eval('history.back()');
  await dorme(600);
  if (await celulares[0].eval(`!!document.getElementById('adv-form') || location.pathname !== '/adivinha'`)) falhas.push('o voltar tirou da partida');

  // sair pede confirmação; "Ficar" não sai
  await toca(novo, 'sair');
  await ve(novo, 'pedido para sair', 'sair');
  await toca(novo, 'ficar');
  if (await novo.eval(`!!document.getElementById('adv-form')`)) falhas.push('"Ficar" saiu da partida');

  // o servidor reinicia: todos voltam sozinhos, com um tempo para se achar
  const { porta, dadosDir } = srv;
  await srv.mata();
  await ve(telao, 'servidor parado (TV)', 'sem-rede');
  await ve(outros[0], 'servidor parado (celular)');
  srv = await servidor({ porta, dadosDir });
  await telao.espera(`!document.querySelector('#adv-rede:not(.adv-some)')`, 30000);
  await ve(telao, 'servidor de volta (TV)', 'voltando');
  await andando(telao);
  await ve(telao, 'partida retomada (TV)');

  // sobra uma pessoa só
  for (const c of [celulares[1], celulares[2], novo]) await c.vai('about:blank');
  await pausada(telao);
  await ve(telao, 'sobrou uma pessoa (TV)', 'pausa-sozinho');
  // o servidor fora do ar de propósito gera avisos de rede no console: só exceções contam
  falhas.push(...errosDe(mesa).filter((e) => !/ERR_|Failed to|EventSource|50\d|429/.test(e)));
} finally {
  await chrome.fecha(); await srv.mata();
}
console.log(falhas.length ? '✖ ' + falhas.join('\n✖ ') : 'sem problemas');
process.exit(falhas.length ? 1 : 0);
