// Fichas INVENTADAS para testar a calculadora de batalha. Nada aqui vem da campanha ou do livro.
import { seededRandom } from '../../src/battle-model.mjs';
import { buildStats } from '../../src/battle-data.mjs';

const jitter = (random, value, spread = 0.2) => value * (1 + (random() * 2 - 1) * spread);

export function heroAt(level, random, name = `Heroi ${level}`) {
  return {
    name, uuid: `Actor.h${name}`, level, hp: Math.round(jitter(random, 14 + 8 * level)), dr: 0, protection: 11 + Math.floor(0.7 * level) + Math.round(random() * 2 - 1),
    bonus: 5 + Math.floor(0.6 * level), damage: jitter(random, 6 + 1.6 * level), attacks: 1, turns: 1, simple: false
  };
}
export const partyOf = (level, size, random) => Array.from({ length: size }, (_, i) => heroAt(level, random, `Heroi ${i + 1}`));

export function rawFor(nd, hierarchy, random) {
  const base = {
    simple: { hp: 1, dmg: 4 + 1.2 * nd, bonus: 3 + 0.7 * nd, prot: 10 + 0.5 * nd, dr: Math.floor(nd / 3) },
    complex: { hp: 15 + 14 * nd, dmg: 5 + 1.6 * nd, bonus: 4 + 0.7 * nd, prot: 11 + 0.6 * nd, dr: Math.floor(nd / 4) },
    boss: { hp: 30 + 26 * nd, dmg: 8 + 1.9 * nd, bonus: 5 + 0.8 * nd, prot: 12 + 0.6 * nd, dr: Math.floor(nd / 3) }
  }[hierarchy];
  const multi = hierarchy !== 'simple' && nd >= 5 && random() < 0.5 ? 2 : 0;
  return {
    kind: 'npc', hierarchy, hp: Math.round(jitter(random, base.hp)), dr: base.dr, protections: [Math.round(jitter(random, base.prot, 0.1)), Math.round(jitter(random, base.prot, 0.1)), Math.round(jitter(random, base.prot, 0.1))],
    best: Math.round(base.bonus - 2), proficiency: 2, attacks: [{ value: Math.max(1, jitter(random, base.dmg)), limited: false }], multi
  };
}

const TYPES = ['beast', 'humanoid', 'undead', 'monstrosity'];
/** Biblioteca inventada: várias criaturas por ND e hierarquia, já no formato da calculadora. */
export function makeLibrary(seed = 7, perCell = 6) {
  const random = seededRandom(seed), list = [];
  for (let nd = 1; nd <= 16; nd++) for (const hierarchy of ['simple', 'complex', 'boss']) for (let i = 0; i < perCell; i++) {
    const built = buildStats({ ...rawFor(nd, hierarchy, random), name: `${hierarchy} ${nd}-${i}` });
    list.push({ uuid: `Actor.${hierarchy}${nd}x${i}`, name: `${hierarchy} ${nd}-${i}`, nd, hierarchy, type: TYPES[(nd + i) % TYPES.length], archetypes: [], ...built, source: 'Teste' });
  }
  return list;
}
