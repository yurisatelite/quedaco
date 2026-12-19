import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
let counter = 0;
async function load({ gm = true, oldActive = false, system = 'skyfall' } = {}) {
  const hooks = { once: {}, on: {} }, registered = [], calls = [];
  globalThis.Hooks = { once: (n, f) => { hooks.once[n] = f; }, on: (n, f) => { (hooks.on[n] ??= []).push(f); }, callAll: (...a) => calls.push(a) };
  const module = { api: { capabilities: { hourglass: true } }, active: true };
  globalThis.game = { user: { isGM: gm }, system: { id: system }, modules: new Map([['quedaco', module], ...(oldActive ? [['quedaco-batalha', { active: true }]] : [])]), settings: { register: (...a) => registered.push(a) } };
  globalThis.ui = { notifications: { warn: m => calls.push(['warn', m]) } };
  await import(`../src/battle-bootstrap.mjs?c=${counter++}`);
  hooks.once.init?.(); hooks.once.ready?.();
  return { hooks, registered, calls, module };
}
const controls = () => ({ tokens: { tools: {} } });

test('a Mestra ganha botão, API e a configuração dos combates salvos', async () => {
  const { hooks, registered, module } = await load();
  const c = controls(); hooks.on.getSceneControlButtons.forEach(f => f(c));
  assert.ok(c.tokens.tools['quedaco-battle']);
  assert.equal(typeof module.api.openBattle, 'function'); assert.equal(module.api.capabilities.battleCalculator, true); assert.equal(module.api.capabilities.hourglass, true);
  assert.deepEqual(registered.map(r => r[1]), ['battleEncounters']);
  const asArray = [{ name: 'tokens', tools: [] }]; hooks.on.getSceneControlButtons.forEach(f => { f(asArray); f(asArray); });
  assert.equal(asArray[0].tools.length, 1, 'não duplica o botão');
});
test('jogador não vê botão nem botão de diretório', async () => {
  const { hooks } = await load({ gm: false });
  const c = controls(); hooks.on.getSceneControlButtons.forEach(f => f(c));
  assert.deepEqual(c.tokens.tools, {});
});
test('com o módulo antigo ativo nada aparece nem roda em dobro, e a Mestra recebe um aviso', async () => {
  const { hooks, registered, calls, module } = await load({ oldActive: true });
  const c = controls(); hooks.on.getSceneControlButtons.forEach(f => f(c));
  assert.deepEqual(c.tokens.tools, {}); assert.equal(registered.length, 0); assert.equal(module.api.openBattle, undefined);
  assert.ok(calls.some(x => x[0] === 'warn' && /antigo/.test(x[1])));
});
test('em outro sistema a calculadora não se registra', async () => {
  const { module } = await load({ system: 'dnd5e' });
  assert.equal(module.api.openBattle, undefined);
});
test('o módulo declara a calculadora e não executa nada fora da Mestra', async () => {
  const manifest = JSON.parse(await source('module.json')), ui = await source('src/panels/battle.mjs'), found = await source('src/battle-foundry.mjs');
  assert.ok(manifest.esmodules.includes('src/battle-bootstrap.mjs') && manifest.styles.includes('styles/battle.css'));
  assert.doesNotMatch(found, /\.(update|delete|deleteEmbeddedDocuments|updateEmbeddedDocuments)\(/, 'nenhuma ficha existente é alterada ou apagada');
  assert.match(ui, /DialogV2\.confirm/);
});
test('ficha mudada com a janela aberta: a lista de criaturas é relida ao abrir de novo', async () => {
  globalThis.foundry ??= {};
  globalThis.foundry.applications = { api: { ApplicationV2: class { rendered = false; render() { this.rendered = true; } } } };
  const { hooks, module } = await load();
  const app = await module.api.openBattle();
  app.creatures = ['antiga'];
  hooks.on.createActor.forEach(f => f());
  assert.deepEqual(app.creatures, ['antiga'], 'não recarrega no meio do uso');
  await module.api.openBattle();
  assert.equal(app.creatures, null);
  app.creatures = ['nova']; await module.api.openBattle();
  assert.deepEqual(app.creatures, ['nova'], 'sem mudança, não relê');
});
test('criatura entra na cena com o nome da ficha, não com o nome genérico do token', async () => {
  const { placeEncounter } = await import('../src/battle-foundry.mjs');
  const created = [];
  const actor = { name: 'Alpaca', prototypeToken: { name: 'NPC', width: 1 }, getTokenDocument: async data => ({ toObject: () => ({ name: 'NPC', ...data }) }) };
  globalThis.fromUuid = async () => actor;
  globalThis.canvas = { ready: true, stage: { pivot: { x: 500, y: 500 } }, grid: { size: 100, getTopLeftPoint: p => p }, scene: { createEmbeddedDocuments: async (type, rows) => { created.push(...rows); return rows; } } };
  await placeEncounter([{ uuid: 'Actor.a', quantity: 2 }]);
  assert.deepEqual(created.map(t => [t.name, t.hidden]), [['Alpaca', true], ['Alpaca', true]]);
});
