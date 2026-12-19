import test from 'node:test';
import assert from 'node:assert/strict';
import { runValidation, summarize } from '../tools/battle-validate.mjs';

// Compara a estimativa por médias com 400 lutas simuladas por combate, em 6 níveis, 4 tamanhos de grupo e as 4
// dificuldades. As fichas são inventadas (tests/helpers/battle-fixtures.mjs). Os números são impressos e vão
// para docs/BATALHA-VALIDACAO.md. O teste falha se a estimativa piorar.
test('a estimativa acompanha a simulação quando as criaturas atacam ao acaso', () => {
  const s = summarize(runValidation({ foePolicy: 'random' }));
  console.log(`# validação (ao acaso): ${s.n} combates, mesma faixa ${(s.exact * 100).toFixed(0)}%, até uma faixa ${(s.within1 * 100).toFixed(0)}%, erro médio ${(s.mae * 100).toFixed(1)} pontos, vitória ${(s.winAgreement * 100).toFixed(0)}%, correlação ${s.correlation.toFixed(3)}`);
  assert.ok(s.exact >= 0.8, `mesma faixa ${s.exact}`);
  assert.ok(s.within1 >= 0.97, `até uma faixa ${s.within1}`);
  assert.ok(s.mae <= 0.06, `erro médio ${s.mae}`);
  assert.ok(s.winAgreement >= 0.9, `vitória ${s.winAgreement}`);
  assert.ok(s.correlation >= 0.95, `correlação ${s.correlation}`);
});
test('com as criaturas focando o alvo mais ferido a estimativa ainda ordena certo, mas subestima o perigo', () => {
  const s = summarize(runValidation({ foePolicy: 'focus' }));
  assert.ok(s.within1 >= 0.95 && s.correlation >= 0.93);
  assert.ok(s.meanSimulation > s.meanEstimate, 'a estimativa é otimista com foco de fogo');
});
test('as dificuldades do livro saem em ordem crescente na simulação', () => {
  const s = summarize(runValidation({ foePolicy: 'random' })).byDifficulty;
  for (let i = 1; i < s.length; i++) { assert.ok(s[i].simDrain > s[i - 1].simDrain); assert.ok(s[i].winRate <= s[i - 1].winRate + 1e-9); assert.ok(s[i].estDrain > s[i - 1].estDrain); }
});
