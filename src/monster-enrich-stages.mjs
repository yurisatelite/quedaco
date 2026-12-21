// Monstros completos — motor das etapas por campo (docs/plano-monstros.md, etapas 3 em diante).
// Cada etapa declara os campos que quer preencher; o motor cuida do resto, igual à etapa 1:
// ensaio sem gravar, piloto em 3, só preenche vazio/padrão, guarda o antes, desfaz, marca a ficha.
import {shortSentences} from './short-sentences.mjs';
import {textUnit,encKey,decKey,ENRICH_FLAG,PILOT_SIZE,canWriteField,hashValue,isMonsterActor,tagData,tagOf,indexSources,findSource} from './monster-enrich.mjs';
import {resolveSources} from './monster-sources.mjs';
import {artFor,isDefaultImage} from './monster-images.mjs';
import {adaptToSkyfall} from './skyfall-text.mjs';
import {runLoot} from './monster-loot.mjs';
import {suggestRegions} from './monster-regions.mjs';
import {REGIONS} from './book-world.mjs';
const REGION_IDS=REGIONS.map(r=>r.id);
import {assessAll,assessCsv} from './monster-completeness.mjs';
import {MONSTER_NAMES,ABILITY_NAMES} from './glossario-monstros.mjs';
import {alignmentPhrase,tacticsFromItems,buildFieldSheet,normalizeOpen5e,parseMonsterSkills,parseMonsterLanguages,parseConditionList,parseDamageTypeList} from './monster-convert.mjs';

const getPath=(object,path)=>path.split('.').reduce((value,key)=>value?.[key],object);
const same=(a,b)=>b&&typeof b==='object'&&b.__hash?hashValue(a)===b.__hash:hashValue(a)===hashValue(b);
const compact=to=>({__hash:hashValue(to)});
/** Campo do Ator (path) ou de um Item embutido (itemId + path). */
const keyOf=c=>c.itemId?`${c.itemId}::${c.path}`:c.path;
/** No Foundry vivo, campos de lista (idiomas, imunidades) são Set: viram lista ordenada para comparar, guardar na marca e restaurar. */
const plain=v=>v instanceof Set?[...v].sort():v;
const readField=(actor,c)=>plain(c.itemId?getPath(Array.from(actor.items).find(i=>(i.id??i._id)===c.itemId),c.path):getPath(actor,c.path));
/** Como apagar uma chave. No Foundry 14 o Skyfall ignora `-=` dentro de `system` (MappingField refaz o valor ao limpar): ali troca-se o objeto pai inteiro, sem a chave. */
function removal(actor,{itemId,path}){
  const cut=path.lastIndexOf('.'),parent=path.slice(0,cut),key=path.slice(cut+1),Replace=globalThis.foundry?.data?.operators?.ForcedReplacement;
  if(!Replace||!path.startsWith('system.'))return [`${parent}.-=${key}`,null];
  const item=Array.from(actor.items).find(i=>(i.id??i._id)===itemId),rest={...JSON.parse(JSON.stringify(getPath(item,parent)??{}))};
  delete rest[key];return [parent,new Replace(rest)];
}
/** Grava uma lista de {itemId?,path,value}: campos do Ator num update; campos de Item em updateEmbeddedDocuments. */
async function writeFields(actor,entries){
  const own=entries.filter(e=>!e.itemId),byItem=new Map();
  for(const e of entries.filter(e=>e.itemId)){
    // valor antigo "não existia" (null) → apaga a chave em vez de gravar null
    const [key,value]=e.value===null?removal(actor,e):[e.path,structuredClone(e.value)];
    byItem.set(e.itemId,{...(byItem.get(e.itemId)??{_id:e.itemId}),[key]:value});
  }
  if(own.length)await actor.update(Object.fromEntries(own.map(e=>[e.path,structuredClone(e.value)])));
  if(byItem.size)await actor.updateEmbeddedDocuments('Item',[...byItem.values()]);
}
const emptyList=v=>!Array.isArray(v)&&!(v&&typeof v==='object'&&'size' in v)||!(v.length??v.size);
const normalDamage=v=>!v||v==='normal'||v==='nor';

