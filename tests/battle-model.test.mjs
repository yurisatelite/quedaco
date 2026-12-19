import test from 'node:test';
import assert from 'node:assert/strict';
import { hitChance, estimate, simulate, explain, prepareSides, seededRandom, pressureOf } from '../src/battle-model.mjs';
import { partyOf } from './helpers/battle-fixtures.mjs';

const hero = { name: 'H', hp: 60, dr: 0, protection: 14, bonus: 6, damage: 10, attacks: 1, turns: 1, simple: false };
const orc = { name: 'Orc', hp: 40, dr: 0, protection: 12, bonus: 5, damage: 8, attacks: 1, turns: 1, simple: false, quantity: 1 };

test('chance de acerto fica entre 5% e 95%', () => {
  assert.equal(hitChance(0, 40), 0.05);
  assert.equal(hitChance(30, 0), 0.95);
  assert.equal(hitChance(5, 15), 0.55);
});
test('estimativa piora quando entram mais criaturas e quando o grupo diminui', () => {
  const party = [hero, hero, hero, hero];
  const one = estimate(party, [orc]), many = estimate(party, [{ ...orc, quantity: 6 }]), fewer = estimate(party.slice(0, 2), [{ ...orc, quantity: 3 }]);
  assert.ok(many.drain > one.drain);
  assert.ok(fewer.drain > one.drain);
  assert.equal(one.won, true);
  assert.equal(pressureOf(0.1), 'light');
});
test('Simples têm 1 PV e RD alta os torna imunes ao dano fraco; Chefão tem 3 turnos', () => {
  const minion = { name: 'M', hp: 1, dr: 0, protection: 10, bonus: 4, damage: 5, attacks: 1, turns: 1, simple: true, quantity: 4 };
  assert.equal(prepareSides([hero], [minion]).foes[0].hp, 1);
  const armored = { ...minion, dr: 20, quantity: 1 };
  assert.equal(estimate([hero], [armored], { maxRounds: 5 }).won, false);
  assert.equal(simulate([hero], [armored], { runs: 20 }).winRate, 0);
  const boss = { ...orc, turns: 3 };
  assert.ok(estimate([hero, hero], [boss]).metrics.foeDpr > estimate([hero, hero], [orc]).metrics.foeDpr * 2.9);
});
test('simulação é repetível com a mesma semente e devolve frações coerentes', () => {
  const party = partyOf(5, 4, seededRandom(3)), enemies = [{ ...orc, quantity: 3 }];
  const a = simulate(party, enemies, { runs: 200, seed: 9 }), b = simulate(party, enemies, { runs: 200, seed: 9 });
  assert.deepEqual(a, b);
  assert.ok(a.winRate >= 0 && a.winRate <= 1 && a.drainLow <= a.drainHigh);
  assert.equal(simulate([], enemies), null);
  assert.equal(estimate([hero], [{ ...orc, hp: 0 }]), null);
});
test('eficiência do grupo muda o resultado na direção esperada', () => {
  const party = [hero, hero, hero, hero], foes = [{ ...orc, quantity: 5 }];
  assert.ok(estimate(party, foes, { efficiency: 'careful' }).drain > estimate(party, foes, { efficiency: 'sharp' }).drain);
});
test('explicação fala em português simples e cita a maior ameaça e o aviso de ficha incompleta', () => {
  const party = [hero, hero, hero, hero], foes = [{ ...orc, name: 'Ogro', damage: 30, quantity: 1 }, { ...orc, quantity: 1 }];
  const text = explain(estimate(party, foes), { level: 5, partySize: 4, rows: [{ name: 'Ogro', nd: 9 }], quality: { lines: ['Atenção: X'] } }).join(' ');
  assert.match(text, /rodada/);
  assert.match(text, /Ogro/);
  assert.match(text, /Atenção: X/);
  assert.deepEqual(explain(null), []);
});
test('o rótulo da tela nunca chama de leve ou moderada uma luta que o grupo perde com frequência', async () => {
  const { pressureFromSimulation, judge } = await import('../src/battle-model.mjs');
  assert.equal(pressureFromSimulation({ drain: 0.5, winRate: 0.95 }), 'moderate');
  assert.equal(pressureFromSimulation({ drain: 0.5, winRate: 0.7 }), 'high');
  assert.equal(pressureFromSimulation({ drain: 0.7, winRate: 0.3 }), 'extreme');
  const party = Array.from({ length: 4 }, () => ({ hp: 70, dr: 2, protection: 13, bonus: 7, damage: 15 }));
  const foe = [{ name: 'Chefe', quantity: 1, hp: 330, dr: 4, protection: 15, bonus: 10, damage: 30, attacks: 2, turns: 3 }];
  const a = judge(party, foe), b = judge(party, foe);
  assert.deepEqual([a.pressure, a.winRate], [b.pressure, b.winRate], 'mesmo combate, mesmo resultado');
  if (a.winRate < 0.8) assert.ok(['high', 'extreme'].includes(a.pressure));
  assert.equal(judge([], foe), null);
});
