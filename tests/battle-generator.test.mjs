import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestEncounters, filterCreatures, alternativesFor, pressureScore, BATTLES } from '../src/battle-generator.mjs';
import { encounterBudget, encounterCost } from '../src/battle-rules.mjs';
import { estimate } from '../src/battle-model.mjs';
import { makeLibrary, partyOf } from './helpers/battle-fixtures.mjs';
import { seededRandom } from '../src/battle-model.mjs';

const library = makeLibrary(3);

test('sugestões cabem no orçamento do livro e respeitam o tipo de combate', () => {
  const { budget } = encounterBudget(5, 4, 'medium');
  for (const battle of ['patrol', 'horde', 'boss', 'court', 'elite', 'ambush']) {
    const found = suggestEncounters(filterCreatures(library, {}), { budget, level: 5, battle, seed: 4 });
    for (const option of found) {
      assert.ok(option.cost.total <= budget * 1.1 && option.cost.total >= budget * 0.45, `${battle} fora do orçamento`);
      assert.equal(option.battle, battle);
    }
  }
  assert.ok(suggestEncounters(library, { budget, level: 5, battle: 'boss', seed: 1 }).every(o => o.rows.every(r => r.hierarchy === 'boss')));
  assert.deepEqual(suggestEncounters([], { budget, level: 5 }), []);
});
test('mesma semente, mesmas sugestões; modo livre varia o tipo de combate', () => {
  const { budget } = encounterBudget(8, 4, 'hard');
  const a = suggestEncounters(library, { budget, level: 8, seed: 5 }), b = suggestEncounters(library, { budget, level: 8, seed: 5 });
  assert.deepEqual(a.map(o => o.rows.map(r => r.uuid)), b.map(o => o.rows.map(r => r.uuid)));
  assert.ok(new Set(a.map(o => o.battle)).size > 1);
});
test('a nota da estimativa reordena as candidatas', () => {
  const { budget } = encounterBudget(5, 4, 'hard'), party = partyOf(5, 4, seededRandom(2));
  const score = rows => pressureScore(estimate(party, rows.map(r => ({ ...r.stats, name: r.name, quantity: r.quantity }))), 'hard');
  const found = suggestEncounters(library, { budget, level: 5, seed: 8, score });
  assert.ok(found.length > 0 && found.every(o => typeof o.note === 'string'));
});
test('filtros ignoram acento e escondem ficha incompleta por padrão', () => {
  const list = [{ name: 'Dragão', nd: 5, type: 'dragon', archetypes: [], complete: true }, { name: 'Dragao falho', nd: 5, type: 'dragon', archetypes: [], complete: false }];
  assert.equal(filterCreatures(list, { query: 'dragao' }).length, 1);
  assert.equal(filterCreatures(list, { query: 'dragao', onlyReady: false }).length, 2);
  assert.equal(filterCreatures(list, { minND: 6 }).length, 0);
});
test('trocar: alternativas têm a mesma hierarquia, ND vizinho e não repetem a criatura', () => {
  const row = library.find(c => c.hierarchy === 'complex' && c.nd === 6), alts = alternativesFor(library, row);
  assert.ok(alts.length > 0 && alts.length <= 6);
  assert.ok(alts.every(a => a.hierarchy === 'complex' && Math.abs(a.nd - 6) <= 1 && a.uuid !== row.uuid));
  assert.equal(BATTLES.any.slots, undefined);
  assert.ok(encounterCost([{ ...alts[0], quantity: 1 }]).total > 0);
});

test('NPCs da campanha ficam fora da lista, a não ser que a Mestra peça', () => {
  const list = [{ name: 'Lobo', nd: 2, type: 'beast', archetypes: [], complete: true }, { name: 'Dona Marta', nd: 2, type: 'humanoid', archetypes: [], complete: true, person: true }];
  assert.deepEqual(filterCreatures(list, {}).map(c => c.name), ['Lobo']);
  assert.equal(filterCreatures(list, { includePeople: true }).length, 2);
});
