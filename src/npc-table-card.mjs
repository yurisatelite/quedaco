// Etapa 8 do plano de NPCs: "cartão de mesa" — o que a Mestra precisa olhar durante a cena
// sem abrir a ficha inteira. Só lê. Funções puras.
import {dialogueLines} from './conversation.mjs';
import {ATTITUDES,DEFAULT_ATTITUDE} from './negotiation.mjs';
import {stripTags} from './npcs.mjs';

const MAX_ATTACKS=3;

/** Até 3 ataques principais: armas equipadas (ou as primeiras) e habilidades com dano. */
export function mainAttacks(actor){
  const items=Array.from(actor?.items??[]);
  const weapons=items.filter(item=>item?.type==='weapon'&&String(item?.name).toLowerCase()!=='ataque desarmado');
  const worn=weapons.filter(item=>item.system?.equipped);
  const picked=(worn.length?worn:weapons).map(item=>({name:String(item.name),detail:String(item.system?.damage?.die??'')}));
  const abilities=items.filter(item=>['ability','spell'].includes(item?.type)&&item.system?.attack?.damage).map(item=>({name:String(item.name),detail:String(item.system.attack.damage)}));
  return [...picked,...abilities].slice(0,MAX_ATTACKS);
}

/** Dados do cartão. `place` e `region` já vêm resolvidos (nomes) por quem chama. */
export function tableCardData(actor,flag,{place='',region='',roleLabel=''}={}){
  const attitude=ATTITUDES[flag?.shop?.attitude]?flag.shop.attitude:DEFAULT_ATTITUDE;
  const talk=dialogueLines(flag);
  const bio=stripTags(actor?.system?.biography??actor?.system?.details?.description??'');
  return {
    id:actor?.id??'',name:String(actor?.name??''),img:actor?.img??'',level:Number(actor?.system?.level?.value)||0,
    role:roleLabel,place:place||region||'',attitude,attitudeLabel:ATTITUDES[attitude].label,
    note:String(flag?.note??'').trim(),summary:bio.length>220?`${bio.slice(0,217)}…`:bio,
    lines:talk.lines,customLines:talk.custom,attacks:mainAttacks(actor)
  };
}