/** "cold; bludgeoning, piercing, and slashing from nonmagical attacks" → tipos do Skyfall + o que ficou de fora. */
export function parseDamageModifiers(text){
  const types=[],notes=[];
  for(const segment of String(text??'').split(';').map(s=>s.trim()).filter(Boolean)){
    if(/non-?\s?magical/i.test(segment)){types.push('mundane');if(/silvered|adamantine/i.test(segment))notes.push(`aproximado: ${segment}`);continue;}
    if(/magic weapons|damage from spells/i.test(segment)){notes.push(`não coberto: ${segment}`);continue;}
    types.push(...parseDamageTypeList(segment));
  }
  return {types:[...new Set(types)],notes};
}

/** Perícias do SRD vêm como objeto {nome:bônus} (Open5e) ou texto; só viram "treinado" (value 1). */
export const skillKeysOf=skills=>parseMonsterSkills(skills);

/**
 * Cada etapa devolve `desired`: lista de campos {path,to,label,isDefault?,additive?}.
 * `isDefault(valorAtual)` diz se o valor atual é vazio/padrão (pode ser preenchido).
 */
const SIZE_PT={tiny:'miúdo',sm:'pequeno',med:'médio',lg:'grande',huge:'enorme',grg:'colossal'};
const TYPE_PT={beast:'fera',construct:'constructo',celestial:'celestial',dragon:'dragão',elemental:'elemental',fey:'feérico',fiend:'ínfero',giant:'gigante',humanoid:'humanoide',monstrosity:'monstro',ooze:'gosma',plant:'planta',undead:'morto-vivo'};
const ENV_PT={forest:'florestas',hills:'colinas',hill:'colinas',mountains:'montanhas',mountain:'montanhas',desert:'desertos',swamp:'pântanos',coastal:'litoral',grassland:'campos abertos',jungle:'selvas',tundra:'tundra',arctic:'regiões geladas',ice:'gelo',underdark:'subterrâneo profundo',caverns:'cavernas',caves:'cavernas',urban:'cidades',settlement:'assentamentos',sewer:'esgotos',ruin:'ruínas',ruins:'ruínas',temple:'templos',tomb:'tumbas',water:'águas',underwater:'águas profundas',ocean:'oceano',lake:'lagos',volcano:'vulcões'};
/** Ambientes do SRD em português; planos de D&D não existem em Opath e ficam de fora. */
export function environmentsPt(list){
  const out=[...new Set((Array.isArray(list)?list:String(list??'').split(',')).map(x=>ENV_PT[String(x).trim().toLowerCase()]).filter(Boolean))];
  return out.join(', ');
}
/** Cura escrita no texto original ("regains 40 (8d8 + 4) hit points") → fórmula. */
export function healFormula(text){
  const m=String(text??'').replace(/<[^>]*>/g,' ').match(/regains?\s+\d+\s*\(\s*(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*\)\s*hit points/i);
  return m?m[1].replace(/\s/g,''):null;
}
export const hasRolls=item=>Object.keys(item.system?.rolls??{}).length>0;

/** Dados que a habilidade JÁ tem (alcance, proteção, rolagens de dano): o texto adaptado precisa bater com eles. */
export function itemContext(item){
  const rolls=Object.values(item.system?.rolls??{}),damageRolls=rolls.filter(r=>r.type==='damage').flatMap(r=>{
    const terms=(r.terms??[]).filter(t=>t.expression),flavor=terms.find(t=>t.flavor)?.flavor;
    return flavor&&flavor!=='heal'&&flavor!=='temp-hp'?[{type:flavor,expression:terms.map(t=>t.expression).join('+')}]:[];
  });
  const range=Number(item.system?.range?.value);
  return {rangeMeters:Number.isFinite(range)&&range>0&&item.system?.range?.units==='m'?range:null,protection:item.system?.attack?.protection||null,damageRolls:damageRolls.length?damageRolls:null};
}

/** Nome de habilidade: tradução direta; se não houver, traduz o nome-base e mantém o sufixo "(Ataque ...)" (ex.: "Greatsword (Ataque Corpo a Corpo)"). */
export function translateAbility(glossary,name){
  if(glossary[name])return glossary[name];
  const m=String(name).match(/^(.*?)\s*(\(Ataque[^)]*\))$/);
  return m&&glossary[m[1]]?`${glossary[m[1]]} ${m[2]}`:null;
}

