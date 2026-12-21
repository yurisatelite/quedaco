// Monstros completos — Etapas 0 e 1 (docs/plano-monstros.md).
// Etapa 0: rede de segurança do lote (marca em toda ficha, snapshot, ensaio, "só preenche vazio").
// Etapa 1: item de hierarquia (Simples/Complexo/Chefão) nas fichas que não têm.
// Regras: nunca cria nem apaga Atores; só adiciona Itens marcados pelo módulo; desfazer apaga só esses Itens.
// Funções puras + serviço que recebe `game` (testável em Node sem o Foundry).

/** O Foundry expande chaves com ponto dentro de qualquer update (`a.b` vira {a:{b}}); chaves de caminho guardadas nas marcas usam `|`. */
export const encKey=k=>String(k).replace(/\./g,'|');
export const decKey=k=>String(k).replace(/\|/g,'.');
export const ENRICH_FLAG='monsterEnrich';
export const ENRICH_VERSION=1;
export const NPC_CREATION_PACK='skyfall-core.npc-creation';
/** `system.hierarchy` → `system.identifier` do Item no compêndio. O "Simples" do sistema se chama `minion`. */
export const HIERARCHY_IDENTIFIER=Object.freeze({simple:'minion',complex:'complex',boss:'boss'});
export const hierarchyIdentifier=value=>HIERARCHY_IDENTIFIER[value]??value;

const nameKey=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const tagOf=actor=>actor?.flags?.quedaco?.[ENRICH_FLAG]??null;

/** Hash estável (FNV-1a) de qualquer valor JSON: guarda "o que o módulo escreveu" sem guardar o texto. */
export function hashValue(value){
  const text=JSON.stringify(value,(k,v)=>v instanceof Set?[...v].sort():v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v)??'null';
  let h=0x811c9dc5;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h.toString(16).padStart(8,'0');
}

/** Ficha de monstro (não pessoa, não vendedor, não jogador). */
export function isMonsterActor(actor){
  if(!actor||actor.type!=='npc'||actor.hasPlayerOwner)return false;
  if(actor.flags?.['quedaco-npcs-de-venda']||actor.flags?.quedaco?.npc)return false;
  return Boolean(actor.system?.hierarchy);
}

/**
 * Regra "só preenche vazio ou padrão ou o que o próprio módulo escreveu".
 * `current` é o valor atual; `isDefault` diz se é vazio/padrão; `path` chave do campo.
 */
export function canWriteField(actor,path,current,isDefault){
  if(isDefault(current))return {ok:true,reason:'vazio ou padrão'};
  const written=tagOf(actor)?.written?.[encKey(path)];
  if(written&&written===hashValue(current))return {ok:true,reason:'valor do próprio módulo'};
  return {ok:false,reason:'editado por você'};
}

/** Marca TODA ficha de monstro, sempre. A marca diz que o módulo conhece a ficha; não altera mais nada. */
export function tagData(actor,patch={}){
  const old=tagOf(actor)??{};
  return {...old,tagged:true,version:ENRICH_VERSION,steps:{...(old.steps??{}),...(patch.steps??{})},written:{...(old.written??{}),...(patch.written??{})}};
}
export const itemTag=step=>({quedaco:{[ENRICH_FLAG]:{step,version:ENRICH_VERSION,tagged:true}}});
export const isTaggedItem=(item,step)=>{const t=item?.flags?.quedaco?.[ENRICH_FLAG];return Boolean(t?.tagged&&(!step||t.step===step));};

/** Cópia do que importa da ficha, para voltar atrás. Guardada fora do mundo (arquivo) e resumida na ficha. */
export function snapshotActor(actor){
  const source=actor.toObject?.()??actor;
  return {id:actor.id??actor._id,name:actor.name,system:{hierarchy:source.system?.hierarchy,archetype:[...(source.system?.archetype??[])],size:source.system?.size,hp:source.system?.resources?.hp?.max,dr:source.system?.dr,level:source.system?.level?.value},
    items:Array.from(actor.items??source.items??[]).map(i=>({id:i.id??i._id,type:i.type,name:i.name})),flags:source.flags?.quedaco?.[ENRICH_FLAG]??null};
}

