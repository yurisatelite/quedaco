/**
 * Modelo de combate da calculadora de batalha. Funções puras, sem Foundry.
 *
 * Duas formas de olhar a mesma luta:
 *  - `estimate`: conta com médias, responde na hora e é o que a tela mostra enquanto você troca criaturas.
 *  - `simulate`: joga a luta rodada a rodada, com dados, muitas vezes. Serve para conferir a estimativa (ver
 *    tests/battle-validation.test.mjs) e para o botão "Simular".
 *
 * Fatos do livro usados (Livro Básico 1.25, cap. 8): criatura Simples tem 1 PV e morre se o dano superar a sua
 * RD, com dano fixo; Chefão joga iniciativa 3 vezes e tem 3 turnos por rodada; Simples dividem a iniciativa.
 * Suposições nossas, e não do livro: acerto = d20 + bônus contra a proteção (5% a 95%); o grupo foca a criatura
 * mais ferida; as criaturas atacam alvos ao acaso; ninguém cura e quem chega a 0 PV sai da luta.
 * Fora do modelo: posição, alcance, magias de controle, catarse, recarga, críticos e reações.
 */
export const CALIBRATION = Object.freeze({ heroOutput: 2, heroToughness: 1 / 0.65 });

/** Quão afiado é o grupo. Multiplica o dano do grupo; não mexe nas criaturas. */
export const EFFICIENCY = Object.freeze({
  careful: { id: 'careful', label: 'Cauteloso', factor: 0.75, hint: 'Grupo que gasta pouco recurso e erra mais.' },
  standard: { id: 'standard', label: 'Padrão', factor: 1, hint: 'Calibragem de partida.' },
  sharp: { id: 'sharp', label: 'Afiado', factor: 1.3, hint: 'Grupo otimizado, que combina habilidades.' }
});

export const PRESSURE = Object.freeze({
  light: { id: 'light', label: 'Leve', text: 'O grupo deve passar com folga.' },
  moderate: { id: 'moderate', label: 'Moderada', text: 'Vai custar vida e recursos.' },
  high: { id: 'high', label: 'Alta', text: 'Alguém pode cair.' },
  extreme: { id: 'extreme', label: 'Extrema', text: 'O grupo tende a perder se lutar de frente.' }
});
export const PRESSURE_ORDER = Object.freeze(['light', 'moderate', 'high', 'extreme']);

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const hitChance = (bonus, protection) => clamp((21 + (Number(bonus) || 0) - (Number(protection) || 0)) / 20, 0.05, 0.95);
export const pressureOf = drain => drain < 0.35 ? 'light' : drain < 0.6 ? 'moderate' : drain < 0.85 ? 'high' : 'extreme';

export function seededRandom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Prepara os dois lados: o grupo ganha o ajuste de calibragem, as criaturas são repetidas pela quantidade. */
export function prepareSides(party, enemies, { efficiency = 'standard', calibration = CALIBRATION } = {}) {
  const factor = (EFFICIENCY[efficiency] ?? EFFICIENCY.standard).factor;
  const heroes = party.filter(p => p.hp > 0).map(p => {
    const hp = p.hp * calibration.heroToughness;
    return { ...p, attacks: (p.attacks ?? 1) * calibration.heroOutput * factor, turns: p.turns ?? 1, hp, left: hp, max: hp };
  });
  const foes = [];
  for (const enemy of enemies) for (let i = 0; i < (enemy.quantity ?? 1); i++) {
    // Simples do livro têm 1 PV e morrem com qualquer dano acima da RD. Se a ficha tem mais PV, vale a ficha.
    const oneHit = Boolean(enemy.simple) && !(enemy.hp > 1), hp = oneHit ? 1 : enemy.hp;
    foes.push({ ...enemy, attacks: enemy.attacks ?? 1, turns: enemy.turns ?? 1, hp, left: hp, max: hp, oneHit });
  }
  return { heroes, foes };
}

const perRound = (attacker, target) => hitChance(attacker.bonus, target.protection) * Math.max(0, attacker.damage - (target.dr || 0)) * attacker.attacks * attacker.turns;

