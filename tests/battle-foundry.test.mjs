import test from 'node:test';
import assert from 'node:assert/strict';
import { rawFromActor, heroFrom, creatureFrom } from '../src/battle-foundry.mjs';

const item = (name, type, system) => ({ name, type, system });
const actor = (type, system, items) => ({ name: 'Teste', type, uuid: 'Actor.x', img: 'x.png', system, items, getRollData: () => ({ str: 3 }), _source: { system } });

test('lê uma ficha de criatura inventada: vida, RD, proteções, ataques e ataque múltiplo', () => {
  const a = actor('npc', { level: { value: 6 }, hierarchy: 'complex', creatureType: 'beast', archetype: new Set(['brute']), proficiency: 3, dr: 2, resources: { hp: { max: 90 } }, abilities: { str: { value: 4, protection: 15 }, dex: { value: 1, protection: 11 }, con: { value: 2, protection: 13 } } },
    [item('Mordida', 'ability', { attack: { damage: 12 }, description: { value: '' } }), item('Sopro', 'ability', { attack: { damage: 40 }, description: { value: '' } }), item('Ataque Múltiplo', 'ability', { description: { value: 'Realiza 3 ataques.' } })]);
  const raw = rawFromActor(a);
  assert.deepEqual(raw.protections, [15, 11, 13]); assert.equal(raw.multi, 3); assert.equal(raw.hp, 90);
  const c = creatureFrom(a, 'Teste');
  assert.equal(c.nd, 6); assert.equal(c.complete, true); assert.equal(c.stats.damage, 12, 'sopro limitado fica de fora da média'); assert.equal(c.stats.attacks, 3);
  assert.deepEqual(c.archetypes, ['brute']);
});
test('ficha sem vida, sem ataque e sem proteções é marcada como incompleta, nunca preenchida em silêncio', () => {
  const c = creatureFrom(actor('npc', { level: { value: 4 }, hierarchy: 'complex', creatureType: 'undead', archetype: new Set(), proficiency: 2, resources: { hp: { max: 0 } }, abilities: {} }, []), 'Teste');
  assert.equal(c.complete, false); assert.ok(c.issues.some(i => i.code === 'hp') && c.issues.some(i => i.code === 'damage'));
});
test('personagem lê o melhor ataque; sem habilidade de ataque usa o dado da arma equipada e avisa', () => {
  const sys = { level: { value: 5 }, proficiency: 3, resources: { hp: { max: 70 } }, abilities: { str: { value: 3, protection: 13 }, dex: { value: 1, protection: 12 }, con: { value: 2, protection: 12 } } };
  const strong = heroFrom(actor('character', sys, [item('Golpe', 'ability', { attack: { damage: 9 } }), item('Rajada', 'spell', { attack: { damage: 14 } })]));
  assert.equal(strong.stats?.damage ?? strong.damage, 14); assert.equal(strong.level, 5); assert.equal(strong.complete, true);
  const weapon = heroFrom(actor('character', sys, [item('Espada', 'weapon', { equipped: true, damage: { die: '1d8' } })]));
  assert.equal(weapon.damage, 4.5); assert.ok(weapon.issues.some(i => i.code === 'weapon'));
});

test('identificador minion do item de hierarquia é Simples; divergência com o campo avisa; NPC da campanha é marcado', () => {
  const sys = { level: { value: 2 }, hierarchy: 'simple', creatureType: 'humanoid', archetype: new Set(), proficiency: 2, resources: { hp: { max: 1 } }, abilities: { str: { value: 2, protection: 11 } } };
  const base = [item('Faca', 'ability', { attack: { damage: 4 } })];
  const ok = creatureFrom(actor('npc', sys, [...base, item('Simples', 'hierarchy', { identifier: 'minion' })]), 'T');
  assert.equal(ok.hierarchy, 'simple'); assert.equal(ok.issues.some(i => i.code === 'hierarchy'), false);
  const off = creatureFrom(actor('npc', { ...sys, hierarchy: 'complex', resources: { hp: { max: 30 } } }, [...base, item('Simples', 'hierarchy', { identifier: 'minion' })]), 'T');
  assert.ok(off.issues.some(i => i.code === 'hierarchy'));
  const person = { ...actor('npc', sys, base), flags: { quedaco: { npc: { role: 'merchant' } } } };
  assert.equal(creatureFrom(person, 'T').person, true);
});