async function roleItems(game,identifier,resolve){
  const pack=game.packs?.get?.(NPC_CREATION_PACK);
  if(!pack)return {error:'Compêndio de criação de ameaças (skyfall-core.npc-creation) não está disponível.'};
  const index=await pack.getIndex({fields:['type','system.identifier']});
  const list=Array.isArray(index)?index:index.contents??Array.from(index.values?.()??index);
  const entry=list.find(e=>e.type==='hierarchy'&&e.system?.identifier===identifier);
  if(!entry)return {error:`Item de hierarquia "${identifier}" não existe no compêndio.`};
  const doc=await pack.getDocument(entry._id),role=doc.toObject();delete role._id;
  const items=[role];
  for(const benefit of role.system?.benefits??[]){
    if(benefit?.type!=='ability'||!benefit.uuid)continue;
    let found=null;try{found=await resolve(benefit.uuid);}catch{found=null;}
    if(!found)continue;
    const clone=found.toObject();delete clone._id;items.push(clone);
  }
  return {items};
}

/**
 * Ensaio da Etapa 1: o que seria adicionado em cada ficha. Não escreve nada.
 * status: 'faltando' | 'ok' | 'sem-hierarquia' | 'erro'
 */
export async function planHierarchy(game,{resolve=globalThis.fromUuid}={}){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode auditar monstros.');
  const rows=[],cache=new Map();
  for(const actor of Array.from(game.actors??[]).filter(isMonsterActor)){
    const tier=actor.system.hierarchy,identifier=hierarchyIdentifier(tier);
    const row={actorId:actor.id,name:actor.name,tier,identifier,tagged:Boolean(tagOf(actor)?.tagged)};
    const existing=Array.from(actor.items).filter(i=>i.type==='hierarchy');
    if(existing.length){rows.push({...row,status:'ok',note:`já tem "${existing[0].name}"`});continue;}
    if(!cache.has(identifier))cache.set(identifier,await roleItems(game,identifier,resolve));
    const role=cache.get(identifier);
    if(role.error){rows.push({...row,status:'erro',note:role.error});continue;}
    const have=new Set(Array.from(actor.items).map(i=>`${i.type}:${nameKey(i.name)}`));
    const add=role.items.filter(i=>i.type==='hierarchy'||!have.has(`${i.type}:${nameKey(i.name)}`));
    rows.push({...row,status:'faltando',add:add.map(i=>({type:i.type,name:i.name})),data:add,note:`adicionar ${add.map(i=>i.name).join(', ')}`});
  }
  return rows;
}

/** Ensaio vira texto/CSV curto para a Mestra conferir antes de aplicar. */
export function summarize(rows){
  const count=status=>rows.filter(r=>r.status===status).length;
  return {total:rows.length,faltando:count('faltando'),ok:count('ok'),erro:count('erro'),semMarca:rows.filter(r=>!r.tagged).length};
}

async function createWithoutDialog(actor,data){
  const Dialog=globalThis.skyfall?.applications?.BenefitsDialog,original=Dialog?.prompt;
  try{
    // os benefícios da hierarquia já entram no plano; evita abrir uma janela por ficha
    if(Dialog&&typeof original==='function')Dialog.prompt=function(options,...rest){
      if(options?.item?.actor?.id===actor.id&&options.item.type==='hierarchy')return null;
      return original.call(this,options,...rest);
    };
    return await actor.createEmbeddedDocuments('Item',data);
  }finally{if(Dialog&&typeof original==='function')Dialog.prompt=original;}
}