/** Números que explicam o resultado: quanto cada lado causa por rodada e quem é a maior ameaça. */
export function metricsOf(heroes, foes) {
  const live = foes.filter(f => f.hp > 0);
  const avg = (list, fn) => list.length ? list.reduce((sum, item) => sum + fn(item), 0) / list.length : 0;
  const partyHp = heroes.reduce((sum, h) => sum + h.hp, 0);
  const simples = live.filter(f => f.oneHit), others = live.filter(f => !f.oneHit);
  // Dano do grupo por rodada contra uma criatura "média" do combate; Simples contam como mortes por rodada.
  const heroDpr = heroes.reduce((sum, h) => sum + avg(live, f => f.oneHit ? 0 : perRound(h, f)), 0);
  const heroKills = heroes.reduce((sum, h) => sum + avg(live, f => f.oneHit && h.damage > (f.dr || 0) ? hitChance(h.bonus, f.protection) * h.attacks : 0), 0);
  const foeHp = others.reduce((sum, f) => sum + f.hp, 0);
  const foeDpr = live.reduce((sum, f) => sum + avg(heroes, h => perRound(f, h)), 0);
  const threats = live.map(f => ({ name: f.name, dpr: avg(heroes, h => perRound(f, h)) })).sort((a, b) => b.dpr - a.dpr);
  const share = new Map();
  for (const t of threats) share.set(t.name, (share.get(t.name) ?? 0) + t.dpr);
  const topThreats = [...share.entries()].map(([name, dpr]) => ({ name, dpr, share: foeDpr ? dpr / foeDpr : 0 })).sort((a, b) => b.dpr - a.dpr).slice(0, 3);
  const heroHit = avg(heroes, h => avg(live, f => hitChance(h.bonus, f.protection))), foeHit = avg(live, f => avg(heroes, h => hitChance(f.bonus, h.protection)));
  const shielded = others.filter(f => heroes.length && heroes.every(h => h.damage <= (f.dr || 0) + 1)).map(f => f.name);
  return {
    partyHp, partyDpr: heroDpr, simpleCount: simples.length, simpleKillsPerRound: heroKills, foeHp, foeDpr,
    roundsToWin: (foeHp ? foeHp / Math.max(heroDpr, 0.001) : 0) + (simples.length ? simples.length / Math.max(heroKills, 0.001) : 0),
    roundsToLose: partyHp / Math.max(foeDpr, 0.001), threats: topThreats, heroHit, foeHit, shielded,
    heroTurns: heroes.length, foeTurns: live.reduce((sum, f) => sum + f.turns, 0), foeCount: live.length
  };
}

/** Estimativa por médias. Devolve também as métricas usadas pelo texto de explicação. */
export function estimate(party, enemies, { maxRounds = 20, efficiency, calibration } = {}) {
  const { heroes, foes } = prepareSides(party, enemies, { efficiency, calibration });
  if (!heroes.length || !foes.length || foes.some(f => !(f.left > 0))) return null;
  const metrics = metricsOf(heroes, foes), total = heroes.reduce((sum, h) => sum + h.max, 0);
  let rounds = 0;
  while (rounds < maxRounds && heroes.some(h => h.left > 0) && foes.some(f => f.left > 0)) {
    rounds++;
    for (const hero of heroes.filter(h => h.left > 0)) {
      const target = foes.filter(f => f.left > 0).sort((a, b) => a.left - b.left)[0]; if (!target) break;
      if (target.oneHit) { if (hero.damage > (target.dr || 0)) target.left -= hitChance(hero.bonus, target.protection) * hero.attacks * hero.turns; }
      else target.left -= perRound(hero, target);
    }
    for (const foe of foes.filter(f => f.left > 0)) {
      const alive = heroes.filter(h => h.left > 0); if (!alive.length) break;
      for (const hero of alive) hero.left -= perRound(foe, hero) / alive.length;
    }
  }
  const left = heroes.reduce((sum, h) => sum + Math.max(0, h.left), 0);
  const drain = clamp(1 - left / total, 0, 1), won = !foes.some(f => f.left > 0);
  return { rounds, won, drain, pressure: pressureOf(drain), stalled: rounds >= maxRounds && !won && heroes.some(h => h.left > 0), metrics, estimated: true };
}

