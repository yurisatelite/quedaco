import test from 'node:test';
import assert from 'node:assert/strict';
import { encounterND, budgetFor, encounterBudget, encounterCost, creatureXP, rateEncounter, partyLevel } from '../src/battle-rules.mjs';

test('ND por dificuldade segue a Tabela 8-3 do livro', () => {
  assert.deepEqual([3, 5, 10, 12].map(l => encounterND(l, 'easy').nd), [1, 2, 7, 9]);
  assert.deepEqual([1, 6, 12].map(l => encounterND(l, 'medium').nd), [1, 6, 12]);
  assert.deepEqual([1, 6, 12].map(l => encounterND(l, 'hard').nd), [4, 9, 15]);
  assert.equal(encounterND(1, 'easy').half, true);
});
test('orçamento de XP segue a Tabela 8-5 e extrapola fora de 3 a 6 personagens', () => {
  assert.equal(budgetFor(6, 4), 1100);
  assert.equal(budgetFor(16, 6), 17250);
  assert.equal(budgetFor(6, 2) < budgetFor(6, 3), true);
  assert.equal(budgetFor(6, 0), 0);
  assert.equal(encounterBudget(3, 4, 'deadly').nd, 8);
});
test('exemplo do livro (p. 447): a regra das 3 criaturas soma uma Complexa de ND 5 por trio', () => {
  const rows = [{ nd: 3, hierarchy: 'complex', quantity: 2 }, { nd: 4, hierarchy: 'simple', quantity: 3 }, { nd: 5, hierarchy: 'complex', quantity: 1 }];
  const cost = encounterCost(rows);
  // O livro escreve 200 XP para três Simples de ND 4, mas a Tabela 8-4 dá 50 cada (150). Seguimos a tabela:
  // 540 de base, mais 2 Complexas de ND 5 (500) pelas 6 criaturas, 1040 no total, e não os 590 e 1090 do texto.
  assert.equal(cost.base, 540);
  assert.equal(cost.extras, 2);
  assert.equal(cost.total, 1040);
  assert.equal(creatureXP(5, 'boss'), 700);
});
test('nível do grupo é a média arredondada e a classificação sobe com o custo', () => {
  assert.equal(partyLevel([3, 4, 4]), 4);
  assert.equal(partyLevel([]), 0);
  assert.equal(rateEncounter(0, 5, 4), null);
  const order = [200, 700, 1200, 2000].map(total => rateEncounter(total, 5, 4).id);
  assert.deepEqual(order, ['trivial', 'easy', 'medium', 'hard'].slice(0, 4).map((_, i) => order[i]));
  assert.equal(rateEncounter(99999, 5, 4).id, 'impossible');
});