const busy=new Set();
/** Aplica a Etapa 1 em UMA ficha: só adiciona Itens marcados, guarda backup e marca a ficha. */
export async function applyHierarchy(game,row,{now=()=>new Date().toISOString()}={}){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode corrigir monstros.');
  const actor=game.actors.get(row.actorId);
  if(!actor||!isMonsterActor(actor))throw Error('Ficha ausente ou fora do escopo de monstros.');
  if(row.status!=='faltando')throw Error('Nada a adicionar nesta ficha.');
  if(Array.from(actor.items).some(i=>i.type==='hierarchy'))throw Error('A ficha já tem item de hierarquia; gere o ensaio de novo.');
  if(busy.has(actor.id))throw Error('Já existe uma correção em andamento nesta ficha.');
  busy.add(actor.id);
  const before=snapshotActor(actor);
  try{
    // marca e backup ANTES de mexer (se falhar no meio, a ficha continua rastreável)
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{hierarchy:{date:now(),status:'em andamento',created:[],before}}})});
    const data=row.data.map(item=>{const copy=structuredClone(item);copy.flags={...(copy.flags??{}),quedaco:{...(copy.flags?.quedaco??{}),...itemTag('hierarchy').quedaco}};return copy;});
    const docs=await createWithoutDialog(actor,data);
    if(!docs?.length)throw Error('O sistema não criou os Itens.');
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{hierarchy:{date:now(),status:'feito',created:docs.map(d=>d.id),before}}})});
    return docs.length;
  }catch(error){
    const created=Array.from(actor.items).filter(i=>isTaggedItem(i,'hierarchy')).map(i=>i.id);
    try{
      if(created.length)await actor.deleteEmbeddedDocuments('Item',created);
      await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{hierarchy:{date:now(),status:'falhou',error:error.message,created:[],before}}})});
    }catch(recovery){throw Error(`Correção falhou: ${error.message}. Recuperação incompleta: ${recovery.message}.`);}
    throw error;
  }finally{busy.delete(actor.id);}
}

export const PILOT_SIZE=3;
/** Já existe ao menos uma ficha corrigida (piloto conferido)? Sem isso, "aplicar em todas" é recusado. */
export const pilotDone=game=>Array.from(game.actors??[]).some(a=>isMonsterActor(a)&&tagOf(a)?.steps?.hierarchy?.status==='feito');

/** Lista inteira do ensaio em CSV (para conferir fora do painel). */
export function rowsToCsv(rows){
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  return '\ufeff'+[['ficha','hierarquia','situacao','o_que_fazer'].map(q).join(';'),...rows.map(r=>[r.name,r.tier,r.status,r.note].map(q).join(';'))].join('\n');
}

/**
 * Aplica o ensaio em lotes de 25; uma ficha com erro não para as outras.
 * `only` (ids de ficha) escolhe fichas; `limit` aplica só as N primeiras (piloto).
 * Sem `only` nem `limit` (= todas), exige piloto feito antes.
 */
export async function applyHierarchyBatch(game,rows,{size=25,onProgress=()=>{},only=null,limit=null}={}){
  let todo=rows.filter(r=>r.status==='faltando'),result=[];
  if(only)todo=todo.filter(r=>only.includes(r.actorId));
  if(limit)todo=todo.slice(0,limit);
  if(!only&&!limit&&!pilotDone(game))throw Error(`Faça primeiro o piloto (${PILOT_SIZE} fichas), confira nas fichas e só depois aplique nas restantes.`);
  for(let i=0;i<todo.length;i+=size){
    for(const row of todo.slice(i,i+size)){
      try{result.push({actorId:row.actorId,name:row.name,status:'aplicado',count:await applyHierarchy(game,row)});}
      catch(error){result.push({actorId:row.actorId,name:row.name,status:'falhou',error:error.message});}
    }
    onProgress(Math.min(i+size,todo.length),todo.length);
  }
  return result;
}

/** Desfaz a Etapa 1 numa ficha: apaga só os Itens que o módulo criou (marcados). */
export async function undoHierarchy(game,actor){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode desfazer.');
  const step=tagOf(actor)?.steps?.hierarchy;
  if(!step||step.status!=='feito')throw Error('Nada para desfazer nesta ficha.');
  const ids=Array.from(actor.items).filter(i=>step.created.includes(i.id)&&isTaggedItem(i,'hierarchy')).map(i=>i.id);
  if(ids.length)await actor.deleteEmbeddedDocuments('Item',ids);
  await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{hierarchy:{...step,status:'desfeito',undoneAt:new Date().toISOString(),created:[]}}})});
  return ids.length;
}

