// Monstros completos — selo de completude (docs/plano-monstros.md, régua da seção 2). Só lê; nunca grava.
// Níveis: Básico (como os oficiais do Skyfall) → Completo (+ português e ficha de campo) → Extra (+ espólio).
import {isMonsterActor} from './monster-enrich.mjs';
import {MONSTER_NAMES} from './glossario-monstros.mjs';

const DEFAULT_IMG=/^icons\/svg\/|mystery-man/;
const hasRolls=i=>Object.keys(i.system?.rolls??{}).length>0;
const LOOT=['loot','consumable','weapon','armor','equipment','clothing'];
export const LEVEL_LABEL={incompleto:'Incompleto',basico:'Básico',completo:'Completo',extra:'Extra'};

/** Confere uma ficha contra a régua. `missing` = o que impede o nível; `warnings` = decisões suas ou itens opcionais. */
export function assessMonster(actor){
  const s=actor.system??{},items=Array.from(actor.items??[]),converted=actor.flags?.quedaco?.convertedFrom==='dnd5e';
  const basic=[],complete=[],warnings=[];
  if(!actor.img||DEFAULT_IMG.test(actor.img))basic.push('imagem própria (hoje é o ícone padrão)');
  if(!items.some(i=>i.type==='hierarchy'))basic.push('item de hierarquia');
  if(Array.from(s.archetype??[]).length&&!items.some(i=>i.type==='archetype'))basic.push('item de arquétipo');
  if(converted&&(s.size||'med')==='med'&&actor.flags?.quedaco?.monsterEnrich?.steps?.size?.status!=='feito')warnings.push('tamanho continua "médio" (rode a etapa de tamanho ou confira se é médio mesmo)');
  const active=items.filter(i=>i.type==='ability'&&i.system?.activation?.type&&i.system.activation.type!=='passive');
  if(s.hierarchy!=='simple'&&active.length&&!active.some(hasRolls))basic.push('ataque com rolagem');
  if(s.hierarchy==='simple'&&Number(s.resources?.hp?.max)>1)warnings.push(`PV ${s.resources.hp.max} num Simples (oficial: 1) — decisão sua`);
  if(Number(actor.prototypeToken?.width)>5)basic.push('token de largura absurda');
  if(converted&&MONSTER_NAMES[actor.flags?.quedaco?.sourceName||actor.name]&&actor.name===(actor.flags?.quedaco?.sourceName||actor.name)&&MONSTER_NAMES[actor.name]!==actor.name)complete.push('nome em português');
  if(!/quedaco-ficha-campo/.test(String(s.biography??'')))complete.push('ficha de campo na biografia');
  if(/Não informado — preencher/.test(String(s.biography??'')))warnings.push('perfil de caçada ainda com linhas vazias');
  if(!actor.flags?.quedaco?.monster?.regionId&&!actor.flags?.quedaco?.monster?.region)complete.push('região');
  const loot=items.some(i=>LOOT.includes(i.type))||actor.flags?.quedaco?.monsterEnrich?.steps?.loot?.status==='feito';
  if(!loot)warnings.push('sem espólio (extra opcional: tabela ou itens)');
  const level=basic.length?'incompleto':complete.length?'basico':loot?'extra':'completo';
  return {level,label:LEVEL_LABEL[level],missing:[...basic,...complete],warnings};
}

export function assessAll(game){
  const rows=Array.from(game.actors??[]).filter(isMonsterActor).map(a=>({actorId:a.id,name:a.name,tier:a.system.hierarchy,...assessMonster(a)}));
  const counts={incompleto:0,basico:0,completo:0,extra:0};rows.forEach(r=>counts[r.level]++);
  const missing={};rows.forEach(r=>r.missing.forEach(m=>missing[m]=(missing[m]||0)+1));
  return {rows,counts,missing,total:rows.length};
}
export function assessCsv(rows){
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  return '\ufeff'+[['ficha','hierarquia','nivel','falta','avisos'].map(q).join(';'),...rows.map(r=>[r.name,r.tier,r.label,r.missing.join(' | '),r.warnings.join(' | ')].map(q).join(';'))].join('\n');
}