/** "1d8 de dano acid." → "1d8 pontos de dano &Reference[acid]." (o Foundry mostra o nome em português). */
const ENGLISH_DAMAGE=/ de dano (acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)(?![\w\]])/g;
export const damageWords=text=>String(text).replace(ENGLISH_DAMAGE,(_all,word)=>` pontos de dano &Reference[${word==='force'?'energy':word}]`);

export const STAGES={
  /** Imagens: dá foto às fichas que estão no ícone padrão, só com arte que já está no servidor (monster-images.mjs). */
  art:{
    id:'art',step:'art',label:'Imagens (fichas sem foto)',needsSource:false,
    desired(actor){
      const out=[],art=artFor(actor.name,globalThis.game);
      if(!isDefaultImage(actor.img))return {desired:out,notes:[]};
      if(!art)return {desired:out,notes:['sem arte no servidor para este monstro: precisa de imagem nova']};
      out.push({path:'img',to:art.path,label:`retrato${art.aprox?' (criatura parecida)':''}`,isDefault:isDefaultImage});
      if(isDefaultImage(actor.prototypeToken?.texture?.src))out.push({path:'prototypeToken.texture.src',to:art.path,label:'token',isDefault:isDefaultImage});
      return {desired:out,notes:[]};
    }
  },
  /** Etapa 4 — nomes em português (monstro e habilidades). O nome original fica em flags (item) e em sourceName (ficha). */
  names:{
    id:'names',step:'names',label:'Nomes em português',needsSource:false,onlyConverted:true,glossary:{monsters:MONSTER_NAMES,abilities:ABILITY_NAMES},
    desired(actor){
      const out=[],gl=STAGES.names.glossary,original=actor.flags?.quedaco?.sourceName||actor.name;
      const pt=gl.monsters[original];
      if(pt&&pt!==actor.name)out.push({path:'name',to:pt,label:`${actor.name} → ${pt}`,isDefault:v=>v===original});
      for(const item of Array.from(actor.items??[])){
        if(item.type!=='ability')continue;
        const en=item.flags?.quedaco?.originalName||item.name,ptName=translateAbility(gl.abilities,en);
        if(!ptName||ptName===item.name)continue;
        out.push({itemId:item.id??item._id,path:'name',to:ptName,label:`${item.name} → ${ptName}`,isDefault:v=>v===en});
        if(!item.flags?.quedaco?.originalName)out.push({itemId:item.id??item._id,path:'flags.quedaco.originalName',to:en,label:`guarda nome original (${en})`,isDefault:v=>v==null||v===''});
      }
      return {desired:out,notes:[]};
    }
  },
  /** Etapa 7 — ficha de campo na biografia (Aparência, Temperamento, Táticas, Ambientes) com texto próprio, derivado da ficha e da tendência do SRD. */
  field:{
    id:'field',step:'field',label:'Ficha de campo (biografia)',needsSource:true,
    desired(actor,mob){
      const bio=String(actor.system?.biography??'');
      if(/quedaco-ficha-campo/.test(bio))return {desired:[],notes:[]};
      const items=Array.from(actor.items??[]).map(i=>({name:i.name})),size=SIZE_PT[actor.system?.size]??'',type=TYPE_PT[actor.system?.creatureType]??'';
      const appearance=[size&&`Porte ${size}`,type&&`tipo ${type}`].filter(Boolean).join(', ')+'.';
      let html=buildFieldSheet(mob,{items,habitat:'',sheet:{appearance}});
      const env=environmentsPt(mob.environments);
      if(env)html=html.replace('</section>',`<p><strong>Ambientes de origem:</strong> ${env}</p></section>`);
      let next=bio;
      const tactics=tacticsFromItems(items),temper=alignmentPhrase(mob.alignment);
      const fill=(label,value)=>{if(!value)return;const from=`<li><strong>${label}:</strong> Não informado — preencher durante a preparação.</li>`;if(next.includes(from))next=next.replace(from,()=>`<li><strong>${label}:</strong> ${value.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</li>`);};
      fill('Aparência',appearance);fill('Temperamento',temper);fill('Táticas',tactics);
      return {desired:[{path:'system.biography',to:html+next,label:'ficha de campo no início da biografia',compact:true,isDefault:v=>!/quedaco-ficha-campo/.test(String(v??''))}],notes:[]};
    }
  },
  /** Etapa 1 (lote de textos) — textos das habilidades em português (SRD 5.1, ver NOTICE-SRD.md). Dado grande, carregado só aqui. */
  texts:{
    id:'texts',step:'texts',label:'Textos das habilidades em português',needsSource:false,onlyConverted:true,data:null,
    async load(){if(!STAGES.texts.data)STAGES.texts.data=(await import('./dados/textos-habilidades.mjs')).default;},
    desired(actor){
      const out=[],data=STAGES.texts.data??{},review=[];
      for(const item of Array.from(actor.items??[])){
        if(item.type!=='ability')continue;
        for(const path of ['system.description.value','system.effect.descriptive']){
          const current=getPath(item,path);
          if(typeof current!=='string'||!current)continue;
          let changed=false;
          const ctx=itemContext(item);
          const next=current.replace(/<p>([\s\S]*?)<\/p>/g,(whole,inner)=>{const {prefix,key}=textUnit(inner);const pt=data[key];if(!pt)return whole;changed=true;const r=adaptToSkyfall(pt,ctx);if(r.review.length&&path==='system.description.value')review.push({item:item.name,reasons:r.review});return `<p>${prefix}${r.text}</p>`;});
          if(changed)out.push({itemId:item.id??item._id,path,to:next,label:`${item.name}: texto em português (${path.endsWith('value')?'descrição':'efeito'})`,additive:true,compact:true});
        }
      }
      return {desired:out,notes:review.length?[`${review.length} texto(s) para revisar`]:[],meta:{review}};
    }
  },
  /** Acabamento — sobras do GERADOR: "2d6 de dano piercing" e nome do token em inglês. Roda depois dos nomes e dos textos. */
  finish:{
    id:'finish',step:'finish',label:'Acabamento (dano, frases curtas e nome do token)',needsSource:false,onlyConverted:true,
    desired(actor){
      const out=[],original=actor.flags?.quedaco?.sourceName||actor.name;
      if(actor.name!==original)out.push({path:'prototypeToken.name',to:actor.name,label:`token: ${original} → ${actor.name}`,isDefault:v=>v===original});
      for(const item of Array.from(actor.items??[])){
        if(item.type!=='ability')continue;
        for(const path of ['system.description.value','system.effect.descriptive','system.attack.hit']){
          const current=getPath(item,path);if(typeof current!=='string')continue;
          const next=shortSentences(damageWords(current));
          if(next!==current)out.push({itemId:item.id??item._id,path,to:next,label:`${item.name}: tipo de dano em português`,additive:true,compact:true});
        }
      }
      return {desired:out,notes:[]};
    }
  },
  /** Etapa 7 (região) — SÓ SUGERE. Nunca em lote: cada ficha só é gravada quando a Mestra aceita (ou troca) a região. */
  region:{
    id:'region',step:'region',label:'Região (sugestão por ambiente)',needsSource:true,noBatch:true,
    desired(actor,mob){
      if(actor.flags?.quedaco?.monster?.regionId)return {desired:[],notes:[],meta:{choices:[]}};
      const choices=suggestRegions(mob.environments);
      return {desired:choices.length?[{path:'flags.quedaco.monster.regionId',to:choices[0].regionId,label:`região sugerida: ${choices[0].regionName} (${choices[0].reason})`,isDefault:v=>!v}]:[],notes:choices.length?[]:['sem ambiente que dê para ligar a uma região'],meta:{choices}};
    }
  },
  /** Etapa 7 (história) — Comportamento, O que quer, Ganchos e Origem da ficha de campo, com texto próprio por monstro (dado grande, carregado só aqui). */
  story:{
    id:'story',step:'story',label:'História, comportamento e ganchos',needsSource:false,onlyConverted:true,data:null,
    async load(){if(!STAGES.story.data)STAGES.story.data=(await import('./dados/campo-monstros.mjs')).default;},
    desired(actor){
      const bio=String(actor.system?.biography??''),entry=STAGES.story.data?.[actor.flags?.quedaco?.sourceName||actor.name];
      if(!entry)return {desired:[],notes:['sem texto para este monstro']};
      if(!/quedaco-ficha-campo/.test(bio))return {desired:[],notes:['rode antes a etapa "Ficha de campo"']};
      if(/<strong>Origem:<\/strong>/.test(bio))return {desired:[],notes:[]};
      const esc=v=>String(v).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
      let next=bio;
      const fillP=(label,value)=>{const from=`<p><strong>${label}:</strong> —</p>`;if(next.includes(from))next=next.replace(from,()=>`<p><strong>${label}:</strong> ${esc(value)}</p>`);};
      fillP('Comportamento',entry.comportamento);fillP('O que quer',entry.quer);fillP('Ganchos',entry.ganchos.join(' · '));
      next=next.replace('</section>',()=>`<p><strong>Origem:</strong> ${esc(entry.origem)}</p></section>`);
      const fillLi=(label,value)=>{const from=`<li><strong>${label}:</strong> Não informado — preencher durante a preparação.</li>`;if(next.includes(from))next=next.replace(from,()=>`<li><strong>${label}:</strong> ${esc(value)}</li>`);};
      fillLi('Comportamento',entry.comportamento);fillLi('Motivação',entry.quer);
      return {desired:next===bio?[]:[{path:'system.biography',to:next,label:'história, comportamento e ganchos na ficha de campo',compact:true,additive:true}],notes:[]};
    }
  },
  heal:{
    id:'heal',step:'heal',label:'Curas com rolagem',needsSource:false,onlyConverted:true,
    desired(actor){
      const out=[];
      for(const item of Array.from(actor.items??[])){
        if(item.type!=='ability'||item.system?.activation?.type==='passive'||hasRolls(item))continue;
        const formula=healFormula(item.system?.description?.value);
        if(!formula)continue;
        out.push({itemId:item.id??item._id,path:'system.rolls.healRoll000001',to:{label:'Cura',type:'damage',terms:[{expression:formula,flavor:'heal',data:'',source:''}]},label:`${item.name}: cura ${formula}`,requireEmpty:'system.rolls',isDefault:v=>v==null});
      }
      return {desired:out,notes:[]};
    }
  },
  resist:{
    id:'resist',step:'resist',label:'Resistências, imunidades, perícias e idiomas',needsSource:true,
    desired(actor,mob){
      const out=[],notes=[];
      for(const [text,value] of [[mob.dmgResistances,'resistance'],[mob.dmgImmunities,'imunity'],[mob.dmgVulnerabilities,'vulnerability']]){
        const {types,notes:extra}=parseDamageModifiers(text);notes.push(...extra);
        for(const type of types)out.push({path:`system.modifiers.damage.taken.${type}`,to:value,label:`${type}: ${value}`,isDefault:normalDamage});
      }
      const conditions=parseConditionList(mob.conditionImmunities);
      if(conditions.length){
        const current=[...(actor.system?.modifiers?.condition?.imune??[])].sort();
        const missing=conditions.filter(c=>!current.includes(c));
        if(missing.length)out.push({path:'system.modifiers.condition.imune',to:[...current,...missing].sort(),label:`imune a ${missing.join(', ')}`,additive:true});
      }
      for(const key of skillKeysOf(mob.skills))out.push({path:`system.skills.${key}.value`,to:1,label:`perícia ${key}`,isDefault:v=>!v});
      const languages=parseMonsterLanguages(mob.languages);
      if(languages.length)out.push({path:'system.languages',to:languages,label:`idiomas ${languages.join(', ')}`,isDefault:v=>!(v?.length??v?.size)});
      return {desired:out,notes};
    }
  }
};

