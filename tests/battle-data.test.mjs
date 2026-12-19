import test from 'node:test';
import assert from 'node:assert/strict';
import { averageFormula, multiattackCount, buildStats, buildBaseline, prepareEnemies, assessQuality } from '../src/battle-data.mjs';
import { makeLibrary } from './helpers/battle-fixtures.mjs';

test('média de fórmulas de dado', () => {
  assert.equal(averageFormula('2d6 + 3'), 10);
  assert.equal(averageFormula('1d8 + @str', { str: 4 }), 8.5);
  assert.equal(averageFormula('1d8[cortante]'), 4.5);
  assert.ok(Number.isNaN(averageFormula('algo estranho')));
  assert.ok(Number.isNaN(averageFormula('1d6 + @nada')));
  assert.ok(Number.isNaN(averageFormula('alert(1)')));
});
test('lê a quantidade de ataques do texto da ficha', () => {
  assert.equal(multiattackCount('<p>A criatura realiza 3 ataques de Chicotada.</p>'), 3);
  assert.equal(multiattackCount('realiza dois ataques'), 2);
  assert.equal(multiattackCount('Ataca uma vez.'), 0);
});
test('ficha completa não gera avisos; ficha sem vida ou sem ataque é marcada como incompleta', () => {
  const ok = buildStats({ kind: 'npc', hierarchy: 'complex', hp: 50, dr: 1, protections: [12, 12, 14], best: 3, proficiency: 2, attacks: [{ value: 8 }, { value: 40, limited: true }] });
  assert.equal(ok.complete, true); assert.equal(ok.exact, true); assert.equal(ok.stats.damage, 8); assert.equal(ok.stats.bonus, 5);
  const bad = buildStats({ kind: 'npc', hierarchy: 'complex', hp: 0, protections: [], best: 3, proficiency: 2, attacks: [] });
  assert.equal(bad.complete, false);
  assert.deepEqual(bad.issues.map(i => i.code).sort(), ['damage', 'hp', 'protection']);
  assert.equal(buildStats({ kind: 'npc', hierarchy: 'simple', hp: 0, protections: [10], best: 2, proficiency: 2, attacks: [{ value: 3 }] }).complete, true, 'Simples tem 1 PV pela regra');
  assert.equal(buildStats({ kind: 'npc', hierarchy: 'boss', hp: 100, protections: [10], best: 2, proficiency: 2, attacks: [{ value: 3 }] }).stats.turns, 3);
});
test('ficha incompleta recebe a mediana do ND, ou fica de fora, e o aviso nunca é silencioso', () => {
  const library = makeLibrary(5), baseline = buildBaseline(library);
  const broken = buildStats({ kind: 'npc', hierarchy: 'complex', hp: 0, protections: [12], best: 3, proficiency: 2, attacks: [] });
  const row = { name: 'Quebrado', nd: 6, hierarchy: 'complex', quantity: 2, ...broken };
  const prepared = prepareEnemies([row], baseline);
  assert.equal(prepared.enemies.length, 1); assert.ok(prepared.enemies[0].hp > 0 && prepared.enemies[0].damage > 0);
  assert.equal(prepared.filled[0].name, 'Quebrado');
  const lonely = prepareEnemies([{ ...row, nd: 6 }], buildBaseline([]));
  assert.equal(lonely.enemies.length, 0); assert.equal(lonely.excluded.length, 1);
  const quality = assessQuality({ filled: prepared.filled, excluded: lonely.excluded });
  assert.equal(quality.level, 'low'); assert.match(quality.lines.join(' '), /Quebrado/);
  assert.equal(assessQuality({}).level, 'high');
});

test('Simples com PV alto na ficha usa o PV da ficha e avisa; item `minion` vale como Simples', async () => {
  const { estimate, simulate } = await import('../src/battle-model.mjs');
  const big = buildStats({ kind: 'npc', hierarchy: 'simple', hp: 40, protections: [10], best: 2, proficiency: 2, attacks: [{ value: 5 }] });
  assert.equal(big.complete, true); assert.ok(big.issues.some(i => i.code === 'simplehp'));
  const one = buildStats({ kind: 'npc', hierarchy: 'simple', hp: 1, protections: [10], best: 2, proficiency: 2, attacks: [{ value: 5 }] });
  assert.equal(one.issues.some(i => i.code === 'simplehp'), false);
  const hero = { name: 'H', hp: 60, dr: 0, protection: 14, bonus: 6, damage: 10, attacks: 1, turns: 1, simple: false };
  const a = estimate([hero, hero], [{ ...big.stats, quantity: 3 }]), b = estimate([hero, hero], [{ ...one.stats, quantity: 3 }]);
  assert.ok(a.rounds > b.rounds, 'Simples com 40 PV demoram mais para cair');
  assert.ok(simulate([hero, hero], [{ ...big.stats, quantity: 3 }], { runs: 50 }).rounds > simulate([hero, hero], [{ ...one.stats, quantity: 3 }], { runs: 50 }).rounds);
  const mismatch = buildStats({ kind: 'npc', hierarchy: 'complex', itemHierarchy: 'simple', hp: 30, protections: [10], best: 2, proficiency: 2, attacks: [{ value: 5 }] });
  assert.ok(mismatch.issues.some(i => i.code === 'hierarchy'));
});