/** Uma luta com dados. */
function fightOnce(party, enemies, random, { efficiency, calibration, foePolicy = 'random', maxRounds = 30 }) {
  const { heroes, foes } = prepareSides(party, enemies, { efficiency, calibration });
  const total = heroes.reduce((sum, h) => sum + h.max, 0), pick = list => list[Math.floor(random() * list.length)];
  const count = value => Math.floor(value) + (random() < value - Math.floor(value) ? 1 : 0);
  const act = (actor, enemiesList, isHero) => {
    for (let i = 0, n = count(actor.attacks); i < n; i++) {
      const alive = enemiesList.filter(t => t.left > 0); if (!alive.length) return;
      const target = isHero || foePolicy === 'focus' ? alive.reduce((a, b) => (b.left < a.left ? b : a)) : pick(alive);
      if (random() >= hitChance(actor.bonus, target.protection)) continue;
      const damage = actor.damage - (target.dr || 0);
      if (damage <= 0) continue;
      target.left = target.oneHit ? 0 : target.left - damage;
    }
  };
  let rounds = 0;
  while (rounds < maxRounds && heroes.some(h => h.left > 0) && foes.some(f => f.left > 0)) {
    rounds++;
    // Cada "vez" tem um valor de iniciativa. Simples dividem um só; Chefão joga três.
    const slots = heroes.map(h => ({ key: random(), units: [h], hero: true }));
    const crowd = foes.filter(f => f.simple);
    if (crowd.length) slots.push({ key: random(), units: crowd });
    for (const foe of foes.filter(f => !f.simple)) for (let i = 0; i < foe.turns; i++) slots.push({ key: random(), units: [foe] });
    slots.sort((a, b) => b.key - a.key);
    for (const slot of slots) for (const unit of slot.units) {
      if (unit.left <= 0) continue;
      if (slot.hero) act(unit, foes, true); else act(unit, heroes, false);
    }
  }
  const left = heroes.reduce((sum, h) => sum + Math.max(0, h.left), 0), won = !foes.some(f => f.left > 0);
  return { won, rounds, down: heroes.filter(h => h.left <= 0).length, drain: clamp(1 - left / total, 0, 1), heroes: heroes.length };
}

/** Muitas lutas. Resultado em frações, não em uma luta só. */
export function simulate(party, enemies, { runs = 500, seed = 1, efficiency, calibration, foePolicy } = {}) {
  if (!party.some(p => p.hp > 0) || !enemies.length) return null;
  const random = seededRandom(seed), results = [];
  for (let i = 0; i < runs; i++) results.push(fightOnce(party, enemies, random, { efficiency, calibration, foePolicy }));
  const mean = fn => results.reduce((sum, r) => sum + fn(r), 0) / runs, drains = results.map(r => r.drain).sort((a, b) => a - b);
  const drain = mean(r => r.drain);
  return {
    runs, winRate: mean(r => (r.won ? 1 : 0)), anyDownRate: mean(r => (r.down > 0 ? 1 : 0)), downAvg: mean(r => r.down),
    lossRate: mean(r => (!r.won ? 1 : 0)), drain, drainLow: drains[Math.floor(runs * 0.1)], drainHigh: drains[Math.min(runs - 1, Math.floor(runs * 0.9))],
    rounds: mean(r => r.rounds), pressure: pressureOf(drain), heroes: party.filter(p => p.hp > 0).length
  };
}

/** Nunca chama de leve ou moderada uma luta que o grupo perde com frequência. */
export function pressureFromSimulation({ drain, winRate }) {
  const base = PRESSURE_ORDER.indexOf(pressureOf(drain)), floor = winRate < 0.5 ? 3 : winRate < 0.8 ? 2 : 0;
  return PRESSURE_ORDER[Math.max(base, floor)];
}

/**
 * O que a tela mostra: as métricas da estimativa com o veredito de 200 lutas simuladas. Com fichas reais a conta por
 * médias é otimista (o dano não se espalha por igual), e o rótulo precisa avisar do perigo. Semente fixa: mesmo
 * combate, mesmo resultado.
 */
export function judge(party, enemies, { efficiency, calibration, runs = 200 } = {}) {
  const est = estimate(party, enemies, { efficiency, calibration });
  if (!est) return null;
  const sim = simulate(party, enemies, { runs, seed: 7, efficiency, calibration });
  return { ...est, won: sim.winRate >= 0.5, drain: sim.drain, winRate: sim.winRate, pressure: pressureFromSimulation(sim), estimatedDrain: est.drain };
}