/** Marca todas as fichas de monstro (Etapa 0). Só escreve a marca; devolve quantas ficaram marcadas. */
export async function tagAllMonsters(game){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode marcar monstros.');
  const updates=Array.from(game.actors??[]).filter(isMonsterActor).filter(a=>tagOf(a)?.version!==ENRICH_VERSION||!tagOf(a)?.tagged)
    .map(a=>({_id:a.id,[`flags.quedaco.${ENRICH_FLAG}`]:tagData(a)}));
  for(let i=0;i<updates.length;i+=25)await globalThis.Actor.updateDocuments(updates.slice(i,i+25));
  return updates.length;
}

/** Exporta a lista de snapshots (JSON) para guardar fora do mundo antes de qualquer lote. */
export function exportSnapshots(game){
  const rows=Array.from(game.actors??[]).filter(isMonsterActor).map(snapshotActor);
  return {kind:'quedaco-monsters-snapshot',version:ENRICH_VERSION,createdAt:new Date().toISOString(),world:game.world?.id,count:rows.length,actors:rows};
}

/** Marca de uma ficha recém-criada pelo módulo (importador), para ela já nascer rastreável. */
export const newActorTag=()=>({tagged:true,version:ENRICH_VERSION,steps:{},written:{}});

/* ───────────────────────── Etapa 2 — tamanho e token ───────────────────────── */
import {skyfallSize} from './monster-convert.mjs';

/** `gridScale` de cada tamanho em `SYSTEM.actorSizes` do Skyfall (config/creature.mjs). */
export const SIZE_SCALE=Object.freeze({tiny:0.5,sm:0.8,med:1,lg:2,huge:3,grg:4});
/** Largura de token acima disto é bug de importação (nome de arquivo "38x33" do fa-nexus). */
export const ABSURD_TOKEN=5;
export const sourceKey=value=>nameKey(String(value??'').replace(/\s*\(.*?\)\s*$/,''));

/** Aceita lista Open5e/5e.tools (array, {monsters:[..]} ou {results:[..]}). */
export function validateSizeSources(json){
  const list=Array.isArray(json)?json:json?.monsters??json?.results??[json];
  if(!Array.isArray(list)||!list.length||list.some(s=>!s||typeof s!=='object'||!(s.name??s.Name)))throw Error('JSON de monstros inválido.');
  return list;
}
/** Fonte do SRD já guardada pelo quedaco-monstros neste mundo, se existir. */
export function cachedSources(game){
  try{const list=game.settings.get('quedaco-monstros','sourceCache');return Array.isArray(list)&&list.length?list:null;}catch{return null;}
}

/**
 * Ensaio da Etapa 2 (não grava). Só fichas convertidas de D&D (`convertedFrom=dnd5e`).
 * status: 'ajustar' (tamanho) | 'token' (só largura absurda) | 'ok' | 'editado' | 'sem-fonte' | 'sem-tamanho' | 'ambigua'
 */
