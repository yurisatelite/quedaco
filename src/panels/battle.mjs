import { HIERARCHIES, DIFFICULTIES, partyLevel, encounterBudget, encounterCost, rateEncounter, creatureXP, MAX_ND } from '../battle-rules.mjs';
import { BATTLES, filterCreatures, suggestEncounters, alternativesFor, pressureScore } from '../battle-generator.mjs';
import { estimate, judge, simulate, explain, PRESSURE, PRESSURE_ORDER, EFFICIENCY } from '../battle-model.mjs';
import { buildBaseline, prepareEnemies, assessQuality } from '../battle-data.mjs';
import { filterPopover, installFilterPopovers, captureFilterFocus, restoreFilterFocus } from '../filter-popover.mjs';
import { BATTLE_ID, BATTLE_KEY, heroFrom, creatureFrom, loadCreatures, placementPlan, placeEncounter, startCombat } from '../battle-foundry.mjs';
import { bookMonster, monsterRegions } from '../monster-region.mjs';
import { REGIONS, PLACES } from '../book-world.mjs';

const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = value => Number(value).toLocaleString('pt-BR');
const pct = value => `${Math.round(value * 100)}%`;
const icon = name => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
const label = entry => game.i18n.localize(entry?.label ?? entry ?? '');
const creatureTypes = () => SYSTEM.creatures ?? SYSTEM.creatureTypes ?? {};
const setting = key => { try { return game.settings.get('quedaco', key) ?? {}; } catch { return {}; } };
/** Carimba em cada criatura as regiões onde ela aparece (livro, ficha e marcas da Mestra). */
export function locate(creatures) {
  const marks = { habitats: setting('monsterHabitats'), spots: setting('monsterPlaces') }, anywhere = new Set(Object.values(setting('monsterAnywhere')));
  for (const c of creatures) {
    const book = bookMonster(c.name), entry = { ...book, id: book?.id ?? `custom:${c.uuid}`, monster: c.home ?? {} };
    c.regions = anywhere.has(entry.id) ? REGIONS.map(r => r.id) : monsterRegions(entry, marks, PLACES);
  }
  return creatures;
}
const archetypes = () => SYSTEM.archetypes ?? SYSTEM.archetype ?? {};
const ACTIONS = ['party', 'tokens', 'drop', 'difficulty', 'battle', 'suggest', 'use', 'qty', 'remove', 'clear', 'add', 'swap', 'doswap', 'sheet', 'place', 'fight', 'save', 'load', 'forget', 'more', 'clearfilters', 'simulate'];

