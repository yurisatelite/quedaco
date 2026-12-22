/**
 * Calculadora de batalha: leitura de fichas e criação de documentos no Foundry.
 * Única parte da ferramenta que toca o Foundry. Ler é livre; criar (token, ficha importada, combate) só
 * acontece por clique explícito da Mestra, e nenhum ator existente é alterado ou apagado.
 */
import { displayImage, isDefaultImage } from './monster-images.mjs';
import { averageFormula, multiattackCount, buildStats } from './battle-data.mjs';

export const BATTLE_ID = 'quedaco';
export const BATTLE_KEY = 'battleEncounters';
const list = value => Array.isArray(value) ? value : value instanceof Set ? [...value] : [];
const LIMITED = /recarga|sopro|breath/i;

/** Números crus da ficha. Campo ausente vira ausente (NaN ou lista vazia), nunca um palpite. */
export function rawFromActor(actor) {
  const s = actor.system ?? {}, data = actor.getRollData?.() ?? {}, items = [...(actor.items ?? [])];
  const protections = ['str', 'dex', 'con'].map(key => s.abilities?.[key]?.protection).filter(v => v != null && Number.isFinite(Number(v))).map(Number);
  const best = Math.max(0, ...Object.values(s.abilities ?? {}).map(a => Number(a?.value) || 0));
  const weapons = items.filter(i => i.type === 'weapon'), worn = weapons.filter(i => i.system?.equipped);
  const die = Math.max(0, ...(worn.length ? worn : weapons).map(i => averageFormula(i.system?.damage?.die || '0', data) || 0));
  const attacks = items.filter(i => ['ability', 'spell'].includes(i.type) && i.system?.attack?.damage)
    .map(i => ({ value: averageFormula(String(i.system.attack.damage).replace(/@weapon/g, String(die)), data), limited: LIMITED.test(i.name) || LIMITED.test(String(i.system?.description?.value ?? '').slice(0, 60)) }));
  let multi = 0;
  for (const item of items) if (/ataque m[uú]ltiplo/i.test(item.name)) multi = Math.max(multi, multiattackCount(item.system?.description?.value) || 2);
  // O item de hierarquia usa o identificador `minion` onde o campo usa `simple`.
  const ids = { minion: 'simple', simple: 'simple', complex: 'complex', boss: 'boss' };
  const itemHierarchy = ids[items.find(i => i.type === 'hierarchy')?.system?.identifier] ?? null;
  const hierarchy = ids[s.hierarchy] ?? (s.hierarchy || 'complex');
  return {
    name: actor.name, kind: actor.type === 'npc' ? 'npc' : 'character', hierarchy, itemHierarchy, hp: Number(s.resources?.hp?.max) || 0, dr: Number(s.dr) || 0,
    protections, best, proficiency: Number(s.proficiency), attacks, multi, weaponAvg: die
  };
}

export function heroFrom(actor) {
  const built = buildStats(rawFromActor(actor));
  return { ...built.stats, uuid: actor.uuid, name: actor.name, img: actor.img, level: Number(actor.system?.level?.value) || 1, issues: built.issues, complete: built.complete };
}

export function creatureFrom(actor, source) {
  const s = actor.system, raw = rawFromActor(actor), built = buildStats(raw), prepared = list(s.archetype);
  return {
    uuid: actor.uuid, name: actor.name, img: displayImage(actor), source, person: Boolean(actor.flags?.quedaco?.npc), home: actor.flags?.quedaco?.monster ?? null, nd: Math.max(1, Number(s.level?.value) || 1), hierarchy: raw.hierarchy, type: s.creatureType || 'monstrosity',
    archetypes: prepared.length ? prepared : list(actor._source?.system?.archetype), ...built
  };
}

/** Criaturas da mesa e dos compêndios, sem comerciantes e sem fichas repetidas. Só leitura. */
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
// As fichas dos compêndios quase não mudam; lê uma vez por sessão para a janela abrir rápido depois.
let packRows = null;

/** Esquece o que foi lido dos compêndios (use se um compêndio mudou). */
export const forgetCreatureCache = () => { packRows = null; };

export async function loadCreatures() {
  const failures = [];
  let count = 0;
  const add = async (list, actor, source) => {
    try { if (actor.type === 'npc') list.push(creatureFrom(actor, source)); }
    catch (error) { failures.push(actor.name); console.warn(BATTLE_ID, 'batalha:', actor.name, error); }
    // Devolve a tela ao navegador de tempos em tempos: ler milhares de fichas não pode travar o Foundry.
    if (++count % 40 === 0) await tick();
  };
  const world = [];
  for (const actor of game.actors) if (!actor.hasPlayerOwner && !actor.flags?.['quedaco-npcs-de-venda']) await add(world, actor, 'Mundo');
  if (!packRows) {
    const list = [];
    for (const pack of game.packs) {
      if (pack.documentName !== 'Actor' || !pack.visible) continue;
      try { for (const actor of await pack.getDocuments({ type: 'npc' })) await add(list, actor, pack.metadata.label); }
      catch (error) { failures.push(pack.metadata.label); console.warn(BATTLE_ID, 'batalha:', pack.collection, error); }
    }
    if (!failures.length) packRows = list; else return merge(world, list, failures);
    return merge(world, list, failures);
  }
  return merge(world, packRows, failures);
}