export function planSize(game,sources){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode auditar monstros.');
  if(!sources?.length)throw Error('Falta a fonte do SRD. Carregue o JSON (tools/buscar-srd.mjs) ou use o cache do QUEDAÇO - GERADOR.');
  const index=new Map();
  for(const s of sources){const k=sourceKey(s.name??s.Name);index.set(k,[...(index.get(k)??[]),s]);}
  const rows=[];
  for(const actor of Array.from(game.actors??[]).filter(isMonsterActor)){
    if(actor.flags?.quedaco?.convertedFrom!=='dnd5e')continue;
    const current=actor.system.size||'',token=actor.prototypeToken??{},width=Number(token.width)||1,height=Number(token.height)||1;
    const row={actorId:actor.id,name:actor.name,tier:actor.system.hierarchy,currentSize:current,width,height,tagged:Boolean(tagOf(actor)?.tagged)};
    const found=index.get(sourceKey(actor.flags?.quedaco?.sourceName||actor.name))??[];
    if(found.length!==1){rows.push({...row,status:found.length?'ambigua':'sem-fonte',note:found.length?'mais de uma fonte com esse nome':'não achei na fonte do SRD'});continue;}
    const target=skyfallSize(found[0].size);
    if(!target){rows.push({...row,status:'sem-tamanho',note:'a fonte não traz tamanho'});continue;}
    const scale=SIZE_SCALE[target];
    const sizeChange=target!==current;
    if(sizeChange){
      const gate=canWriteField(actor,'size',current,v=>!v||v==='med');
      if(!gate.ok){rows.push({...row,status:'editado',targetSize:target,note:`tamanho ${current} foi editado por você; fonte diz ${target}`});continue;}
      rows.push({...row,status:'ajustar',targetSize:target,targetScale:scale,note:`tamanho ${current||'—'} → ${target}; token ${width}×${height} → ${scale}×${scale}`});continue;
    }
    if(width>ABSURD_TOKEN||height>ABSURD_TOKEN){rows.push({...row,status:'token',targetSize:target,targetScale:scale,note:`token ${width}×${height} é absurdo → ${scale}×${scale}`});continue;}
    rows.push({...row,status:'ok',targetSize:target,note:`já é ${target}`});
  }
  return rows;
}
export function summarizeSize(rows){
  const c=s=>rows.filter(r=>r.status===s).length;
  return {total:rows.length,ajustar:c('ajustar'),token:c('token'),ok:c('ok'),editado:c('editado'),semFonte:c('sem-fonte')+c('ambigua')+c('sem-tamanho'),faltando:c('ajustar')+c('token')};
}

const sizeBusy=new Set();
/** Aplica a Etapa 2 em UMA ficha. Guarda o antes (tamanho e token), marca a ficha e grava o hash do que escreveu. */
export async function applySize(game,row,{now=()=>new Date().toISOString()}={}){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode corrigir monstros.');
  const actor=game.actors.get(row.actorId);
  if(!actor||!isMonsterActor(actor))throw Error('Ficha ausente ou fora do escopo de monstros.');
  if(!['ajustar','token'].includes(row.status))throw Error('Nada a ajustar nesta ficha.');
  const current=actor.system.size||'',width=Number(actor.prototypeToken?.width)||1,height=Number(actor.prototypeToken?.height)||1;
  if(current!==row.currentSize||width!==row.width||height!==row.height)throw Error('A ficha mudou depois do ensaio; gere o ensaio de novo.');
  if(row.status==='ajustar'&&!canWriteField(actor,'size',current,v=>!v||v==='med').ok)throw Error('O tamanho foi editado por você; não vou sobrescrever.');
  if(sizeBusy.has(actor.id))throw Error('Já existe uma correção em andamento nesta ficha.');
  sizeBusy.add(actor.id);
  const before={size:current,width,height};
  try{
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{size:{date:now(),status:'em andamento',before}}})});
    // O sistema ajusta o token pelo tamanho ao mudar `system.size` (Actor._preUpdate); depois confirmamos largura/altura.
    if(row.status==='ajustar')await actor.update({'system.size':row.targetSize});
    if((Number(actor.prototypeToken?.width)||1)!==row.targetScale||(Number(actor.prototypeToken?.height)||1)!==row.targetScale)await actor.update({'prototypeToken.width':row.targetScale,'prototypeToken.height':row.targetScale});
    await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{size:{date:now(),status:'feito',before,after:{size:row.targetSize,width:row.targetScale,height:row.targetScale}}},written:{size:hashValue(row.targetSize)}})});
    return 1;
  }catch(error){
    try{
      await actor.update({'system.size':before.size||'med'});
      await actor.update({'prototypeToken.width':before.width,'prototypeToken.height':before.height});
      await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{size:{date:now(),status:'falhou',error:error.message,before}}})});
    }catch(recovery){throw Error(`Correção falhou: ${error.message}. Recuperação incompleta: ${recovery.message}.`);}
    throw error;
  }finally{sizeBusy.delete(actor.id);}
}

