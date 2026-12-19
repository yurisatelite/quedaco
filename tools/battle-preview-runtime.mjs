// Foundry de mentira para a prévia. Só o que a calculadora de batalha usa. Fichas 100% inventadas.
const toast = (text, kind) => { const box = document.querySelector('#toast'), d = document.createElement('div'); d.textContent = `${kind}: ${text}`; box.append(d); setTimeout(() => d.remove(), 6000); };
globalThis.ui = { notifications: { info: t => toast(t, 'info'), warn: t => toast(t, 'aviso'), error: t => toast(t, 'erro') } };
globalThis.SYSTEM = {
  creatures: Object.fromEntries([['beast', 'Fera'], ['humanoid', 'Humanoide'], ['undead', 'Morto-vivo'], ['monstrosity', 'Monstro'], ['dragon', 'Dragão']].map(([k, v]) => [k, { label: v }])),
  archetypes: Object.fromEntries([['brute', 'Bruto'], ['ranged', 'Atirador'], ['flanker', 'Flanqueador'], ['defender', 'Defensor'], ['leader', 'Líder']].map(([k, v]) => [k, { label: v }]))
};
const svg = (c, t) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${c}"/><text x="32" y="42" font-size="28" text-anchor="middle" fill="#fff">${t}</text></svg>`)}`;

// Fichas inventadas -------------------------------------------------------------------------------------------
let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mk = (id, name, type, s, items = [], extra = {}) => ({
  id, uuid: `Actor.${id}`, name, type, img: svg(type === 'character' ? '#35849a' : '#8a4b3d', name[0]), hasPlayerOwner: type === 'character', flags: {}, pack: extra.pack ?? null,
  system: s, items, getRollData: () => ({ str: 3, dex: 2 }), _source: { system: s }, prototypeToken: { width: 1 }, sheet: { render: () => toast(`Abriria a ficha de ${name}`, 'info') }
});
const attack = (name, dmg, desc = '') => ({ name, type: 'ability', system: { attack: { damage: dmg }, description: { value: desc } } });
const ability = v => ({ value: v, protection: 10 + Math.max(0, v) });
const heroSystem = lv => ({ level: { value: lv }, proficiency: 2 + Math.floor((lv - 1) / 4), dr: 0, resources: { hp: { max: 20 + lv * 9 } }, abilities: { str: ability(3), dex: { value: 2, protection: 11 + Math.floor(lv / 2) }, con: ability(2), int: ability(0), wis: ability(1), cha: ability(1) } });
const heroes = [['Aria', 5, 'Bruna'], ['Borin', 5], ['Cael', 5], ['Dara', 5]].map(([n, lv], i) => mk(`hero${i}`, n, 'character', heroSystem(lv), [attack('Golpe', 8 + lv), { name: 'Espada', type: 'weapon', system: { equipped: true, damage: { die: '1d8' } } }]));
const names = { beast: ['Lobo-cinzento', 'Urso-das-cinzas', 'Javali-de-ferro', 'Víbora-gigante', 'Falcão-sombrio'], humanoid: ['Bandido', 'Arqueiro renegado', 'Capitão da guarda', 'Cultista', 'Mercenário'], undead: ['Esqueleto', 'Zumbi', 'Espectro', 'Carniçal', 'Lich menor'], monstrosity: ['Gárgula', 'Quimera', 'Basilisco', 'Verme-das-areias', 'Aranha-de-cristal'], dragon: ['Filhote de dragão', 'Dragão-do-pântano', 'Wyvern', 'Drake de gelo', 'Dragão ancião'] };
const creatures = [];
let n = 0;
for (const [type, list] of Object.entries(names)) for (const [i, base] of list.entries()) for (const hierarchy of ['simple', 'complex', 'boss']) {
  if (hierarchy === 'boss' && i < 3) continue;
  const nd = Math.min(16, Math.max(1, 1 + i * 2 + (hierarchy === 'boss' ? 3 : 0) + Math.floor(rnd() * 3))), name = hierarchy === 'simple' ? `${base} (bando)` : hierarchy === 'boss' ? `${base} alfa` : base;
  const hp = hierarchy === 'simple' ? 1 : Math.round(hierarchy === 'boss' ? 30 + 26 * nd : 15 + 14 * nd), dmg = Math.round((hierarchy === 'boss' ? 8 + 1.9 * nd : hierarchy === 'complex' ? 5 + 1.6 * nd : 4 + 1.2 * nd));
  const s = { level: { value: nd }, hierarchy, creatureType: type, archetype: new Set([['brute', 'ranged', 'flanker', 'defender', 'leader'][(n + i) % 5]]), proficiency: 2 + Math.floor((nd - 1) / 4), dr: hierarchy === 'simple' ? 0 : Math.floor(nd / 4), resources: { hp: { max: hp } }, abilities: { str: ability(2 + Math.floor(nd / 3)), dex: ability(2), con: ability(2 + Math.floor(nd / 4)) } };
  const items = [attack('Ataque', dmg)]; if (hierarchy !== 'simple' && nd >= 5) items.push({ name: 'Ataque Múltiplo', type: 'ability', system: { description: { value: 'A criatura realiza dois ataques.' } } });
  creatures.push(mk(`mon${n++}`, name, 'npc', s, items, { pack: n % 2 ? 'mundo.pack' : null }));
}
// Duas fichas incompletas de propósito: sem vida e sem ataque.
creatures.push(mk('bad1', 'Sombra sem ficha', 'npc', { level: { value: 5 }, hierarchy: 'complex', creatureType: 'undead', archetype: new Set(['flanker']), proficiency: 3, dr: 0, resources: { hp: { max: 0 } }, abilities: {} }, [attack('Toque', 12)]));
creatures.push(mk('bad2', 'Golem sem ataque', 'npc', { level: { value: 6 }, hierarchy: 'complex', creatureType: 'monstrosity', archetype: new Set(['defender']), proficiency: 3, dr: 2, resources: { hp: { max: 130 } }, abilities: { str: ability(4), dex: ability(0), con: ability(3) } }, []));
const all = [...heroes, ...creatures];
for (const a of all) { a.items = Object.assign(a.items, { filter: Array.prototype.filter }); a.items[Symbol.iterator] = Array.prototype[Symbol.iterator]; }

