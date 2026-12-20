// Monstros completos — espólio sugerido por monstro, em TABELA (D6): nada pesa na ficha; a ficha só guarda o vínculo.
// Cria RollTables numa pasta própria, só com ensaio, piloto de 3 e desfazer (apaga apenas tabelas que o módulo criou e que ninguém editou).
import {ENRICH_FLAG,PILOT_SIZE,hashValue,isMonsterActor,tagData,tagOf} from './monster-enrich.mjs';
import {MONSTER_NAMES} from './glossario-monstros.mjs';

export const LOOT_FOLDER='QUEDAÇO — Espólio de monstros';
const STEP='loot';
let DATA=null;
export const lootData={get:()=>DATA,set:value=>{DATA=value;},async load(){if(!DATA)DATA=(await import('./dados/campo-monstros.mjs')).default;return DATA;}};
const keyOf=actor=>actor.flags?.quedaco?.sourceName||actor.name;
const tableHash=entries=>hashValue(entries);
const flagOf=table=>table?.flags?.quedaco?.monsterLoot;

/** Ensaio: sem gravar nada. */
export function planLoot(game){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode auditar monstros.');
  const data=DATA??{},tables=Array.from(game.tables??[]),rows=[];
  for(const actor of Array.from(game.actors??[]).filter(isMonsterActor)){
    if(actor.flags?.quedaco?.convertedFrom!=='dnd5e')continue;
    const key=keyOf(actor),entries=data[key]?.espolio;
    const base={actorId:actor.id,name:actor.name,tier:actor.system.hierarchy,key};
    if(!entries?.length){rows.push({...base,status:'sem-dado',note:'sem sugestão de espólio para este monstro'});continue;}
    const existing=tables.find(t=>flagOf(t)?.key===key);
    if(existing){rows.push({...base,status:'ok',note:'tabela já existe',tableId:existing.id});continue;}
    rows.push({...base,status:'criar',entries,note:`criar tabela "Espólio — ${MONSTER_NAMES[key]??key}" com ${entries.length} resultados`});
  }
  return rows;
}
export function summarizeLoot(rows){const c=s=>rows.filter(r=>r.status===s).length;return {total:rows.length,criar:c('criar'),ok:c('ok'),semDado:c('sem-dado'),faltando:c('criar')};}

