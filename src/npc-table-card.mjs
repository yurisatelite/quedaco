// Etapa 8 do plano de NPCs: "cartão de mesa" — o que a Mestra precisa olhar durante a cena
// sem abrir a ficha inteira. Só lê. Funções puras.
import {dialogueLines} from './conversation.mjs';
import {ATTITUDES,DEFAULT_ATTITUDE} from './negotiation.mjs';
import {stripTags} from './npcs.mjs';

const MAX_ATTACKS=3;

/** Soma os números soltos de uma fórmula ("1d8 + 3 + 2" → "1d8+5"). Devolve '' se sobrar `@` ou algo estranho. */
export function simplifyFormula(formula){
  const text=String(formula??'').replace(/\s+/g,'');
  if(!text||text.includes('@')||!/^[0-9dD+\-*().]+$/.test(text))return '';
  const terms=text.match(/[+-]?[^+-]+/g)??[];
  let constant=0;const dice=[];
  for(const term of terms){
    if(/^[+-]?\d+(\.\d+)?$/.test(term))constant+=Number(term);
    else dice.push(term.startsWith('+')||term.startsWith('-')?term:`+${term}`);
  }
  const head=dice.join('').replace(/^\+/,'');
  if(!head)return String(constant);
  return constant?`${head}${constant>0?'+':''}${constant}`:head;
}

/** Troca `@weapon` pelo dado da arma e `@força` etc. pelos números da ficha. Só lê (nada é rolado). */
export function resolveFormula(formula,{weaponDie='',rollData={}}={}){
  const raw=String(formula??'');
  const replaced=raw.replace(/@(\w+)/g,(_m,key)=>{
    if(key==='weapon')return weaponDie?String(weaponDie):'@weapon';
    const value=rollData?.[key];
    return typeof value==='number'&&Number.isFinite(value)?String(value):`@${key}`;
  });
  return simplifyFormula(replaced);
}

function safeRollData(actor){try{const data=actor?.getRollData?.();return data&&typeof data==='object'?data:{};}catch{return {};}}

/** Até 3 ataques principais, sem `@` na tela: com a arma equipada vira "Espada: 1d6+3"; sem valor, só o nome. */
export function mainAttacks(actor){
  const items=Array.from(actor?.items??[]);
  const isUnarmed=item=>String(item?.name).toLowerCase()==='ataque desarmado';
  const weapons=items.filter(item=>item?.type==='weapon'&&!isUnarmed(item));
  const equipped=weapons.find(item=>item.system?.equipped)??null;
  const weaponDie=String(equipped?.system?.damage?.die??'').trim();
  const rollData=safeRollData(actor);
  const result=[];let usedWeapon=false;
  for(const item of items.filter(entry=>['ability','spell'].includes(entry?.type)&&entry.system?.attack?.damage)){
    const formula=String(item.system.attack.damage),usesWeapon=formula.includes('@weapon');
    const value=resolveFormula(formula,{weaponDie,rollData});
    if(usesWeapon&&equipped&&value){usedWeapon=true;result.push({name:String(equipped.name),detail:value});}
    else result.push({name:String(item.name),detail:value});
  }
  const standalone=(equipped?[equipped]:weapons).filter(item=>!(usedWeapon&&item===equipped)).map(item=>({name:String(item.name),detail:String(item.system?.damage?.die??'').includes('@')?'':String(item.system?.damage?.die??'')}));
  return [...result,...standalone].slice(0,MAX_ATTACKS);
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