// Foundry de mentira --------------------------------------------------------------------------------------------
const settingsStore = { 'quedaco.battleEncounters': [] };
globalThis.game = {
  user: { isGM: true }, system: { id: 'skyfall' }, i18n: { localize: s => s }, modules: new Map(),
  settings: { get: (m, k) => settingsStore[`${m}.${k}`], set: async (m, k, v) => { settingsStore[`${m}.${k}`] = v; } },
  users: [{ isGM: false, character: heroes[0] }, { isGM: false, character: heroes[1] }, { isGM: false, character: heroes[2] }, { isGM: false, character: heroes[3] }],
  actors: Object.assign(all.filter(a => !a.pack), { find: fn => all.find(fn), fromCompendium: a => ({ name: a.name, type: a.type, system: a.system }) }),
  packs: [{ documentName: 'Actor', visible: true, collection: 'mundo.pack', metadata: { label: 'Compêndio de teste' }, getDocuments: async () => creatures.filter(a => a.pack) }],
  folders: []
};
game.actors[Symbol.iterator] = Array.prototype[Symbol.iterator];
globalThis.canvas = { ready: true, tokens: { controlled: [] }, stage: { pivot: { x: 0, y: 0 } }, grid: { size: 100, getTopLeftPoint: p => p }, scene: { id: 's1', tokens: [], createEmbeddedDocuments: async (_, data) => { window.__placed = data; return data; } } };
globalThis.fromUuid = async uuid => all.find(a => a.uuid === uuid) ?? null;
globalThis.Hooks = { once() {}, on() {}, callAll() {} };

const dialogs = { confirm: async ({ window: w, content }) => { const ok = window.confirm(`${w.title}\n\n${content.replace(/<[^>]+>/g, ' ')}`); return ok; }, prompt: async () => 'Combate de teste' };
class ApplicationV2 {
  static DEFAULT_OPTIONS = {};
  constructor() { this.rendered = false; this.options = { ...this.constructor.DEFAULT_OPTIONS }; }
  async render() {
    if (!this.element) {
      const el = document.createElement('section'); el.className = `application ${this.options.classes.join(' ')}`; el.innerHTML = '<header class="window-header"><h1></h1></header><div class="window-content"></div>';
      el.querySelector('h1').textContent = this.options.window.title; document.body.append(el); this.element = el;
      el.addEventListener('click', event => { const t = event.target.closest('[data-action]'); if (t && this.options.actions[t.dataset.action]) this.options.actions[t.dataset.action].call(this, event, t); });
      this._attachFrameListeners();
    }
    const ctx = await this._prepareContext({}); const html = await this._renderHTML(ctx, {}); this._replaceHTML(html, this.element.querySelector('.window-content'), {}); this.rendered = true;
    return this;
  }
  _attachFrameListeners() {}
}
globalThis.foundry = { applications: { api: { ApplicationV2, DialogV2: dialogs }, ux: { TextEditor: { implementation: { getDragEventData: event => JSON.parse(event.dataTransfer?.getData('text/plain') || window.__drag || '{}') } } } }, utils: { randomID: () => Math.random().toString(36).slice(2, 10), setProperty() {} } };

const { BattleApp } = await import('/src/panels/battle.mjs');
const app = new BattleApp(); globalThis.app = app; globalThis.__heroes = heroes;
await app.render();
document.title = 'Prévia pronta';