const busy=new Set();
async function ensureFolder(game){
  const found=Array.from(game.folders??[]).find(f=>f.type==='RollTable'&&f.name===LOOT_FOLDER);
  return found??await globalThis.Folder.create({name:LOOT_FOLDER,type:'RollTable',flags:{quedaco:{[ENRICH_FLAG]:{tagged:true}}}});
}
export async function applyLoot(game,row,{now=()=>new Date().toISOString()}={}){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode criar tabelas.');
  const actor=game.actors.get(row.actorId);
  if(!actor||!isMonsterActor(actor))throw Error('Ficha ausente ou fora do escopo de monstros.');
  if(row.status!=='criar')throw Error('Nada a criar para esta ficha.');
  if(Array.from(game.tables??[]).some(t=>flagOf(t)?.key===row.key))throw Error('A tabela deste monstro já existe; gere o ensaio de novo.');
  if(busy.has(actor.id))throw Error('Já existe uma criação em andamento nesta ficha.');
  busy.add(actor.id);
  const textType=globalThis.CONST?.TABLE_RESULT_TYPES?.TEXT??'text';
  const hash=tableHash(row.entries);let table=null;
  try{
    const folder=await ensureFolder(game);
    table=await globalThis.RollTable.create({name:`Espólio — ${MONSTER_NAMES[row.key]??row.key}`,formula:`1d${row.entries.length}`,folder:folder.id,description:'Sugestão do QUEDAÇO (texto próprio, sem preços). Altere à vontade.',
      results:row.entries.map((text,i)=>({type:textType,text,weight:1,range:[i+1,i+1],drawn:false})),
      flags:{quedaco:{monsterLoot:{key:row.key,actorId:actor.id,hash},[ENRICH_FLAG]:{tagged:true,step:STEP}}}});
    if(!table?.id)throw Error('O Foundry não criou a tabela.');
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{[STEP]:{date:now(),status:'feito',tableId:table.id,hash}}})});
    return 1;
  }catch(error){
    try{if(table?.id)await table.delete();}catch(recovery){throw Error(`Criação falhou: ${error.message}. Recuperação incompleta: ${recovery.message}.`);}
    throw error;
  }finally{busy.delete(actor.id);}
}
export const lootPilotDone=game=>Array.from(game.actors??[]).some(a=>isMonsterActor(a)&&tagOf(a)?.steps?.[STEP]?.status==='feito');
export async function applyLootBatch(game,rows,{only=null,limit=null,size=25}={}){
  let todo=rows.filter(r=>r.status==='criar'),result=[];
  if(only)todo=todo.filter(r=>only.includes(r.actorId));
  if(limit)todo=todo.slice(0,limit);
  if(!only&&!limit&&!lootPilotDone(game))throw Error(`Faça primeiro o piloto (${PILOT_SIZE} tabelas), confira e só depois crie as restantes.`);
  for(let i=0;i<todo.length;i+=size)for(const row of todo.slice(i,i+size)){
    try{result.push({actorId:row.actorId,name:row.name,status:'aplicado',count:await applyLoot(game,row)});}
    catch(error){result.push({actorId:row.actorId,name:row.name,status:'falhou',error:error.message});}
  }
  return result;
}
/** Desfaz: apaga só tabelas criadas aqui e não editadas (hash dos resultados igual). Editada fica, e é contada. */
export async function undoLoot(game){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode desfazer.');
  let removed=0,kept=0;
  for(const actor of Array.from(game.actors??[]).filter(isMonsterActor)){
    const step=tagOf(actor)?.steps?.[STEP];if(step?.status!=='feito')continue;
    const table=game.tables?.get?.(step.tableId);
    if(!table){await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{[STEP]:{...step,status:'desfeito'}}})});continue;}
    const current=Array.from(table.results??[]).sort((a,b)=>a.range[0]-b.range[0]).map(r=>r.text);
    if(tableHash(current)!==flagOf(table)?.hash){kept++;continue;}
    await table.delete();removed++;
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{[STEP]:{...step,status:'desfeito',undoneAt:new Date().toISOString()}}})});
  }
  return {removed,kept};
}
export function lootCsv(rows){const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;return '\ufeff'+[['ficha','situacao','o_que_fazer'].map(q).join(';'),...rows.map(r=>[r.name,r.status,r.note].map(q).join(';'))].join('\n');}

/** Ponto de entrada do painel (id = "loot:plan|list|pilot|apply|undo|one:<id>"). */
export async function runLoot(state,game,step,{baixar=()=>{},notify=()=>{}}={}){
  const st=(state.stages??={}).loot??={};
  if(step==='plan'){await lootData.load();st.rows=planLoot(game);st.summary=summarizeLoot(st.rows);st.message='';notify(`Ensaio: ${st.summary.criar} tabela(s) a criar. Nada foi criado.`);return;}
  if(step==='list'){if(!st.rows?.length)throw Error('Faça o ensaio antes.');baixar(lootCsv(st.rows),'text/csv','quedaco-ensaio-espolio.csv');return;}
  if(step==='pilot'||step==='apply'||step.startsWith('one:')){
    if(!st.rows?.length)throw Error('Faça o ensaio antes de criar.');
    const opts=step==='pilot'?{limit:PILOT_SIZE}:step==='apply'?{}:{only:[step.slice(4)]};
    const result=await applyLootBatch(game,st.rows,opts),ok=result.filter(r=>r.status==='aplicado').length,bad=result.filter(r=>r.status==='falhou');
    await lootData.load();st.rows=planLoot(game);st.summary=summarizeLoot(st.rows);
    st.message=`${ok} tabela(s) criadas, ${bad.length} com erro${bad.length?`: ${bad.slice(0,5).map(r=>`${r.name} (${r.error})`).join('; ')}`:''}. Abra a pasta "${LOOT_FOLDER}" e confira.`;notify(st.message);return;}
  if(step==='undo'){const r=await undoLoot(game);st.rows=[];st.summary=null;st.message=`${r.removed} tabela(s) apagadas${r.kept?`; ${r.kept} editada(s) por você foram mantidas`:''}.`;notify(st.message);return;}
  throw Error('Passo desconhecido.');
}
