/**
 * Regras de montagem de Cena de Combate do Skyfall RPG (Livro Básico 1.25, p. 444-447).
 * Funções puras: sem Foundry, testáveis em Node.
 */
export const HIERARCHIES = Object.freeze({ simple: 'Simples', complex: 'Complexo', boss: 'Chefão' });

/** Tabela 8-4: XP por ND e hierarquia. */
export const XP = Object.freeze({
  simple: [0, 5, 10, 25, 50, 75, 150, 200, 250, 350, 450, 550, 650, 800, 950, 1150, 1300],
  complex: [0, 20, 30, 70, 150, 250, 350, 600, 750, 950, 1300, 1650, 1950, 2400, 2800, 3350, 3850],
  boss: [0, 50, 100, 200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500]
});

/** Tabela 8-5: XP do encontro por ND, para 3, 4, 5 e 6 personagens. */
const BUDGET = Object.freeze([null,
  [40, 50, 65, 75], [75, 100, 125, 150], [150, 200, 250, 300], [350, 450, 550, 675],
  [525, 700, 875, 1050], [825, 1100, 1375, 1650], [1350, 1800, 2250, 2700], [1725, 2300, 2875, 3450],
  [2175, 2900, 3625, 4350], [2925, 3900, 4875, 5850], [3750, 5000, 6250, 7500], [4425, 5900, 7375, 8850],
  [5400, 7200, 9000, 10800], [6300, 8400, 10500, 12600], [7500, 10000, 12500, 15000], [8625, 11500, 14375, 17250]
]);

export const MAX_ND = 16;

/** Fácil, Médio e Difícil seguem a Tabela 8-3. Mortal é um degrau da mesa, além do livro. */
export const DIFFICULTIES = Object.freeze({
  easy: { id: 'easy', label: 'Fácil', offset: -2, official: true, hint: 'Gasta poucos recursos do grupo.' },
  medium: { id: 'medium', label: 'Médio', offset: 0, official: true, hint: 'Perigoso: tira vários recursos.' },
  hard: { id: 'hard', label: 'Difícil', offset: 3, official: true, hint: 'Pode derrubar um ou mais personagens.' },
  deadly: { id: 'deadly', label: 'Mortal', offset: 5, official: false, hint: 'Além da tabela do livro. Risco real de o grupo cair.' }
});

const int = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

/** Tabela 8-3. O livro dá ao Fácil 3 níveis abaixo a partir do nível 5, e 2 abaixo nos níveis 3 e 4... */
const EASY = [null, null, null, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function partyLevel(levels) {
  const valid = levels.map(Number).filter(level => level > 0);
  return valid.length ? Math.max(1, Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)) : 0;
}

/** ND do encontro para o nível do grupo; `half` indica nível 1-2 no Fácil, que o livro deixa em branco. */
export function encounterND(level, difficulty) {
  const lv = int(level, 1, 20);
  if (difficulty === 'easy') {
    if (lv <= 2) return { nd: 1, half: lv === 1 };
    return { nd: int(EASY[lv] ?? lv - 3, 1, MAX_ND), half: false };
  }
  return { nd: int(lv + DIFFICULTIES[difficulty].offset, 1, MAX_ND), half: false };
}

/** Orçamento de XP. Fora de 3-6 personagens, usa a parcela por personagem da coluna de 4. */
export function budgetFor(nd, players) {
  const row = BUDGET[int(nd, 1, MAX_ND)], count = Math.max(0, Math.round(players));
  if (!count) return 0;
  if (count >= 3 && count <= 6) return row[count - 3];
  return Math.round(row[1] / 4 * count / 5) * 5;
}

export function encounterBudget(level, players, difficulty) {
  const { nd, half } = encounterND(level, difficulty), full = budgetFor(nd, players);
  return { nd, half, budget: half ? Math.round(full / 2) : full };
}

export function creatureXP(nd, hierarchy) {
  const table = XP[hierarchy] ?? XP.complex;
  return table[int(nd, 1, MAX_ND)];
}

/** Custo total: soma das ameaças + uma Complexa do maior ND a cada 3 criaturas. */
export function encounterCost(creatures) {
  let base = 0, count = 0, topND = 0;
  for (const { nd, hierarchy, quantity = 1 } of creatures) {
    if (quantity <= 0) continue;
    base += creatureXP(nd, hierarchy) * quantity; count += quantity; topND = Math.max(topND, int(nd, 1, MAX_ND));
  }
  const extras = Math.floor(count / 3), crowd = extras * creatureXP(topND, 'complex');
  return { base, count, topND, extras, crowd: count ? crowd : 0, total: base + (count ? crowd : 0) };
}

/** Classifica o custo atual comparando com os orçamentos do grupo. */
export function rateEncounter(total, level, players) {
  if (!players || !total) return null;
  const marks = Object.keys(DIFFICULTIES).map(id => ({ id, budget: encounterBudget(level, players, id).budget }));
  let current = { id: 'trivial', label: 'Trivial' };
  // Cada faixa começa no meio do caminho entre o orçamento anterior e o seu.
  marks.forEach((mark, index) => {
    const floor = index ? (marks[index - 1].budget + mark.budget) / 2 : mark.budget * 0.5;
    if (total >= floor) current = DIFFICULTIES[mark.id];
  });
  const last = marks.at(-1).budget;
  if (total > last * 1.35) current = { id: 'impossible', label: 'Esmagador' };
  return { id: current.id, label: current.label, marks };
}
