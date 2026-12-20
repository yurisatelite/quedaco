// Etapa 5 do plano de NPCs: o painel da Mestra só se refaz quando a mudança de um ator
// muda algo que ele mostra. Antes, qualquer dano ou gasto de PV de qualquer ficha
// (mais de 1100 atores no mundo) refazia o painel inteiro.
import {isGeneratedNpc} from './npcs.mjs';

/** Campos de um Actor que o painel mostra. Ficam de fora PV, recursos, moedas, condições etc. */
export const PANEL_FIELDS=Object.freeze([
  'name','img','folder','ownership','sort',
  'flags.quedaco','flags.quedaco-npcs-de-venda',
  'system.level','system.biography','system.details','system.hierarchy','system.archetype','system.creatureType','system.members','system.motto',
  'prototypeToken.texture'
]);
/** Áreas do painel que não listam atores. */
const AREAS_WITHOUT_ACTORS=new Set(['items','imbue','quests']);

export function flatKeys(object,prefix='',out=[]){
  if(!object||typeof object!=='object'||Array.isArray(object)){if(prefix)out.push(prefix);return out;}
  const keys=Object.keys(object);
  if(!keys.length){if(prefix)out.push(prefix);return out;}
  for(const key of keys)flatKeys(object[key],prefix?`${prefix}.${key}`:key,out);
  return out;
}
const touches=(key,field)=>key===field||key.startsWith(`${field}.`)||field.startsWith(`${key}.`);

/** O ator aparece no painel? NPC cadastrado, monstro (`npc`) ou guilda. */
export function actorIsPanelRelevant(actor){
  if(!actor)return false;
  if(actor.type==='npc'||actor.type==='guild')return true;
  try{return isGeneratedNpc(actor);}catch{return false;}
}

/** `changed` é o diff do updateActor; sem `changed` (criar/apagar) vale só o tipo do ator. */
export function actorChangeAffectsPanel(actor,changed,{area='npcs'}={}){
  if(AREAS_WITHOUT_ACTORS.has(area))return false;
  if(!actorIsPanelRelevant(actor))return false;
  if(changed===undefined)return true;
  return flatKeys(changed).some(key=>PANEL_FIELDS.some(field=>touches(key,field)));
}

/** Junta várias chamadas seguidas em uma só (por exemplo, criar 25 monstros de uma vez). */
export function createRefreshScheduler(run,{delay=300,setTimer=globalThis.setTimeout,clearTimer=globalThis.clearTimeout}={}){
  let handle=null;
  return {
    schedule(){if(handle!==null)clearTimer(handle);handle=setTimer(()=>{handle=null;run();},delay);},
    cancel(){if(handle!==null){clearTimer(handle);handle=null;}},
    get pending(){return handle!==null;}
  };
}