/** Linha de ensaio de UMA ficha para uma etapa. */
export function buildRow(actor,stage,mob){
  const {desired,notes,meta}=stage.desired(actor,mob);
  const changes=[],skipped=[];
  for(const field of desired){
    const current=readField(actor,field);
    if(same(current,field.to))continue;
    const gate=field.additive?{ok:true}:canWriteField(actor,keyOf(field),current,field.isDefault??(v=>v==null||v===''));
    if(gate.ok)changes.push({itemId:field.itemId,path:field.path,from:current??null,to:field.to,label:field.label,requireEmpty:field.requireEmpty,compact:field.compact});
    else skipped.push({path:keyOf(field),label:field.label,reason:gate.reason});
  }
  const status=changes.length?'ajustar':skipped.length?'editado':'ok';
  const note=changes.length?changes.map(c=>c.label).join('; '):skipped.length?`${skipped.length} campo(s) editado(s) por você: ${skipped.map(s=>s.label).join('; ')}`:'nada a preencher';
  return {actorId:actor.id,name:actor.name,tier:actor.system.hierarchy,tagged:Boolean(tagOf(actor)?.tagged),meta,status,changes,skipped,note:notes.length?`${note} (${notes.join(' | ')})`:note};
}

export function planStage(game,stageId,sources){
  const stage=STAGES[stageId];
  if(!stage)throw Error('Etapa desconhecida.');
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode auditar monstros.');
  if(stage.needsSource&&!sources?.length)throw Error('Falta a fonte do SRD. Escolha o JSON (tools/buscar-srd.mjs) ou use o cache do QUEDAÇO - GERADOR.');
  const index=sources?indexSources(sources):null,rows=[];
  for(const actor of Array.from(game.actors??[]).filter(isMonsterActor)){
    if(stage.needsSource){
      if(actor.flags?.quedaco?.convertedFrom!=='dnd5e')continue;
      const found=findSource(index,actor);
      if(found.length!==1){rows.push({actorId:actor.id,name:actor.name,tier:actor.system.hierarchy,status:found.length?'ambigua':'sem-fonte',changes:[],skipped:[],note:found.length?'mais de uma fonte com esse nome':'não achei na fonte do SRD'});continue;}
      rows.push(buildRow(actor,stage,{...normalizeOpen5e(found[0]),environments:found[0].environments}));
    }else{if(stage.onlyConverted&&actor.flags?.quedaco?.convertedFrom!=='dnd5e')continue;rows.push(buildRow(actor,stage,null));}
  }
  return rows;
}
export function summarizeStage(rows){
  const c=s=>rows.filter(r=>r.status===s).length;
  return {total:rows.length,ajustar:c('ajustar'),ok:c('ok'),editado:c('editado'),semFonte:c('sem-fonte')+c('ambigua'),faltando:c('ajustar'),campos:rows.reduce((n,r)=>n+(r.changes?.length??0),0),revisao:rows.reduce((n,r)=>n+(r.meta?.review?.length??0),0)};
}

