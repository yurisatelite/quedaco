import { encounterCost, creatureXP } from './battle-rules.mjs';
import { seededRandom, PRESSURE_ORDER } from './battle-model.mjs';

/** Tipos de combate. `slots` descreve a composição; `roles` são arquétipos preferidos. */
export const BATTLES = Object.freeze({
  any: { id: 'any', label: 'Livre', icon: 'fa-dice', hint: 'Três ideias diferentes que cabem no orçamento.' },
  patrol: { id: 'patrol', label: 'Patrulha', icon: 'fa-shield-halved', hint: '2 a 5 ameaças Complexas com papéis diferentes.', slots: [{ hierarchy: 'complex', min: 2, max: 5, kinds: 3 }] },
  horde: { id: 'horde', label: 'Horda', icon: 'fa-people-group', hint: 'Muitos Simples, às vezes com um Complexo na frente.', slots: [{ hierarchy: 'simple', min: 5, max: 14, kinds: 2 }, { hierarchy: 'complex', min: 0, max: 1, kinds: 1 }] },
  boss: { id: 'boss', label: 'Chefão solo', icon: 'fa-crown', hint: 'Um Chefão sozinho, com três turnos por rodada.', slots: [{ hierarchy: 'boss', min: 1, max: 1, kinds: 1 }] },
  court: { id: 'court', label: 'Chefão e lacaios', icon: 'fa-chess-king', hint: 'Um Chefão cercado de Simples.', slots: [{ hierarchy: 'boss', min: 1, max: 1, kinds: 1 }, { hierarchy: 'simple', min: 2, max: 8, kinds: 2 }] },
  elite: { id: 'elite', label: 'Duelo de elite', icon: 'fa-khanda', hint: 'Um ou dois Complexos fortes.', slots: [{ hierarchy: 'complex', min: 1, max: 2, kinds: 2 }] },
  ambush: { id: 'ambush', label: 'Emboscada', icon: 'fa-eye-slash', hint: 'Flanqueadores e Atiradores que atacam rápido.', roles: ['flanker', 'ranged'], slots: [{ hierarchy: 'complex', min: 1, max: 4, kinds: 2 }, { hierarchy: 'simple', min: 0, max: 5, kinds: 1 }] }
});

/** Perda média de vida que o orçamento de cada dificuldade do livro causa na simulação (docs/BATALHA-VALIDACAO.md). */
export const TARGET_DRAIN = Object.freeze({ easy: 0.07, medium: 0.17, hard: 0.42, deadly: 0.62 });

const names = new WeakMap();
const nameKey = c => { let k = names.get(c); if (k === undefined) { k = norm(c.name); names.set(c, k); } return k; };
export const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filterCreatures(creatures, { types = [], archetypes = [], sources = [], minND = 1, maxND = 16, query = '', region = '', onlyReady = true, includePeople = false } = {}) {
  const search = norm(query);
  return creatures.filter(c => (!types.length || types.includes(c.type)) && (!archetypes.length || c.archetypes.some(a => archetypes.includes(a)))
    && (!sources.length || sources.includes(c.source)) && (!region || (region === 'none' ? !c.regions?.length : c.regions?.includes(region))) && c.nd >= minND && c.nd <= maxND && (!search || nameKey(c).includes(search)) && (!onlyReady || c.complete !== false) && (includePeople || !c.person));
}

const pick = (list, random) => list[Math.floor(random() * list.length)];

function fill(slot, pool, random) {
  const options = pool.filter(c => c.hierarchy === slot.hierarchy);
  if (!options.length) return slot.min ? null : [];
  const quantity = slot.min + Math.floor(random() * (slot.max - slot.min + 1));
  if (!quantity) return [];
  const kinds = Math.min(quantity, 1 + Math.floor(random() * slot.kinds)), chosen = new Map();
  for (let i = 0; i < kinds; i++) { const c = pick(options, random); chosen.set(c.uuid, { ...c, quantity: 1 }); }
  const rows = [...chosen.values()];
  for (let left = quantity - rows.length; left > 0; left--) pick(rows, random).quantity++;
  return rows;
}

/** Troca a quantidade dos grupos para chegar perto do orçamento, sem sair dos limites do tipo. */
function tune(rows, slots, budget) {
  const limits = Object.fromEntries(slots.map(s => [s.hierarchy, s]));
  for (let guard = 0; guard < 24; guard++) {
    const now = encounterCost(rows).total, gap = budget - now;
    let best = null;
    for (const row of rows) for (const step of [1, -1]) {
      const inSlot = rows.filter(r => r.hierarchy === row.hierarchy).reduce((sum, r) => sum + r.quantity, 0) + step;
      const limit = limits[row.hierarchy];
      if (row.quantity + step < 1 || !limit || inSlot > limit.max || inSlot < limit.min) continue;
      row.quantity += step; const next = Math.abs(budget - encounterCost(rows).total); row.quantity -= step;
      if (next < Math.abs(gap) && (!best || next < best.next)) best = { row, step, next };
    }
    if (!best) break;
    best.row.quantity += best.step;
  }
  return rows;
}

