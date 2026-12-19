/**
 * Leitura de fichas para a calculadora de batalha. Funções puras: a camada do Foundry só entrega os
 * números crus (`raw`) e este arquivo decide o que é confiável, o que falta e o que fazer com a falta.
 */
const NUMBER_WORDS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const median = values => { const s = values.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** Média de uma fórmula de dados simples ("2d6 + @str", "1d8+3"). Devolve NaN se não souber ler. */
export function averageFormula(formula, data = {}) {
  let text = String(formula ?? '').replace(/\[[^\]]*\]/g, '').replace(/@([\w.]+)/g, (_, path) => {
    const value = path.split('.').reduce((node, key) => node?.[key], data);
    return Number.isFinite(Number(value)) ? `(${Number(value)})` : 'NaN';
  });
  text = text.replace(/(\d*)d(\d+)/gi, (_, count, faces) => `(${(Number(count || 1) * (Number(faces) + 1)) / 2})`);
  if (!text.trim() || !/^[\d+\-*/().\s]+$/.test(text)) return NaN;
  try { const value = Function(`"use strict";return (${text})`)(); return Number.isFinite(value) ? value : NaN; } catch { return NaN; }
}

/** "realiza 3 ataques", "dois ataques" no texto da ficha. 0 = não achou. */
export function multiattackCount(text) {
  const clean = norm(String(text ?? '').replace(/<[^>]*>/g, ' '));
  const match = clean.match(/(\d+|um|uma|dois|duas|tres|quatro|cinco|seis)\s+ataques?/);
  if (!match) return 0;
  const value = Number(match[1]) || NUMBER_WORDS[match[1]] || 0;
  return value >= 1 && value <= 6 ? value : 0;
}

/**
 * Transforma os números crus de uma ficha em `stats` do modelo e lista o que está faltando.
 * raw: { kind, hierarchy, hp, dr, protections:number[], best, proficiency, attacks:[{value,limited}], multi, weaponAvg }
 */
export function buildStats(raw) {
  const issues = [], npc = raw.kind === 'npc', simple = raw.hierarchy === 'simple';
  const attacks = (raw.attacks ?? []).filter(a => Number.isFinite(a.value) && a.value > 0);
  const common = attacks.filter(a => !a.limited), usual = common.length ? common : attacks;
  let damage = 0;
  if (usual.length) damage = npc ? usual.reduce((sum, a) => sum + a.value, 0) / usual.length : Math.max(...usual.map(a => a.value));
  else if (!npc && raw.weaponAvg > 0) { damage = raw.weaponAvg; issues.push({ code: 'weapon', severity: 'minor', label: 'ataque lido só pelo dado da arma' }); }
  const hp = Number(raw.hp) || 0;
  if (!simple && hp <= 0) issues.push({ code: 'hp', severity: 'critical', label: 'sem pontos de vida' });
  if (damage <= 0) issues.push({ code: 'damage', severity: 'critical', label: 'nenhum ataque com dano' });
  if (simple && hp > 1) issues.push({ code: 'simplehp', severity: 'minor', label: `Simples com ${hp} PV na ficha (no livro é 1); usei o PV da ficha` });
  if (raw.itemHierarchy && raw.itemHierarchy !== raw.hierarchy) issues.push({ code: 'hierarchy', severity: 'minor', label: `hierarquia da ficha (${raw.hierarchy}) difere do item (${raw.itemHierarchy})` });
  const protections = (raw.protections ?? []).filter(Number.isFinite);
  if (!protections.length) issues.push({ code: 'protection', severity: 'minor', label: 'proteções em branco (usei 10)' });
  if (!(raw.proficiency > 0) || !(raw.best > 0)) issues.push({ code: 'bonus', severity: 'minor', label: 'bônus de ataque incerto' });
  const stats = {
    name: raw.name, hp, dr: Number(raw.dr) || 0, protection: protections.length ? protections.reduce((a, b) => a + b, 0) / protections.length : 10,
    bonus: (Number(raw.best) || 0) + (Number(raw.proficiency) || 2), damage,
    attacks: Math.max(1, raw.multi || 1), turns: raw.hierarchy === 'boss' ? 3 : 1, simple
  };
  return { stats, issues, complete: !issues.some(i => i.severity === 'critical'), exact: issues.length === 0 };
}