const busy=new Set();
export async function applyRow(game,stageId,row,{now=()=>new Date().toISOString()}={}){
  const stage=STAGES[stageId];
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode corrigir monstros.');
  const actor=game.actors.get(row.actorId);
  if(!actor||!isMonsterActor(actor))throw Error('Ficha ausente ou fora do escopo de monstros.');
  if(row.status!=='ajustar')throw Error('Nada a preencher nesta ficha.');
  for(const change of row.changes)if(change.requireEmpty&&Object.keys(readField(actor,{itemId:change.itemId,path:change.requireEmpty})??{}).length)throw Error('A ficha mudou depois do ensaio; gere o ensaio de novo.');
  for(const change of row.changes)if(!same(readField(actor,change),change.from))throw Error('A ficha mudou depois do ensaio; gere o ensaio de novo.');
  if(busy.has(actor.id))throw Error('Já existe uma correção em andamento nesta ficha.');
  busy.add(actor.id);
  const before=Object.fromEntries(row.changes.map(c=>[encKey(keyOf(c)),c.from])),items=Object.fromEntries(row.changes.filter(c=>c.itemId).map(c=>[encKey(keyOf(c)),{itemId:c.itemId,path:c.path}]));
  const flag=`flags.quedaco.${ENRICH_FLAG}`;
  try{
    await actor.update({[flag]:tagData(actor,{steps:{[stage.step]:{date:now(),status:'em andamento',before}}})});
    await writeFields(actor,row.changes.map(c=>({...c,value:c.to})));
    // O Foundry normaliza ao gravar (& → &amp;, campos padrão): o desfazer compara com o que ficou gravado, não com o que enviamos.
    const saved=row.changes.map(c=>({c,value:JSON.parse(JSON.stringify(readField(actor,c)??null))}));
    const after=Object.fromEntries(saved.map(({c,value})=>[encKey(keyOf(c)),c.compact?compact(value):value]));
    await actor.update({[flag]:tagData(actor,{steps:{[stage.step]:{date:now(),status:'feito',before,after,items}},written:Object.fromEntries(saved.map(({c,value})=>[encKey(keyOf(c)),hashValue(value)]))})});
    return row.changes.length;
  }catch(error){
    try{
      await writeFields(actor,row.changes.map(c=>({...c,value:c.from})));
      await actor.update({[flag]:tagData(actor,{steps:{[stage.step]:{date:now(),status:'falhou',error:error.message,before}}})});
    }catch(recovery){throw Error(`Correção falhou: ${error.message}. Recuperação incompleta: ${recovery.message}.`);}
    throw error;
  }finally{busy.delete(actor.id);}
}

