// Etapa 1 (continuação) do plano de NPCs: "Completar NPCs". Preenche SÓ o que está vazio, com
// textos próprios e fatos que a ficha já tem (nada inventado sobre a campanha). Puro: devolve um
// plano; quem grava é library.mjs depois de prévia, piloto e arquivo de desfazer.
import {adoptNpcFlag,inferPlaceId,npcFlag,roleFromText,stripTags,NPC_ROLES} from './npcs.mjs';
import {dialogueLines} from './conversation.mjs';

const DEFAULT_IMG=/(^$|mystery-man|icons\/svg\/|blank\.)/i;
const realImage=src=>Boolean(src)&&!DEFAULT_IMG.test(String(src));
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Texto curto e neutro, só com o que a ficha já diz (nome, papel e local). */
export function basicBiography({name,roleLabel='',placeName=''}){
  const papel=roleLabel?roleLabel.toLowerCase():'';
  if(!papel&&!placeName)return '';
  return `<p>${esc(name)} ${papel?`atua como ${esc(papel)}`:'vive'}${placeName?` em ${esc(placeName)}`:''}. A Mestra ainda não escreveu mais sobre esta pessoa.</p>`;
}

/** Plano para um NPC. Devolve `null` se não há nada vazio para preencher. */
export function planNpcCompletion(actor,{placeName=()=>'',regionOf=()=>'',portraitFor=()=>''}={}){
  const raw=npcFlag(actor),flag=raw??adoptNpcFlag(actor);
  const before={},after={},undoBefore={},update={_id:actor.id};
  const next={...flag};let flagChanged=false;
  // papel: só quando vazio ou "figurante", e só se o texto da ficha indicar algo
  if(!flag.role||flag.role==='extra'){
    const role=roleFromText(`${actor.name} ${stripTags(actor.system?.biography??actor.system?.details?.description??'')}`);
    if(role&&role!=='extra'){next.role=role;flagChanged=true;before.papel=NPC_ROLES[flag.role]??'—';after.papel=NPC_ROLES[role];undoBefore['flags.quedaco.npc.role']=flag.role??'';}
  }
  // local: só o sugerido a partir do texto, e só quando não há local gravado
  if(!raw?.placeId){
    const placeId=inferPlaceId(actor);
    if(placeId){next.placeId=placeId;const regionId=regionOf(placeId);if(regionId&&!raw?.regionId)next.regionId=regionId;flagChanged=true;before.local='—';after.local=placeName(placeId)||placeId;undoBefore['flags.quedaco.npc.placeId']=raw?.placeId??'';if(regionId&&!raw?.regionId)undoBefore['flags.quedaco.npc.regionId']=raw?.regionId??'';}
  }
  // falas básicas: texto padrão da atitude, só quando não há nenhuma escrita
  if(!(Array.isArray(flag.dialogue?.lines)&&flag.dialogue.lines.some(line=>String(line).trim()))){
    const lines=dialogueLines(flag).lines;
    next.dialogue={...(flag.dialogue??{}),lines};flagChanged=true;before.falas='—';after.falas=`${lines.length} falas padrão`;undoBefore['flags.quedaco.npc.dialogue']=flag.dialogue??{enabled:false,lines:[]};
  }
  if(flagChanged)update['flags.quedaco.npc']=next;
  // retrato no token: copia o retrato real para o token quando o token ainda é o padrão
  // foto: sem retrato real, procura na pasta de imagens da mesa (npcs/ e tokens/, pelo nome). Só usa arquivo que existe no índice.
  let portrait=actor.img;
  if(!realImage(portrait)){const found=portraitFor(actor);if(found&&realImage(found)){portrait=found;update.img=found;before.foto='sem foto';after.foto='foto da pasta de imagens';undoBefore.img=actor.img??'';}}
  const tokenSrc=actor.prototypeToken?.texture?.src;
  if(realImage(portrait)&&!realImage(tokenSrc)){update['prototypeToken.texture.src']=portrait;before.token='imagem padrão';after.token='retrato da ficha';undoBefore['prototypeToken.texture.src']=tokenSrc??'';}
  // biografia: só se estiver vazia, com texto neutro
  const bio=stripTags(actor.system?.biography??'');
  if(!bio){
    const roleLabel=NPC_ROLES[next.role]&&next.role!=='extra'?NPC_ROLES[next.role]:'';
    const place=next.placeId?placeName(next.placeId):'';
    const text=basicBiography({name:actor.name,roleLabel,placeName:place});
    if(text){update['system.biography']=text;before.biografia='vazia';after.biografia='texto curto neutro';undoBefore['system.biography']=actor.system?.biography??'';}
  }
  if(Object.keys(after).length===0)return null;
  return {actorId:actor.id,name:actor.name,marked:Boolean(raw),before,after,update,undoBefore};
}

/** Plano da lista toda. `limit` corta para o piloto (primeiras N fichas). */
export function planCompletion(actors,context,{limit=Infinity}={}){
  const rows=[];
  for(const actor of actors){
    if(rows.length>=limit)break;
    const row=planNpcCompletion(actor,context);if(row)rows.push(row);
  }
  return rows;
}