const n1 = value => (Math.round(value * 10) / 10).toLocaleString('pt-BR');
const rounds = value => value < 1.5 ? 'cerca de 1 rodada' : `cerca de ${Math.round(value)} rodadas`;

/**
 * Explica o resultado em frases curtas, em português simples.
 * `quality` vem de `assessQuality` (battle-data) e fala das fichas incompletas.
 */
export function explain(result, { quality = null, rating = null, level = 1, rows = [], partySize = 0 } = {}) {
  if (!result) return [];
  const m = result.metrics, lines = [];
  const verdict = result.won
    ? { light: 'O grupo vence sem sofrer muito.', moderate: 'O grupo vence, mas sai machucado.', high: 'O grupo vence por pouco: é provável que alguém caia.', extreme: 'O grupo até vence na média, mas quase tudo dá errado no caminho.' }[result.pressure]
    : result.stalled ? 'A luta não se resolve: o grupo não consegue furar as defesas deles.' : 'Na média, o grupo perde essa luta.';
  lines.push(verdict);
  lines.push(`O grupo causa cerca de ${n1(m.partyDpr + m.simpleKillsPerRound)} de dano por rodada${m.simpleCount ? ' (contando as criaturas Simples derrubadas)' : ''} e precisa de ${rounds(m.roundsToWin)} para vencer. Eles causam cerca de ${n1(m.foeDpr)} por rodada contra ${n1(m.partyHp)} de vida do grupo: levariam ${rounds(m.roundsToLose)} para derrubar todos.`);
  if (m.roundsToWin > m.roundsToLose) lines.push('Eles derrubam o grupo antes de o grupo derrubá-los. Esse é o motivo de a luta ser perigosa.');
  else if (m.roundsToWin < m.roundsToLose * 0.4) lines.push('O grupo acaba com a luta muito antes de eles ficarem perigosos.');
  const top = m.threats[0];
  if (top && m.threats.length > 1 && top.share >= 0.45) lines.push(`${top.name} concentra ${Math.round(top.share * 100)}% do dano deles. Derrubá-lo primeiro muda a luta.`);
  if (m.foeTurns > m.heroTurns * 1.5) lines.push(`Eles têm ${m.foeTurns} turnos por rodada contra ${m.heroTurns} do grupo. Isso pesa mais que a força individual de cada um.`);
  if (m.heroHit < 0.45) lines.push(`O grupo acerta pouco (${Math.round(m.heroHit * 100)}% dos ataques): as proteções deles são altas para o nível.`);
  if (m.foeHit > 0.8) lines.push(`Eles acertam quase sempre (${Math.round(m.foeHit * 100)}%): as proteções do grupo não seguram.`);
  if (m.shielded.length) lines.push(`${[...new Set(m.shielded)].join(', ')}: a RD anula quase todo o dano comum do grupo. Armas ou magias mais fortes fazem diferença aqui.`);
  const strong = rows.filter(r => r.nd >= level + 3);
  if (strong.length) lines.push(`${strong.map(r => r.name).join(', ')}: ND ${strong.length > 1 ? 'altos' : 'alto'} demais para o nível do grupo. O livro trata isso como ameaça difícil só por si.`);
  const BOOK_STEP = { easy: 0, medium: 1, hard: 2, deadly: 3, impossible: 3 };
  if (rating && rating.id in BOOK_STEP && Math.abs(BOOK_STEP[rating.id] - PRESSURE_ORDER.indexOf(result.pressure)) >= 2) {
    const book = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil', deadly: 'Mortal', impossible: 'Esmagador' }[rating.id];
    if (book) lines.push(`Pela tabela do livro (XP) o combate é ${book}. A estimativa pelas fichas olha o dano e a vida reais, por isso os dois podem divergir.`);
  }
  if (partySize && m.foeCount > partySize * 3) lines.push(`São ${m.foeCount} criaturas contra ${partySize} personagens: a rodada vai demorar.`);
  if (quality?.lines?.length) lines.push(...quality.lines);
  return lines;
}