export class BattleApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 'quedaco-battle', classes: ['qd-ui', 'bt-app'],
    window: { title: 'QUEDAÇO - Calculadora de batalha', icon: 'fa-solid fa-swords', resizable: true },
    position: { width: 1220, height: 780 },
    actions: Object.fromEntries(ACTIONS.map(key => [key, BattleApp.#dispatch]))
  };

  state = { party: [], rows: [], options: [], difficulty: 'medium', battle: 'any', types: [], roles: [], query: '', region: '', minND: 1, maxND: MAX_ND, ready: true, people: false, limit: 40, efficiency: 'standard', swapFor: null, sim: null };
  creatures = null;
  baseline = null;

  static #dispatch(event, target) {
    return this.run(target.dataset.action, target.dataset.id, target).catch(error => { console.error(BATTLE_ID, error); ui.notifications.error(error.message); });
  }

  get level() { return partyLevel(this.state.party.map(p => p.level)); }
  get budget() { return this.state.party.length ? encounterBudget(this.level, this.state.party.length, this.state.difficulty) : null; }
  /** Quantos filtros do painel "Filtros" fogem do padrão (padrão: só fichas completas, sem NPCs da campanha). */
  get activeFilters() { const s = this.state; return s.types.length + s.roles.length + (s.region ? 1 : 0) + (s.ready ? 0 : 1) + (s.people ? 1 : 0); }

  #poolMemo = null;
  get pool() {
    const s = this.state, key = JSON.stringify([s.types, s.roles, s.region, s.minND, s.maxND, s.query, s.ready, s.people]);
    if (this.#poolMemo?.key === key && this.#poolMemo.from === this.creatures) return this.#poolMemo.value;
    const value = filterCreatures(this.creatures ?? [], { region: s.region, types: s.types, archetypes: s.roles, minND: s.minND, maxND: s.maxND, query: s.query, onlyReady: s.ready, includePeople: s.people });
    this.#poolMemo = { key, from: this.creatures, value };
    return value;
  }
  #countsMemo = null;
  get typeCounts() {
    if (this.#countsMemo?.from !== this.creatures) {
      const counts = {};
      for (const c of this.creatures ?? []) counts[c.type] = (counts[c.type] ?? 0) + 1;
      this.#countsMemo = { from: this.creatures, value: counts };
    }
    return this.#countsMemo.value;
  }

  /** Grupo que entra na conta (só quem tem ficha legível) e a estimativa do combate atual. */
  #analysis = new Map();
  analyze(rows = this.state.rows) {
    const s = this.state, key = [s.efficiency, s.party.map(p => `${p.uuid}:${p.level}:${p.complete}`).join(','), rows.map(r => `${r.uuid}:${r.quantity}`).join(',')].join('|');
    const hit = this.#analysis.get(key);
    if (hit && hit.base === this.baseline) return hit.value;
    const partyOk = s.party.filter(p => p.complete);
    const prepared = prepareEnemies(rows, this.baseline);
    const result = partyOk.length && prepared.enemies.length ? judge(partyOk, prepared.enemies, { efficiency: s.efficiency }) : null;
    const partyIssues = s.party.filter(p => !p.complete).map(p => ({ name: p.name, issues: p.issues }));
    const value = { prepared, result, quality: assessQuality({ filled: prepared.filled, excluded: prepared.excluded, partyIssues }), partyOk };
    if (this.#analysis.size > 60) this.#analysis.clear();
    this.#analysis.set(key, { base: this.baseline, value });
    return value;
  }

  async _prepareContext() {
    if (!this.creatures && !this.loading) {
      // Não segura a abertura da janela: ela aparece na hora e a lista chega quando terminar de ler.
      this.loading = loadCreatures().then(({ creatures, failures }) => {
        this.creatures = locate(creatures); this.baseline = buildBaseline(creatures);
        if (failures.length) ui.notifications.warn(`${failures.length} fichas não puderam ser lidas e ficaram de fora.`);
      }).catch(error => { console.error(BATTLE_ID, error); ui.notifications.error(error.message); this.creatures = []; this.baseline = buildBaseline([]); })
        .finally(() => { this.loading = null; this.render(); });
    }
    return {};
  }

  async _renderHTML() {
    if (!this.creatures) return `<div class="bt"><p class="bt-loading">${icon('fa-spinner fa-spin')} Lendo as fichas das criaturas…</p></div>`;
    return `<div class="bt">${this.#partyPanel()}${this.#setupPanel()}${this.#resultPanel()}</div>`;
  }

  /** Troca só o pedaço da tela que mudou, para não refazer imagens e listas à toa. */
  #refresh(part) {
    const root = this.element?.querySelector('.bt');
    if (!root || !this.creatures) return this.render();
    if (part === 'list') {
      const box = root.querySelector('.bt-results');
      if (!box) return this.render();
      box.innerHTML = this.#resultsBlock();
      const bar = root.querySelector('.bt-fbar');
      if (bar) { const focus = captureFilterFocus(); bar.innerHTML = this.#filterBar(); restoreFilterFocus(bar, focus); }
    } else if (part === 'result') {
      const col = root.querySelector('.bt-result');
      if (!col) return this.render();
      const scroll = [...col.querySelectorAll('[data-scroll]')].map(x => [x.dataset.scroll, x.scrollTop]);
      col.outerHTML = this.#resultPanel();
      for (const [key, top] of scroll) { const el = root.querySelector(`.bt-result [data-scroll="${key}"]`); if (el) el.scrollTop = top; }
    } else return this.render();
  }

  _replaceHTML(html, content) {
    const scroll = [...content.querySelectorAll('[data-scroll]')].map(x => [x.dataset.scroll, x.scrollTop]);
    const focus = content.querySelector(':focus')?.name;
    const popoverFocus = captureFilterFocus();
    content.innerHTML = html;
    restoreFilterFocus(content, popoverFocus);
    for (const [key, top] of scroll) { const el = content.querySelector(`[data-scroll="${key}"]`); if (el) el.scrollTop = top; }
    if (focus) { const el = [...content.querySelectorAll('input')].find(x => x.name === focus); el?.focus(); if (el?.type === 'search') el.setSelectionRange(el.value.length, el.value.length); }
  }

  #partyPanel() {
    const { party } = this.state;
    const rows = party.map(p => `<article class="bt-hero"><img src="${e(p.img)}" alt="">
      <button type="button" class="bt-name" data-action="sheet" data-id="${e(p.uuid)}">${e(p.name)}</button>
      <small>${n(p.hp)} PV, RD ${n(p.dr)}${p.complete ? '' : ` <span class="bt-warn" data-tooltip="${e(p.issues.map(i => i.label).join('; '))}">${icon('fa-triangle-exclamation')} ficha incompleta</span>`}</small>
      <label class="bt-level">Nível <input type="number" min="1" max="20" value="${p.level}" name="level:${e(p.uuid)}" data-level="${e(p.uuid)}"></label>
      <button type="button" class="bt-x" data-action="drop" data-id="${e(p.uuid)}" aria-label="Tirar ${e(p.name)} do grupo">${icon('fa-xmark')}</button></article>`).join('');
    const efficiency = Object.values(EFFICIENCY).map(x => `<option value="${x.id}" ${this.state.efficiency === x.id ? 'selected' : ''}>${x.label}</option>`).join('');
    return `<section class="bt-col bt-party" data-dropzone="party">
      <header><h2>Grupo</h2>${party.length ? `<span class="bt-sum">${party.length} no nível ${this.level}</span>` : ''}</header>
      <div class="bt-scroll" data-scroll="party">${rows || `<div class="bt-empty">${icon('fa-hand-pointer')}<p>Arraste os personagens para cá, da aba Atores.</p></div>`}</div>
      <footer><button type="button" data-action="party">${icon('fa-users')} Personagens dos jogadores</button>
        <button type="button" data-action="tokens">${icon('fa-expand')} Tokens selecionados</button>
        <label class="bt-eff" data-tooltip="${e(EFFICIENCY[this.state.efficiency].hint)}">Estilo do grupo <select name="efficiency">${efficiency}</select></label></footer></section>`;
  }

  #resultsBlock() {
    const s = this.state, pool = this.pool, shown = pool.slice(0, s.limit);
    const list = shown.map(c => `<li draggable="true" data-uuid="${e(c.uuid)}"><img src="${e(c.img)}" alt="" loading="lazy" decoding="async" width="32" height="32">
      <span class="bt-who"><button type="button" class="bt-name" data-action="sheet" data-id="${e(c.uuid)}">${e(c.name)}</button><small>${HIERARCHIES[c.hierarchy] ?? ''}, ND ${c.nd}${c.complete ? '' : ` <span class="bt-warn" data-tooltip="${e(c.issues.map(i => i.label).join('; '))}">${icon('fa-triangle-exclamation')}</span>`}</small></span>
      <span>${n(creatureXP(c.nd, c.hierarchy))} XP</span>
      <button type="button" class="bt-add" data-action="add" data-id="${e(c.uuid)}" aria-label="Adicionar ${e(c.name)}">${icon('fa-plus')}</button></li>`).join('');
    return `<p class="bt-count">${pool.length} de ${this.creatures.length} criaturas</p>
      <ul class="bt-list">${list}</ul>
      ${pool.length > shown.length ? `<button type="button" class="bt-more" data-action="more">Mostrar mais ${Math.min(40, pool.length - shown.length)}</button>` : ''}`;
  }

  #filterBar() {
    const s = this.state, counts = this.typeCounts;
    const pick = (name, all, entries, current) => `<select name="${name}" aria-label="${all}"><option value="">${all}</option>${entries.map(([k, text]) => `<option value="${e(k)}" ${current === k ? 'selected' : ''}>${e(text)}</option>`).join('')}</select>`;
    return `${filterPopover({ id: 'battle', count: this.activeFilters, body: `
          <label class="sy-fpop-field">Região${pick('region', 'Todas as regiões', [...REGIONS.map(r => [r.id, `${r.name} (${(this.creatures ?? []).filter(c => c.regions?.includes(r.id)).length})`]), ['none', `Sem região (${(this.creatures ?? []).filter(c => !c.regions?.length).length})`]], s.region)}</label>
          <label class="sy-fpop-field">Tipo de criatura${pick('type', 'Todos os tipos', Object.entries(creatureTypes()).filter(([k]) => counts[k]).map(([k, v]) => [k, `${label(v)} (${counts[k]})`]), s.types[0])}</label>
          <label class="sy-fpop-field">Papel${pick('role', 'Todos os papéis', Object.entries(archetypes()).map(([k, v]) => [k, label(v)]), s.roles[0])}</label>
          <label data-tooltip="Esconde fichas sem vida ou sem nenhum ataque com dano. As sugestões só usam fichas completas."><input type="checkbox" name="ready" ${s.ready ? 'checked' : ''}> Só fichas completas</label>
          <label data-tooltip="Pessoas cadastradas no QUEDAÇO (NPCs da campanha) ficam de fora por padrão."><input type="checkbox" name="people" ${s.people ? 'checked' : ''}> Incluir NPCs da campanha</label>` })}
      ${this.activeFilters || s.query || s.minND > 1 || s.maxND < MAX_ND ? '<button type="button" class="bt-link" data-action="clearfilters">Limpar filtros</button>' : ''}`;
  }

  #setupPanel() {
    const s = this.state;
    const difficulties = Object.values(DIFFICULTIES).map(d => {
      const b = s.party.length ? encounterBudget(this.level, s.party.length, d.id) : null;
      return `<button type="button" class="bt-diff bt-${d.id}" data-action="difficulty" data-id="${d.id}" aria-pressed="${s.difficulty === d.id}" data-tooltip="${e(d.hint)}"><b>${d.label}</b><span>${b ? `ND ${b.nd}, ${n(b.budget)} XP` : 'sem grupo'}</span></button>`;
    }).join('');
    const battles = Object.values(BATTLES).map(b => `<button type="button" data-action="battle" data-id="${b.id}" aria-pressed="${s.battle === b.id}" data-tooltip="${e(b.hint)}">${icon(b.icon)}<span>${b.label}</span></button>`).join('');
    return `<section class="bt-col bt-setup"><div class="bt-scroll" data-scroll="setup">
      <h2>Dificuldade</h2><div class="bt-diffs">${difficulties}</div>
      <h2>Tipo de combate</h2><div class="bt-battles">${battles}</div>
      <h2>Monstros</h2>
      <div class="bt-filters"><input type="search" name="query" placeholder="Buscar criatura" value="${e(s.query)}" aria-label="Buscar criatura">
        <label>ND de <input type="number" name="minND" min="1" max="${MAX_ND}" value="${s.minND}"></label>
        <label>até <input type="number" name="maxND" min="1" max="${MAX_ND}" value="${s.maxND}"></label>
        <span class="bt-fbar">${this.#filterBar()}</span></div>
      <div class="bt-results">${this.#resultsBlock()}</div></div>
      <footer><button type="button" class="bt-primary" data-action="suggest" ${s.party.length ? '' : 'disabled'}>${icon('fa-wand-magic-sparkles')} ${s.options.length ? 'Sugerir outros' : 'Sugerir combates'}</button></footer></section>`;
  }

  #resultPanel() {
    const s = this.state, cost = encounterCost(s.rows), rating = rateEncounter(cost.total, this.level, s.party.length), saved = game.settings.get(BATTLE_ID, BATTLE_KEY);
    const analysis = this.analyze();
    const options = s.options.map((o, i) => `<button type="button" class="bt-option" data-action="use" data-id="${i}"><b>${BATTLES[o.battle].label}</b>
      <span>${o.rows.map(r => `${r.quantity}× ${e(r.name)}`).join(', ')}</span><small>${n(o.cost.total)} XP, ${Math.round(o.fit * 100)}% do orçamento${o.note ? `, ${e(o.note)}` : ''}</small></button>`).join('');
    const foes = s.rows.map(r => this.#foeRow(r)).join('');
    const empty = `<div class="bt-empty">${icon('fa-dragon')}<p>${s.party.length ? 'Peça uma sugestão ou arraste criaturas para cá.' : 'Monte o grupo primeiro. A dificuldade depende dele.'}</p></div>`;
    const off = s.rows.length ? '' : 'disabled';
    return `<section class="bt-col bt-result" data-dropzone="enemies">
      <header><h2>Combate</h2>${s.rows.length ? '<button type="button" class="bt-link" data-action="clear">Limpar</button>' : ''}</header>
      <div class="bt-scroll" data-scroll="result">${options ? `<div class="bt-options">${options}</div>` : ''}${rating ? this.#gauge(cost, rating) : ''}${foes || empty}
      ${s.rows.length && s.party.length ? this.#estimate(analysis, rating) : ''}
      ${saved.length ? `<h2>Salvos</h2><ul class="bt-saved">${saved.map(x => `<li><button type="button" class="bt-name" data-action="load" data-id="${e(x.id)}">${e(x.name)}</button><small>${x.rows.reduce((a, r) => a + r.quantity, 0)} criaturas</small><button type="button" class="bt-x" data-action="forget" data-id="${e(x.id)}" aria-label="Apagar ${e(x.name)}">${icon('fa-trash')}</button></li>`).join('')}</ul>` : ''}</div>
      <footer><button type="button" data-action="save" ${off}>${icon('fa-floppy-disk')} Salvar</button>
        <button type="button" data-action="place" ${off} data-tooltip="Entram ocultas para os jogadores. Pede confirmação.">${icon('fa-location-dot')} Colocar na cena</button>
        <button type="button" class="bt-primary" data-action="fight" ${off} data-tooltip="Coloca as criaturas na cena e cria um combate novo. Pede confirmação.">${icon('fa-swords')} Iniciar combate</button></footer></section>`;
  }

  #foeRow(r) {
    const s = this.state, swapping = s.swapFor === r.uuid;
    const alts = swapping ? alternativesFor(this.creatures ?? [], r) : [];
    const warn = r.complete === false ? ` <span class="bt-warn" data-tooltip="${e(r.issues.map(i => i.label).join('; '))}">${icon('fa-triangle-exclamation')} ficha incompleta</span>` : '';
    return `<article class="bt-foe"><img src="${e(r.img)}" alt="">
      <span class="bt-who"><button type="button" class="bt-name bt-wrap" data-action="sheet" data-id="${e(r.uuid)}">${e(r.name)}</button>
      <small>${HIERARCHIES[r.hierarchy] ?? ''}, ND ${r.nd}${r.archetypes.length ? `, ${r.archetypes.map(a => e(label(archetypes()[a]))).join(' e ')}` : ''}${warn}</small></span>
      <div class="bt-qty"><button type="button" data-action="qty" data-id="${e(r.uuid)}" data-step="-1" aria-label="Menos ${e(r.name)}">${icon('fa-minus')}</button><output>${r.quantity}</output><button type="button" data-action="qty" data-id="${e(r.uuid)}" data-step="1" aria-label="Mais ${e(r.name)}">${icon('fa-plus')}</button></div>
      <span class="bt-xp">${n(creatureXP(r.nd, r.hierarchy) * r.quantity)} XP</span>
      <div class="bt-foe-tools"><button type="button" class="bt-link" data-action="swap" data-id="${e(r.uuid)}" aria-pressed="${swapping}">${icon('fa-right-left')} Trocar</button><button type="button" class="bt-link" data-action="remove" data-id="${e(r.uuid)}">${icon('fa-xmark')} Remover</button></div>
      ${swapping ? `<ul class="bt-alts">${alts.length ? alts.map(a => `<li><button type="button" data-action="doswap" data-id="${e(r.uuid)}" data-to="${e(a.uuid)}">${e(a.name)}</button><small>ND ${a.nd}, ${n(creatureXP(a.nd, a.hierarchy))} XP</small></li>`).join('') : '<li><small>Nenhuma criatura parecida nos filtros atuais.</small></li>'}</ul>` : ''}</article>`;
  }

  #gauge(cost, rating) {
    const max = Math.max(rating.marks.at(-1).budget * 1.15, cost.total), at = value => `${Math.min(100, value / max * 100).toFixed(1)}%`;
    return `<div class="bt-gauge bt-${rating.id}"><div class="bt-verdict"><strong>${rating.label}</strong><span>${n(cost.total)} de ${n(this.budget.budget)} XP</span></div>
      <div class="bt-bar" role="img" aria-label="Combate ${rating.label}"><i style="width:${at(cost.total)}"></i>${rating.marks.map(m => `<em class="bt-${m.id}" style="left:${at(m.budget)}" data-tooltip="${DIFFICULTIES[m.id].label}: ${n(m.budget)} XP"></em>`).join('')}</div>
      <p>Pela tabela do livro: ${n(cost.base)} XP das criaturas${cost.extras ? `, mais ${n(cost.crowd)} porque são ${cost.count}` : ''}. Recompensa: <b>${n(Math.floor(cost.base / this.state.party.length))} XP</b> para cada personagem.${this.state.difficulty === 'deadly' ? ' Mortal é um degrau da mesa; o livro vai só até Difícil.' : ''}</p></div>`;
  }

  #estimate({ result, quality, partyOk }, rating) {
    const s = this.state;
    if (!result) return `<div class="bt-forecast bt-p-none"><h3>Estimativa pelas fichas</h3><p>${partyOk.length ? 'Sem estimativa: nenhuma criatura do combate tem ficha legível.' : 'Sem estimativa: nenhum personagem do grupo tem ficha legível (vida e ataque).'}</p>${quality.lines.map(l => `<p class="bt-note">${icon('fa-triangle-exclamation')} ${e(l)}</p>`).join('')}</div>`;
    const pressure = PRESSURE[result.pressure];
    const why = explain(result, { quality, rating, level: this.level, rows: s.rows, partySize: s.party.length });
    const sim = s.sim;
    return `<div class="bt-forecast bt-p-${result.pressure}"><h3>Pressão sobre o grupo: <b>${pressure.label}</b> <span class="bt-conf bt-conf-${quality.level}">${quality.label}</span></h3>
      <p>${e(pressure.text)} ${result.stalled ? 'A luta trava.' : `Cerca de ${result.rounds} rodada${result.rounds === 1 ? '' : 's'}.`} O grupo vence em cerca de ${pct(result.winRate)} de 200 lutas simuladas. É uma estimativa, não uma previsão.</p>
      <h4>Por quê</h4><ul class="bt-why">${why.map(l => `<li>${e(l)}</li>`).join('')}</ul>
      <div class="bt-sim"><button type="button" data-action="simulate">${icon('fa-dice-d20')} Simular 500 lutas</button>
        ${sim ? `<p>Em ${sim.runs} lutas simuladas: o grupo vence em <b>${pct(sim.winRate)}</b>; alguém cai em <b>${pct(sim.anyDownRate)}</b>; perde em média <b>${pct(sim.drain)}</b> da vida (de ${pct(sim.drainLow)} a ${pct(sim.drainHigh)} na maioria das lutas); duram cerca de ${Math.round(sim.rounds)} rodadas.</p>` : '<p>Joga a luta com dados, muitas vezes, e mostra as chances.</p>'}</div>
      <p class="bt-fine">O modelo conta acerto, dano, RD e vida das fichas. Não conta posição, magias de controle, catarse, recarga nem cura.</p></div>`;
  }

  _attachFrameListeners() {
    super._attachFrameListeners();
    installFilterPopovers();
    const root = this.element, zones = () => root.querySelectorAll('[data-dropzone]');
    root.addEventListener('dragstart', event => {
      const row = event.target.closest?.('li[data-uuid]');
      if (row) event.dataTransfer.setData('text/plain', JSON.stringify({ type: 'Actor', uuid: row.dataset.uuid }));
    });
    root.addEventListener('dragover', event => {
      event.preventDefault();
      const zone = event.target.closest?.('[data-dropzone]');
      for (const z of zones()) z.classList.toggle('is-over', z === zone);
    });
    root.addEventListener('dragleave', event => { if (!root.contains(event.relatedTarget)) for (const z of zones()) z.classList.remove('is-over'); });
    root.addEventListener('drop', event => {
      event.preventDefault();
      for (const z of zones()) z.classList.remove('is-over');
      this.dropData(foundry.applications.ux.TextEditor.implementation.getDragEventData(event)).catch(error => ui.notifications.error(error.message));
    });
    root.addEventListener('change', event => this.#onInput(event.target));
    let timer;
    root.addEventListener('input', event => {
      if (event.target.name !== 'query') return;
      clearTimeout(timer); timer = setTimeout(() => this.#onInput(event.target), 220);
    });
  }

  #onInput(input) {
    const s = this.state, bounded = max => Math.min(max, Math.max(1, Math.round(Number(input.value) || 1)));
    if (input.dataset.level) {
      const hero = s.party.find(p => p.uuid === input.dataset.level);
      if (!hero) return;
      hero.level = bounded(20); s.options = []; s.sim = null;
    } else if (input.name === 'query') {
      if (s.query === input.value) return;
      s.query = input.value; s.limit = 40;
    } else if (input.name === 'minND' || input.name === 'maxND') s[input.name] = bounded(MAX_ND);
    else if (input.name === 'type') { s.types = input.value ? [input.value] : []; s.limit = 40; }
    else if (input.name === 'region') { s.region = input.value; s.limit = 40; }
    else if (input.name === 'role') { s.roles = input.value ? [input.value] : []; s.limit = 40; }
    else if (input.name === 'ready') s.ready = input.checked;
    else if (input.name === 'people') { s.people = input.checked; s.limit = 40; }
    else if (input.name === 'efficiency') { s.efficiency = EFFICIENCY[input.value] ? input.value : 'standard'; s.options = []; s.sim = null; }
    else return;
    this.#refresh(['query', 'minND', 'maxND', 'type', 'role', 'region', 'ready', 'people'].includes(input.name) ? 'list' : 'all');
  }

  /** Personagem vai para o grupo, criatura vai para o combate, pasta entra inteira. */
  async dropData(data) {
    if (!['Actor', 'Token', 'Folder'].includes(data?.type)) throw Error('Arraste um personagem, uma criatura ou uma pasta de atores.');
    const doc = await fromUuid(data.uuid);
    if (data.type === 'Folder') for (const actor of [...(doc?.contents ?? [])]) this.take(actor);
    else this.take(doc?.actor ?? doc);
    return this.#refresh(data.type === 'Actor' && (doc?.actor ?? doc)?.type === 'npc' ? 'result' : 'all');
  }

  take(actor) {
    if (!actor) return;
    this.state.sim = null;
    if (actor.type === 'character') {
      if (!this.state.party.some(p => p.uuid === actor.uuid)) this.state.party.push(heroFrom(actor));
      this.state.options = [];
    } else if (actor.type === 'npc') this.addCreature(this.creatures?.find(c => c.uuid === actor.uuid) ?? creatureFrom(actor, 'Mundo'));
    else ui.notifications.warn(`${actor.name} não é personagem nem criatura.`);
  }

  addCreature(creature) {
    this.state.sim = null;
    const row = this.state.rows.find(r => r.uuid === creature.uuid);
    if (row) row.quantity++; else this.state.rows.push({ ...creature, quantity: 1 });
  }


  /** Sugere usando o orçamento do livro e reordena pelas fichas. Só fichas completas entram. */
  suggest() {
    const s = this.state, analysis = this.analyze(), base = this.pool.filter(c => c.complete !== false);
    const score = rows => pressureScore(analysis.partyOk.length ? estimate(analysis.partyOk, prepareEnemies(rows, this.baseline).enemies, { efficiency: s.efficiency }) : null, s.difficulty);
    const options = suggestEncounters(base, { budget: this.budget.budget, level: this.level, battle: s.battle, seed: Math.floor(Math.random() * 1e9), score: analysis.partyOk.length ? score : null });
    // A escolha usa a conta rápida; o rótulo de cada opção usa o mesmo veredito simulado da tela.
    return options.map(option => {
      const result = this.analyze(option.rows).result;
      return result ? { ...option, note: `pressão ${PRESSURE_ORDER.indexOf(result.pressure) + 1}/4` } : option;
    });
  }

  async run(action, id, target) {
    const s = this.state, { DialogV2 } = foundry.applications.api, copy = option => option.rows.map(r => ({ ...r }));
    if (!['sheet', 'swap', 'simulate'].includes(action)) s.sim = null;
    switch (action) {
      case 'party': {
        const actors = new Set(game.users.filter(u => !u.isGM && u.character).map(u => u.character));
        if (!actors.size) throw Error('Nenhum jogador tem personagem associado.');
        s.party = []; for (const actor of actors) this.take(actor);
        break;
      }
      case 'tokens':
        if (!canvas.tokens?.controlled.length) throw Error('Selecione os tokens na cena primeiro.');
        for (const t of canvas.tokens.controlled) this.take(t.document.actorLink ? game.actors.get(t.document.actorId) : t.actor);
        break;
      case 'drop': s.party = s.party.filter(p => p.uuid !== id); s.options = []; break;
      case 'difficulty': s.difficulty = id; s.options = []; break;
      case 'battle': s.battle = id; s.options = []; break;
      case 'more': s.limit += 40; break;
      case 'clearfilters': Object.assign(s, { types: [], roles: [], region: '', query: '', minND: 1, maxND: MAX_ND, ready: true, people: false, limit: 40 }); break;
      case 'suggest':
        s.options = this.suggest();
        if (s.options.length) s.rows = copy(s.options[0]);
        else ui.notifications.warn('Nenhuma combinação cabe nesse orçamento. Tente outro tipo de combate ou libere mais monstros.');
        break;
      case 'use': s.rows = copy(s.options[Number(id)]); break;
      case 'add': this.addCreature(this.creatures.find(c => c.uuid === id)); break;
      case 'qty': {
        const row = s.rows.find(r => r.uuid === id);
        row.quantity += Number(target.dataset.step);
        if (row.quantity < 1) s.rows = s.rows.filter(r => r !== row);
        break;
      }
      case 'remove': s.rows = s.rows.filter(r => r.uuid !== id); s.swapFor = null; break;
      case 'swap': s.swapFor = s.swapFor === id ? null : id; break;
      case 'doswap': {
        const to = this.creatures.find(c => c.uuid === target.dataset.to), row = s.rows.find(r => r.uuid === id);
        if (!to || !row) break;
        const same = s.rows.find(r => r.uuid === to.uuid);
        if (same) same.quantity += row.quantity; else s.rows[s.rows.indexOf(row)] = { ...to, quantity: row.quantity };
        if (same) s.rows = s.rows.filter(r => r !== row);
        s.swapFor = null;
        break;
      }
      case 'clear': s.rows = []; s.options = []; s.swapFor = null; break;
      case 'simulate': {
        const { prepared, partyOk } = this.analyze();
        s.sim = partyOk.length && prepared.enemies.length ? simulate(partyOk, prepared.enemies, { runs: 500, seed: Math.floor(Math.random() * 1e9), efficiency: s.efficiency }) : null;
        break;
      }
      case 'sheet': (await fromUuid(id))?.sheet.render({ force: true }); return;
      case 'place': case 'fight': {
        const plan = await placementPlan(s.rows);
        const lines = [`<p>Vão entrar <b>${plan.tokens}</b> tokens ocultos na cena aberta.</p>`];
        if (plan.imports) lines.push(`<p>${plan.imports} ficha(s) vêm de compêndio e serão <b>criadas</b> na pasta "QUEDAÇO - Batalhas". Nenhuma ficha existente é alterada.</p>`);
        if (action === 'fight') lines.push('<p>Também será criado um <b>combate novo</b> nesta cena. Combates que já existem não são mexidos.</p>');
        if (!await DialogV2.confirm({ window: { title: action === 'fight' ? 'Iniciar combate' : 'Colocar na cena' }, content: lines.join(''), rejectClose: false })) return;
        const tokens = await placeEncounter(s.rows);
        if (action === 'place') { ui.notifications.info(`${tokens.length} criaturas colocadas, ocultas para os jogadores.`); return; }
        const { missing } = await startCombat(tokens, s.party);
        ui.notifications.info(missing ? `Combate criado. ${missing} do grupo não têm token nesta cena.` : 'Combate criado. Role as iniciativas.');
        return;
      }
      case 'save': {
        const name = await DialogV2.prompt({
          window: { title: 'Salvar combate' }, content: '<label>Nome <input name="name" autofocus required></label>', rejectClose: false,
          ok: { label: 'Salvar', callback: (event, button) => button.form.elements.name.value.trim() }
        });
        if (!name) return;
        const entry = { id: foundry.utils.randomID(), name, difficulty: s.difficulty, party: s.party.map(p => p.uuid), rows: s.rows.map(r => ({ uuid: r.uuid, quantity: r.quantity })) };
        await game.settings.set(BATTLE_ID, BATTLE_KEY, [entry, ...game.settings.get(BATTLE_ID, BATTLE_KEY)].slice(0, 60));
        break;
      }
      case 'load': {
        const entry = game.settings.get(BATTLE_ID, BATTLE_KEY).find(x => x.id === id); let lost = 0;
        Object.assign(s, { rows: [], party: [], options: [], difficulty: entry.difficulty });
        for (const uuid of entry.party) { const actor = await fromUuid(uuid); if (actor) s.party.push(heroFrom(actor)); else lost++; }
        for (const r of entry.rows) {
          const actor = await fromUuid(r.uuid), creature = this.creatures.find(c => c.uuid === r.uuid) ?? (actor && creatureFrom(actor, 'Mundo'));
          if (creature) s.rows.push({ ...creature, quantity: r.quantity }); else lost++;
        }
        if (lost) ui.notifications.warn(`${lost} ficha(s) deste combate não existem mais.`);
        break;
      }
      case 'forget': {
        const all = game.settings.get(BATTLE_ID, BATTLE_KEY), entry = all.find(x => x.id === id);
        if (!await DialogV2.confirm({ window: { title: 'Apagar combate salvo' }, content: `<p>Apagar ${e(entry.name)}?</p>` })) return;
        await game.settings.set(BATTLE_ID, BATTLE_KEY, all.filter(x => x.id !== id));
        break;
      }
    }
    return this.#refresh(action === 'more' ? 'list' : ['add', 'qty', 'remove', 'swap', 'doswap', 'use', 'clear', 'simulate'].includes(action) ? 'result' : 'all');
  }
}