export const stagePilotDone=(game,stageId)=>Array.from(game.actors??[]).some(a=>isMonsterActor(a)&&tagOf(a)?.steps?.[STAGES[stageId].step]?.status==='feito');

export async function applyStageBatch(game,stageId,rows,{size=25,onProgress=()=>{},only=null,limit=null}={}){
  let todo=rows.filter(r=>r.status==='ajustar'),result=[];
  if(only)todo=todo.filter(r=>only.includes(r.actorId));
  if(limit)todo=todo.slice(0,limit);
  if(!only&&!limit&&!stagePilotDone(game,stageId))throw Error(`Faça primeiro o piloto (${PILOT_SIZE} fichas), confira nas fichas e só depois aplique nas restantes.`);
  for(let i=0;i<todo.length;i+=size){
    for(const row of todo.slice(i,i+size)){
      try{result.push({actorId:row.actorId,name:row.name,status:'aplicado',count:await applyRow(game,stageId,row)});}
      catch(error){result.push({actorId:row.actorId,name:row.name,status:'falhou',error:error.message});}
    }
    onProgress(Math.min(i+size,todo.length),todo.length);
  }
  return result;
}

/** Desfaz por campo: só devolve o que ainda está como o módulo deixou; o que você mexeu depois fica como está. */
export async function undoRow(game,stageId,actor){
  const stage=STAGES[stageId];
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode desfazer.');
  const step=tagOf(actor)?.steps?.[stage.step];
  if(!step||step.status!=='feito')throw Error('Nada para desfazer nesta ficha.');
  const restore=[],kept=[];
  for(const [key,to] of Object.entries(step.after)){
    const ref=step.items?.[key]??{path:decKey(key)};
    if(same(readField(actor,ref),to))restore.push({...ref,key,value:structuredClone(step.before[key])});else kept.push(key);
  }
  if(!restore.length)throw Error('A ficha mudou depois da correção; revise o backup antes de restaurar.');
  await writeFields(actor,restore);
  await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{[stage.step]:{...step,status:kept.length?'parcial':'desfeito',undoneAt:new Date().toISOString(),kept}},written:Object.fromEntries(restore.map(r=>[r.key,null]))})});
  return {restored:restore.length,kept:kept.length};
}