export const sizePilotDone=game=>Array.from(game.actors??[]).some(a=>isMonsterActor(a)&&tagOf(a)?.steps?.size?.status==='feito');

export async function applySizeBatch(game,rows,{size=25,onProgress=()=>{},only=null,limit=null}={}){
  let todo=rows.filter(r=>['ajustar','token'].includes(r.status)),result=[];
  if(only)todo=todo.filter(r=>only.includes(r.actorId));
  if(limit)todo=todo.slice(0,limit);
  if(!only&&!limit&&!sizePilotDone(game))throw Error(`Faça primeiro o piloto (${PILOT_SIZE} fichas), confira nas fichas e só depois aplique nas restantes.`);
  for(let i=0;i<todo.length;i+=size){
    for(const row of todo.slice(i,i+size)){
      try{result.push({actorId:row.actorId,name:row.name,status:'aplicado',count:await applySize(game,row)});}
      catch(error){result.push({actorId:row.actorId,name:row.name,status:'falhou',error:error.message});}
    }
    onProgress(Math.min(i+size,todo.length),todo.length);
  }
  return result;
}

/** Desfaz a Etapa 2 numa ficha: devolve tamanho e token, só se ainda estiverem como o módulo deixou. */
export async function undoSize(game,actor){
  if(!game.user?.isGM)throw Error('Apenas a Mestra pode desfazer.');
  const step=tagOf(actor)?.steps?.size;
  if(!step||step.status!=='feito')throw Error('Nada para desfazer nesta ficha.');
  const now={size:actor.system.size||'',width:Number(actor.prototypeToken?.width)||1,height:Number(actor.prototypeToken?.height)||1};
  if(now.size!==step.after.size||now.width!==step.after.width||now.height!==step.after.height)throw Error('A ficha mudou depois da correção; revise o backup antes de restaurar.');
  if(step.before.size!==now.size)await actor.update({'system.size':step.before.size||'med'});
  await actor.update({'prototypeToken.width':step.before.width,'prototypeToken.height':step.before.height});
  await actor.update({[`flags.quedaco.${ENRICH_FLAG}`]:tagData(actor,{steps:{size:{...step,status:'desfeito',undoneAt:new Date().toISOString()}},written:{size:null}})});
  return 1;
}

export function sizeRowsToCsv(rows){
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  return '\ufeff'+[['ficha','hierarquia','situacao','o_que_fazer'].map(q).join(';'),...rows.map(r=>[r.name,r.tier,r.status,r.note].map(q).join(';'))].join('\n');
}

/* exportados para as etapas seguintes (monster-enrich-stages.mjs) */
export {tagOf};
export const indexSources=sources=>{const index=new Map();for(const s of sources){const k=sourceKey(s.name??s.Name);index.set(k,[...(index.get(k)??[]),s]);}return index;};
export const findSource=(index,actor)=>index.get(sourceKey(actor.flags?.quedaco?.sourceName||actor.name))??[];

/** Textura do token de um monstro importado: usa o retrato da própria ficha quando existe (antes sempre saía a silhueta). */
export const importedTokenTexture=source=>{const img=String(source?.img??'');return {src:img&&!/^icons\/svg\//.test(img)?img:'icons/svg/mystery-man.svg'};};

/** Texto de habilidade comparável: entidades HTML decodificadas (o Foundry troca &#39; por ' ao salvar) e o rótulo "Efeito:" separado. */
export function decodeEntities(text){return String(text??'').replace(/&nbsp;/g,' ').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');}
export function textUnit(inner){
  const m=String(inner).match(/^(<(?:b|strong)>\s*Efeito:\s*<\/(?:b|strong)>\s*)([\s\S]*)$/i);
  return {prefix:m?m[1]:'',key:hashValue(decodeEntities(m?m[2]:inner))};
}
