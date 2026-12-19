import { BATTLE_ID, BATTLE_KEY } from './battle-foundry.mjs';
import { encounterBudget, encounterCost, rateEncounter } from './battle-rules.mjs';
import { suggestEncounters } from './battle-generator.mjs';
import { estimate, simulate } from './battle-model.mjs';

/**
 * Calculadora de batalha dentro do QUEDAÇO. Só aparece para a Mestra.
 * Se o módulo antigo `quedaco-batalha` estiver ativo, esta versão não registra nada (nem botão, nem API),
 * para não haver dois botões, duas janelas e dois "Montar batalha". Desative o antigo para usar esta.
 */
const OLD_ID = 'quedaco-batalha';
const oldActive = () => Boolean(game.modules?.get(OLD_ID)?.active);
let app, stale = false;

async function open() {
  if (!game.user?.isGM) return ui.notifications.warn('A calculadora de batalha é uma ferramenta da Mestra.');
  if (game.system?.id !== 'skyfall') return ui.notifications.warn('A calculadora de batalha é feita para o sistema Skyfall.');
  const { BattleApp } = await import('./panels/battle.mjs');
  app ??= new BattleApp();
  if (stale) { app.creatures = null; stale = false; }
  app.render({ force: true });
  return app;
}

Hooks.once('init', () => {
  if (oldActive()) return;
  game.settings.register(BATTLE_ID, BATTLE_KEY, { scope: 'world', config: false, type: Array, default: [] });
});

Hooks.once('ready', () => {
  if (game.system?.id !== 'skyfall') return;
  if (oldActive()) {
    if (game.user?.isGM) ui.notifications.warn('QUEDAÇO: o módulo "QUEDAÇO - Batalha" (antigo) está ativo, então a calculadora nova ficou desligada. Desative o antigo para usar a nova.', { permanent: false });
    return;
  }
  const module = game.modules.get(BATTLE_ID);
  module.api = Object.freeze({ ...module.api, openBattle: open, battle: Object.freeze({ encounterBudget, encounterCost, rateEncounter, suggestEncounters, estimate, simulate }), capabilities: Object.freeze({ ...module.api?.capabilities, battleCalculator: true }) });
  Hooks.callAll('quedaco:register', module.api);
});

// A lista de criaturas é relida na próxima abertura quando uma ficha da mesa muda, mesmo que a mudança seja com a janela aberta.
for (const hook of ['createActor', 'updateActor', 'deleteActor']) Hooks.on(hook, () => { stale = true; });

Hooks.on('renderActorDirectory', (directory, html) => {
  if (!game.user?.isGM || oldActive() || game.system?.id !== 'skyfall') return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector('[data-quedaco-battle]')) return;
  const button = document.createElement('button');
  button.type = 'button'; button.dataset.quedacoBattle = '';
  button.innerHTML = '<i class="fa-solid fa-swords"></i> Montar batalha';
  button.addEventListener('click', open);
  (root.querySelector('.header-actions') ?? root.querySelector('.directory-header') ?? root).append(button);
});

Hooks.on('getSceneControlButtons', controls => {
  if (!game.user?.isGM || oldActive()) return;
  const tool = { name: 'quedaco-battle', title: 'QUEDAÇO - Calculadora de batalha', icon: 'fa-solid fa-swords', button: true, order: 98, onChange: () => open(), onClick: () => open() };
  const group = Array.isArray(controls) ? controls.find(row => row.name === 'tokens') ?? controls[0] : controls.tokens ?? Object.values(controls)[0];
  if (Array.isArray(group?.tools)) { if (!group.tools.some(row => row.name === tool.name)) group.tools.push(tool); } else if (group?.tools) group.tools[tool.name] = tool;
});