export function stageRowsToCsv(rows){
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  return '\ufeff'+[['ficha','hierarquia','situacao','o_que_fazer','revisar'].map(q).join(';'),...rows.map(r=>[r.name,r.tier,r.status,r.note,(r.meta?.review??[]).map(x=>`${x.item}: ${x.reasons.join(' / ')}`).join(' | ')].map(q).join(';'))].join('\n');
}

/** Ponto de entrada do painel: id = "etapa:passo" (plan, list, pilot, apply, undo, one:<id>). */
export async function runStage(state,game,id,data={},{baixar=()=>{},notify=()=>{}}={}){
  const [stageId,...rest]=String(id).split(':'),step=rest.join(':'),stage=STAGES[stageId];
  if(stageId==='loot'){if(!game.user?.isGM)throw Error('Apenas a Mestra pode conferir monstros.');return runLoot(state,game,step,{baixar,notify});}
  if(stageId==='completeness'){
    if(!game.user?.isGM)throw Error('Apenas a Mestra pode conferir monstros.');
    if(step==='plan'){state.completeness=assessAll(game);notify(`Conferência: ${state.completeness.counts.completo+state.completeness.counts.extra} de ${state.completeness.total} fichas no nível Completo ou acima.`);return;}
    if(step==='list'){if(!state.completeness)throw Error('Faça a conferência antes.');baixar(assessCsv(state.completeness.rows),'text/csv','quedaco-completude-monstros.csv');return;}
    throw Error('Passo desconhecido.');
  }
  if(!stage)throw Error('Etapa desconhecida.');
  const st=(state.stages??={})[stageId]??={};
  if(step==='plan'){
    let sources=null;
    if(stage.needsSource){
      sources=data.text?.trim()?await resolveSources(game,data):state.enrichSize?.sources??st.sources??await resolveSources(game);
      st.sources=sources;
    }
    await stage.load?.();
    st.rows=planStage(game,stageId,sources);st.summary=summarizeStage(st.rows);st.message='';
    notify(`Ensaio: ${st.summary.faltando} ficha(s) com campos a preencher. Nada foi alterado.`);return;
  }
  if(step==='list'){if(!st.rows?.length)throw Error('Faça o ensaio antes.');baixar(stageRowsToCsv(st.rows),'text/csv',`quedaco-ensaio-${stageId}.csv`);return;}
  if(stage.noBatch&&(step==='pilot'||step==='apply'))throw Error('Esta etapa só sugere: aceite ou troque a região ficha por ficha.');
  if(step==='pilot'||step==='apply'||step.startsWith('one:')){
    if(!st.rows?.length)throw Error('Faça o ensaio antes de aplicar.');
    if(stage.noBatch&&step.startsWith('one:')&&data.value){const row=st.rows.find(r=>r.actorId===step.slice(4));if(row?.changes?.[0]){const known=new Set(REGION_IDS);if(!known.has(data.value))throw Error('Região desconhecida.');row.changes[0]={...row.changes[0],to:data.value};}}
    const opts=step==='pilot'?{limit:PILOT_SIZE}:step==='apply'?{}:{only:[step.slice(4)]};
    await stage.load?.();
    const result=await applyStageBatch(game,stageId,st.rows,opts),ok=result.filter(r=>r.status==='aplicado').length,bad=result.filter(r=>r.status==='falhou');
    st.rows=planStage(game,stageId,st.sources);st.summary=summarizeStage(st.rows);
    st.message=`${ok} ficha(s) preenchidas, ${bad.length} com erro${bad.length?`: ${bad.slice(0,5).map(r=>`${r.name} (${r.error})`).join('; ')}`:''}. Abra as fichas e confira antes de seguir.`;notify(st.message);return;
  }
  if(step==='undo'){
    let n=0;
    for(const actor of Array.from(game.actors).filter(isMonsterActor))if(tagOf(actor)?.steps?.[stage.step]?.status==='feito'){try{await undoRow(game,stageId,actor);n++;}catch(error){console.warn('QUEDAÇO · desfazer',stageId,actor.name,error);}}
    st.rows=[];st.summary=null;st.message=`${n} ficha(s) restauradas.`;notify(st.message);return;
  }
  throw Error('Passo desconhecido.');
}
