// Monstros completos — motor das etapas por campo (docs/plano-monstros.md, etapas 3 em diante).
// Cada etapa declara os campos que quer preencher; o motor cuida do resto, igual à etapa 1:
// ensaio sem gravar, piloto em 3, só preenche vazio/padrão, guarda o antes, desfaz, marca a ficha.
import {ENRICH_FLAG,PILOT_SIZE,canWriteField,hashValue,isMonsterActor,tagData,tagOf,indexSources,findSource,cachedSources,validateSizeSources} from './monster-enrich.mjs';
import {normalizeOpen5e,parseMonsterSkills,parseMonsterLanguages,parseConditionList,parseDamageTypeList} from './monster-convert.mjs';

const getPath=(object,path)=>path.split('.').reduce((value,key)=>value?.[key],object);
const same=(a,b)=>hashValue(a)===hashValue(b);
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
export const STAGES={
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
        const current=[...(actor.system?.modifiers?.condition?.imune??[])];
        const missing=conditions.filter(c=>!current.includes(c));
        if(missing.length)out.push({path:'system.modifiers.condition.imune',to:[...current,...missing],label:`imune a ${missing.join(', ')}`,additive:true});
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
  const {desired,notes}=stage.desired(actor,mob);
  const changes=[],skipped=[];
  for(const field of desired){
    const current=getPath(actor,field.path);
    if(same(current,field.to))continue;
    const gate=field.additive?{ok:true}:canWriteField(actor,field.path,current,field.isDefault??(v=>v==null||v===''));
    if(gate.ok)changes.push({path:field.path,from:current??null,to:field.to,label:field.label});
    else skipped.push({path:field.path,label:field.label,reason:gate.reason});
  }
  const status=changes.length?'ajustar':skipped.length?'editado':'ok';
  const note=changes.length?changes.map(c=>c.label).join('; '):skipped.length?`${skipped.length} campo(s) editado(s) por você: ${skipped.map(s=>s.label).join('; ')}`:'nada a preencher';
  return {actorId:actor.id,name:actor.name,tier:actor.system.hierarchy,tagged:Boolean(tagOf(actor)?.tagged),status,changes,skipped,note:notes.length?`${note} (${notes.join(' | ')})`:note};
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
      rows.push(buildRow(actor,stage,normalizeOpen5e(found[0])));
    }else rows.push(buildRow(actor,stage,null));
  }
  return rows;
}
export function summarizeStage(rows){
  const c=s=>rows.filter(r=>r.status===s).length;
  return {total:rows.length,ajustar:c('ajustar'),ok:c('ok'),editado:c('editado'),semFonte:c('sem-fonte')+c('ambigua'),faltando:c('ajustar'),campos:rows.reduce((n,r)=>n+(r.changes?.length??0),0)};
}

const busy=new Set();
export async function applyRow(game,stageId,row,{now=()=>new Date().toISOString()}={}){
  const stage=STAGES[stageId];
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode corrigir monstros.');
  const actor=game.actors.get(row.actorId);
  if(!actor||!isMonsterActor(actor))throw Error('Ficha ausente ou fora do escopo de monstros.');
  if(row.status!=='ajustar')throw Error('Nada a preencher nesta ficha.');
  for(const change of row.changes)if(!same(getPath(actor,change.path),change.from))throw Error('A ficha mudou depois do ensaio; gere o ensaio de novo.');
  if(busy.has(actor.id))throw Error('Já existe uma correção em andamento nesta ficha.');
  busy.add(actor.id);
  const before=Object.fromEntries(row.changes.map(c=>[c.path,c.from])),after=Object.fromEntries(row.changes.map(c=>[c.path,c.to]));
  const flag=`flags.quedaco.${ENRICH_FLAG}`;
  try{
    await actor.update({[flag]:tagData(actor,{steps:{[stage.step]:{date:now(),status:'em andamento',before}}})});
    await actor.update(Object.fromEntries(row.changes.map(c=>[c.path,structuredClone(c.to)])));
    await actor.update({[flag]:tagData(actor,{steps:{[stage.step]:{date:now(),status:'feito',before,after}},written:Object.fromEntries(row.changes.map(c=>[c.path,hashValue(c.to)]))})});
    return row.changes.length;
  }catch(error){
    try{
      await actor.update(Object.fromEntries(row.changes.map(c=>[c.path,structuredClone(c.from)])));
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
  const restore={},kept=[];
  for(const [path,to] of Object.entries(step.after)){
    if(same(getPath(actor,path),to))restore[path]=structuredClone(step.before[path]);else kept.push(path);
  }
  if(!Object.keys(restore).length)throw Error('A ficha mudou depois da correção; revise o backup antes de restaurar.');
  await actor.update(restore);
  await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{[stage.step]:{...step,status:kept.length?'parcial':'desfeito',undoneAt:new Date().toISOString(),kept}},written:Object.fromEntries(Object.keys(restore).map(p=>[p,null]))})});
  return {restored:Object.keys(restore).length,kept:kept.length};
}

export function stageRowsToCsv(rows){
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  return '\ufeff'+[['ficha','hierarquia','situacao','o_que_fazer'].map(q).join(';'),...rows.map(r=>[r.name,r.tier,r.status,r.note].map(q).join(';'))].join('\n');
}

/** Ponto de entrada do painel: id = "etapa:passo" (plan, list, pilot, apply, undo, one:<id>). */
export async function runStage(state,game,id,data={},{baixar=()=>{},notify=()=>{}}={}){
  const [stageId,...rest]=String(id).split(':'),step=rest.join(':'),stage=STAGES[stageId];
  if(!stage)throw Error('Etapa desconhecida.');
  const st=(state.stages??={})[stageId]??={};
  if(step==='plan'){
    let sources=null;
    if(stage.needsSource){
      if(data.text?.trim())sources=validateSizeSources(JSON.parse(data.text));else sources=state.enrichSize?.sources??st.sources??cachedSources(game);
      if(!sources)throw Error('Escolha o arquivo JSON do SRD (tools/buscar-srd.mjs) ou use o QUEDAÇO - GERADOR, que guarda a fonte no mundo.');
      st.sources=sources;
    }
    st.rows=planStage(game,stageId,sources);st.summary=summarizeStage(st.rows);st.message='';
    notify(`Ensaio: ${st.summary.faltando} ficha(s) com campos a preencher. Nada foi alterado.`);return;
  }
  if(step==='list'){if(!st.rows?.length)throw Error('Faça o ensaio antes.');baixar(stageRowsToCsv(st.rows),'text/csv',`quedaco-ensaio-${stageId}.csv`);return;}
  if(step==='pilot'||step==='apply'||step.startsWith('one:')){
    if(!st.rows?.length)throw Error('Faça o ensaio antes de aplicar.');
    const opts=step==='pilot'?{limit:PILOT_SIZE}:step==='apply'?{}:{only:[step.slice(4)]};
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
