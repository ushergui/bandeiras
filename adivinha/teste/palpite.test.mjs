import test from 'node:test';
import assert from 'node:assert/strict';
import { julga, vocabulario } from '../servidor/palpite.mjs';
import { PALAVRAS } from '../servidor/palavras.mjs';

const c = (resposta, aceitas = [], parecidas = []) => ({ resposta, aceitas, parecidas, dicas: [{ t: 'nada' }] });
const VOCAB = vocabulario([c('Pato'), c('Cavala'), c('Rio Branco'), c('Austrália')]);
const vale = (t, carta) => assert.ok(julga(t, carta, VOCAB), `"${t}" devia valer`);
const naoVale = (t, carta) => assert.ok(!julga(t, carta, VOCAB), `"${t}" não devia valer`);

test('escrita livre: junto, sem acento, com artigo, como se fala e com erro pequeno', () => {
  const a = c('Albert Einstein');
  for (const t of ['Albert Einstein', 'albert einstein', 'alberteinstein', 'Albert Ainstain', 'albert einsten', 'Alberto Einstein', 'ALBERT  EINSTEIN!']) vale(t, a);
  for (const t of ['um gato', 'o Gato', 'gatos', 'gatp', 'gaot', 'acho que é gato']) vale(t, c('Gato'));
  vale('chicara', c('Xícara')); vale('girasol', c('Girassol')); vale('avião', c('Avião')); vale('aviao', c('Avião')); vale('bicicreta', c('Bicicleta'));
});
test('pela metade, outra palavra ou quase nada não vale', () => {
  for (const t of ['Albert', 'Einstein', 'ein', 'Albert Santos', 'Isaac Newton']) naoVale(t, c('Albert Einstein'));
  vale('Einstein', c('Albert Einstein', ['Einstein']));
  for (const t of ['pato', 'patos', 'um pato', 'ga', 'g', '', '   ', '!!!', 'o']) naoVale(t, c('Gato'));
  naoVale('cavala', c('Cavalo')); naoVale('Rio Franco', c('Rio Preto')); naoVale('Áustria', c('Austrália', [], ['Áustria'])); naoVale('Austrália', c('Áustria'));
  naoVale('rato', c('Gato', [], ['rato'])); naoVale('14 bis', c('15 bis')); vale('14bis', c('14 Bis'));
});
test('com a lista de palavras comuns: uma palavra de verdade nunca vale por outra', () => {
  const v = vocabulario([], PALAVRAS), unicas = [...new Set(PALAVRAS)];
  // plural e diferença só de acento contam como a mesma palavra
  const mesma = (a, b) => julga(a, c(b), new Set()) && a.normalize('NFD').replace(/[^a-z]/g, '').replace(/s$/, '') === b.normalize('NFD').replace(/[^a-z]/g, '').replace(/s$/, '');
  const ruins = [];
  for (const a of unicas) for (const b of unicas) if (a !== b && !mesma(a, b) && julga(a, c(b), v)) ruins.push(a + '→' + b);
  assert.deepEqual(ruins, []);
  for (const [t, r] of [['cachoro', 'Cachorro'], ['elefamte', 'Elefante'], ['borbuleta', 'Borboleta'], ['jirafa', 'Girafa'], ['tubarao', 'Tubarão'], ['bicicletta', 'Bicicleta']]) assert.ok(julga(t, c(r), v), t);
});