function merge(world, packed, failures) {
  const unique = new Map();
  for (const row of [...world, ...packed]) {
    const key = `${row.name.trim().toLowerCase()}|${row.nd}|${row.hierarchy}`, old = unique.get(key);
    if (!old || (!old.complete && row.complete)) unique.set(key, row);
  }
  return { creatures: [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), failures };
}

const FOLDER_FLAG = 'battleRoot', SOURCE_FLAG = 'battleSource';
// Também reconhece fichas importadas pelo módulo antigo (quedaco-batalha), para não duplicar.
const findImport = uuid => game.actors.find(a => a.flags?.[BATTLE_ID]?.[SOURCE_FLAG] === uuid || a.flags?.['quedaco-batalha']?.source === uuid);

/** O que `placeEncounter` vai criar. Serve para a Mestra confirmar antes. */
export async function placementPlan(rows) {
  let imports = 0, tokens = 0;
  for (const row of rows) {
    tokens += row.quantity;
    const actor = await fromUuid(row.uuid);
    if (!actor) throw Error(`${row.name} não existe mais.`);
    if (actor.pack && !findImport(row.uuid)) imports++;
  }
  return { imports, tokens };
}

/** Criatura de compêndio é importada uma única vez, para uma pasta própria. Fichas do mundo ficam como estão. */
async function worldActor(uuid) {
  const actor = await fromUuid(uuid);
  if (!actor) throw Error('Uma das criaturas não existe mais.');
  if (!actor.pack) return actor;
  const known = findImport(uuid);
  if (known) return known;
  const folder = game.folders.find(f => f.type === 'Actor' && (f.flags?.[BATTLE_ID]?.[FOLDER_FLAG] || f.flags?.['quedaco-batalha']?.root))
    ?? await Folder.create({ name: 'QUEDAÇO - Batalhas', type: 'Actor', flags: { [BATTLE_ID]: { [FOLDER_FLAG]: true } } });
  const data = game.actors.fromCompendium(actor);
  data.folder = folder.id;
  // criatura do compêndio sem foto entra na mesa já com a arte mapeada (retrato e token)
  if (isDefaultImage(data.img)) {
    const art = displayImage(actor);
    if (!isDefaultImage(art)) {
      data.img = art;
      if (isDefaultImage(data.prototypeToken?.texture?.src)) foundry.utils.setProperty(data, 'prototypeToken.texture.src', art);
    }
  }
  foundry.utils.setProperty(data, `flags.${BATTLE_ID}.${SOURCE_FLAG}`, uuid);
  return Actor.implementation.create(data);
}

/** Coloca as criaturas na cena aberta, ocultas, em grade ao redor do centro da tela. */
export async function placeEncounter(rows) {
  if (!canvas.ready) throw Error('Abra uma cena antes de colocar as criaturas.');
  const units = [];
  for (const row of rows) { const actor = await worldActor(row.uuid); for (let i = 0; i < row.quantity; i++) units.push(actor); }
  const columns = Math.ceil(Math.sqrt(units.length)), center = { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y };
  const step = Math.max(1, ...units.map(a => a.prototypeToken.width)) * canvas.grid.size, sources = [];
  for (const [i, actor] of units.entries()) {
    const point = canvas.grid.getTopLeftPoint({ x: center.x + (i % columns - columns / 2) * step, y: center.y + (Math.floor(i / columns) - columns / 2) * step });
    const token = await actor.getTokenDocument({ name: actor.name, x: point.x, y: point.y, hidden: true, actorLink: false, ...(canvas.level ? { level: canvas.level.id } : {}) }, { parent: canvas.scene });
    sources.push(token.toObject());
  }
  return canvas.scene.createEmbeddedDocuments('Token', sources);
}

/** Cria um combate novo com o grupo presente na cena e as criaturas recém-colocadas. Não mexe em outros combates. */
export async function startCombat(tokens, heroes) {
  const party = canvas.scene.tokens.filter(t => heroes.some(h => h.uuid === `Actor.${t.actorId}` || h.uuid === t.actor?.uuid));
  const combat = await Combat.implementation.create({ scene: canvas.scene.id, active: true });
  await combat.createEmbeddedDocuments('Combatant', [...party, ...tokens].map(t => ({ tokenId: t.id, sceneId: canvas.scene.id, actorId: t.actorId, hidden: t.hidden })));
  const present = new Set(party.map(t => t.actorId));
  return { combat, missing: heroes.filter(h => !present.has(h.uuid.split('.').at(-1))).length };
}
