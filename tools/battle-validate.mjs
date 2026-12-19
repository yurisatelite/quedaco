// Compara a estimativa da calculadora com a simulação de muitas lutas. Uso: node tools/battle-validate.mjs [--json]
import { seededRandom, estimate, simulate, PRESSURE_ORDER } from '../src/battle-model.mjs';
import { encounterBudget, DIFFICULTIES, partyLevel, encounterCost } from '../src/battle-rules.mjs';
import { suggestEncounters } from '../src/battle-generator.mjs';
import { makeLibrary, partyOf } from '../tests/helpers/battle-fixtures.mjs';

export function runValidation({ levels = [1, 3, 5, 8, 10, 12], sizes = [3, 4, 5, 6], perCell = 2, runs = 400, seed = 11, foePolicy = 'random' } = {}) {
  const library = makeLibrary(7), random = seededRandom(seed), rows = [];
  for (const level of levels) for (const size of sizes) for (const difficulty of Object.keys(DIFFICULTIES)) {
    const party = partyOf(level, size, random), { nd, budget } = encounterBudget(partyLevel(party.map(p => p.level)), size, difficulty);
    const pool = library.filter(c => c.nd <= level + 4);
    const found = suggestEncounters(pool, { budget, level, battle: 'any', count: perCell, seed: Math.floor(random() * 1e9), attempts: 500 });
    for (const option of found) {
      const enemies = option.rows.map(r => ({ ...r.stats, name: r.name, quantity: r.quantity }));
      const est = estimate(party, enemies), sim = simulate(party, enemies, { runs, seed: Math.floor(random() * 1e9), foePolicy });
      if (est && sim) rows.push({ level, size, difficulty, nd, creatures: encounterCost(option.rows).count, est, sim });
    }
  }
  return rows;
}

export function summarize(rows) {
  const idx = id => PRESSURE_ORDER.indexOf(id), n = rows.length;
  const exact = rows.filter(r => r.est.pressure === r.sim.pressure).length, within1 = rows.filter(r => Math.abs(idx(r.est.pressure) - idx(r.sim.pressure)) <= 1).length;
  const mae = rows.reduce((s, r) => s + Math.abs(r.est.drain - r.sim.drain), 0) / n;
  const winRight = rows.filter(r => r.est.won === (r.sim.winRate >= 0.5)).length;
  const meanE = rows.reduce((s, r) => s + r.est.drain, 0) / n, meanS = rows.reduce((s, r) => s + r.sim.drain, 0) / n;
  let cov = 0, ve = 0, vs = 0;
  for (const r of rows) { cov += (r.est.drain - meanE) * (r.sim.drain - meanS); ve += (r.est.drain - meanE) ** 2; vs += (r.sim.drain - meanS) ** 2; }
  const byDifficulty = Object.keys(DIFFICULTIES).map(id => {
    const set = rows.filter(r => r.difficulty === id), avg = fn => set.reduce((s, r) => s + fn(r), 0) / set.length;
    return { id, n: set.length, simDrain: avg(r => r.sim.drain), estDrain: avg(r => r.est.drain), winRate: avg(r => r.sim.winRate), anyDown: avg(r => r.sim.anyDownRate), loss: avg(r => r.sim.lossRate) };
  });
  return { n, exact: exact / n, within1: within1 / n, mae, winAgreement: winRight / n, correlation: cov / Math.sqrt(ve * vs), meanEstimate: meanE, meanSimulation: meanS, byDifficulty };
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/')}`) {
  const out = {};
  for (const foePolicy of ['random', 'focus']) out[foePolicy] = summarize(runValidation({ foePolicy }));
  console.log(JSON.stringify(out, null, 2));
}