const key = c => `${c.hierarchy}|${c.nd}`;
const FIELDS = ['hp', 'dr', 'protection', 'bonus', 'damage', 'attacks'];

/** Mediana das fichas completas por hierarquia e ND. Serve só para tapar buracos, sempre avisando. */
export function buildBaseline(creatures) {
  const groups = new Map();
  for (const c of creatures) if (c.complete && c.exact !== false) { const k = key(c); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c.stats); }
  const table = new Map();
  for (const [k, list] of groups) if (list.length >= 3) table.set(k, Object.fromEntries(FIELDS.map(f => [f, median(list.map(s => s[f]))])));
  return { table, size: table.size };
}

function baselineFor(creature, baseline) {
  if (!baseline?.size) return null;
  const direct = baseline.table.get(key(creature));
  if (direct) return direct;
  for (const delta of [1, -1, 2, -2]) { const near = baseline.table.get(`${creature.hierarchy}|${creature.nd + delta}`); if (near) return { ...near, approximate: true }; }
  return null;
}

/**
 * Prepara as criaturas do combate para a conta. Ficha incompleta recebe a mediana do mesmo ND e hierarquia
 * (marcada como estimada); sem mediana, fica de fora. Nada disso é silencioso: o resultado lista tudo.
 */
export function prepareEnemies(rows, baseline) {
  const enemies = [], filled = [], excluded = [];
  for (const row of rows) {
    if (row.complete !== false) { enemies.push({ ...row.stats, name: row.name, quantity: row.quantity }); if (row.issues?.length) filled.push({ name: row.name, minor: true, issues: row.issues }); continue; }
    const base = baselineFor(row, baseline);
    if (!base) { excluded.push({ name: row.name, issues: row.issues }); continue; }
    const stats = { ...row.stats };
    for (const issue of row.issues.filter(i => i.severity === 'critical')) {
      if (issue.code === 'hp') stats.hp = base.hp;
      if (issue.code === 'damage') { stats.damage = base.damage; stats.attacks = Math.max(stats.attacks, Math.round(base.attacks)); }
    }
    enemies.push({ ...stats, name: row.name, quantity: row.quantity });
    filled.push({ name: row.name, issues: row.issues, approximate: Boolean(base.approximate) });
  }
  return { enemies, filled, excluded };
}

/** Resumo de qualidade em frases, para aparecer junto do resultado. */
export function assessQuality({ filled = [], excluded = [], partyIssues = [] }) {
  const lines = [];
  const crit = filled.filter(f => !f.minor), minor = filled.filter(f => f.minor);
  if (crit.length) lines.push(`Atenção: ${crit.map(f => f.name).join(', ')} ${crit.length > 1 ? 'têm' : 'tem'} a ficha incompleta (${[...new Set(crit.flatMap(f => f.issues.filter(i => i.severity === 'critical').map(i => i.label)))].join('; ')}). Usei a mediana de criaturas completas do mesmo ND. O resultado é só uma ideia.`);
  if (excluded.length) lines.push(`Fora da conta: ${excluded.map(f => f.name).join(', ')}. A ficha está incompleta e não há criaturas completas do mesmo ND para comparar. A luta real é mais difícil do que o mostrado.`);
  if (minor.length) lines.push(`Dados menores faltando em ${minor.map(f => f.name).join(', ')} (${[...new Set(minor.flatMap(f => f.issues.map(i => i.label)))].join('; ')}).`);
  if (partyIssues.length) lines.push(`Personagens com ficha incompleta: ${partyIssues.map(p => `${p.name} (${p.issues.map(i => i.label).join('; ')})`).join(', ')}. O grupo parece mais fraco do que é.`);
  const level = excluded.length || crit.length || partyIssues.some(p => p.issues.some(i => i.severity === 'critical')) ? 'low' : minor.length ? 'medium' : 'high';
  return { lines, level, label: { high: 'Confiança alta', medium: 'Confiança média', low: 'Confiança baixa' }[level] };
}