/**
 * Sugere composições que cabem no orçamento do livro. Se `score(rows)` for dado, ele devolve
 * `{ penalty, note }` a partir das fichas (a estimativa), e as melhores candidatas por orçamento são
 * reordenadas por ele. Assim a sugestão respeita o livro e também o que as fichas dizem.
 * @returns {{rows:object[], cost:object, fit:number, battle:string, note?:string}[]} da melhor para a pior
 */
export function suggestEncounters(creatures, { budget, level, battle = 'any', count = 3, seed = Date.now(), attempts = 900, score = null } = {}) {
  if (!budget || !creatures.length) return [];
  const random = seededRandom(seed), kinds = battle === 'any' ? Object.values(BATTLES).filter(b => b.slots) : [BATTLES[battle]];
  const ceiling = Math.max(level + 3, 1), affordable = creatures.filter(c => creatureXP(c.nd, c.hierarchy) <= budget * 1.1);
  const results = new Map();
  for (let i = 0; i < attempts; i++) {
    const type = pick(kinds, random);
    let pool = affordable;
    if (type.roles) { const matching = pool.filter(c => c.archetypes.some(a => type.roles.includes(a))); if (matching.length) pool = matching; }
    // Quase sempre uma única família de criaturas, para a cena fazer sentido.
    if (random() < 0.65 && pool.length) { const family = pick(pool, random).type; pool = pool.filter(c => c.type === family); }
    const parts = type.slots.map(slot => fill(slot, pool, random));
    if (parts.some(p => p === null)) continue;
    const rows = tune(parts.flat(), type.slots, budget);
    if (!rows.length) continue;
    const cost = encounterCost(rows), ratio = cost.total / budget;
    if (ratio > 1.1 || ratio < 0.45) continue;
    const families = new Set(rows.map(r => r.type)).size, above = rows.filter(r => r.nd > ceiling).length;
    const penalty = Math.abs(1 - ratio) + (ratio > 1 ? 0.08 : 0) + (families - 1) * 0.06 + above * 0.25 + random() * (battle === 'any' ? 0.15 : 0.05);
    const key = rows.map(r => r.uuid).sort().join('|');
    if (!results.has(key) || results.get(key).penalty > penalty) results.set(key, { rows, cost, fit: ratio, penalty, battle: type.id });
  }
  let ordered = [...results.values()].sort((a, b) => a.penalty - b.penalty);
  if (score) {
    ordered = ordered.slice(0, 60).map(o => { const extra = score(o.rows) ?? { penalty: 0 }; return { ...o, penalty: o.penalty + extra.penalty, note: extra.note }; }).sort((a, b) => a.penalty - b.penalty);
  }
  const chosen = [];
  // Evita três sugestões com as mesmas criaturas ou, no modo livre, com o mesmo tipo de combate.
  const varied = kinds.length > 1 ? [...new Set(ordered.map(o => o.battle))].map(id => ordered.find(o => o.battle === id)) : ordered;
  for (const option of [...varied, ...ordered]) {
    if (chosen.length >= count) break;
    const names = new Set(option.rows.map(r => r.uuid));
    if (chosen.some(other => other.rows.some(r => names.has(r.uuid)))) continue;
    chosen.push(option);
  }
  for (const option of ordered) { if (chosen.length >= count) break; if (!chosen.includes(option)) chosen.push(option); }
  return chosen.map(({ rows, cost, fit, battle, note }) => ({ rows: rows.sort((a, b) => creatureXP(b.nd, b.hierarchy) - creatureXP(a.nd, a.hierarchy)), cost, fit, battle, note }));
}

/** Criaturas parecidas para trocar por `row`: mesma hierarquia, ND vizinho, XP próximo, mesmo tipo e papel primeiro. */
export function alternativesFor(creatures, row, { count = 6, pool = creatures } = {}) {
  const xp = creatureXP(row.nd, row.hierarchy);
  return pool.filter(c => c.uuid !== row.uuid && c.hierarchy === row.hierarchy && Math.abs(c.nd - row.nd) <= 1 && c.complete !== false)
    .map(c => ({ c, rank: Math.abs(creatureXP(c.nd, c.hierarchy) - xp) / Math.max(xp, 1) + (c.type === row.type ? 0 : 0.5) + (c.archetypes.some(a => row.archetypes.includes(a)) ? 0 : 0.25) }))
    .sort((a, b) => a.rank - b.rank).slice(0, count).map(x => x.c);
}

/** Penalidade por a pressão estimada não bater com a dificuldade pedida. */
export function pressureScore(estimateResult, difficulty) {
  if (!estimateResult) return { penalty: 0.5, note: 'sem estimativa' };
  const target = TARGET_DRAIN[difficulty] ?? 0.4;
  let penalty = Math.abs(estimateResult.drain - target) * 0.9;
  if (!estimateResult.won && difficulty !== 'deadly') penalty += 0.6;
  return { penalty, note: `pressão ${PRESSURE_ORDER.indexOf(estimateResult.pressure) + 1}/4` };
}
