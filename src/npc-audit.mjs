// Etapa 1 do plano de NPCs (docs/plano-npcs.md): auditoria SÓ DE LEITURA.
// Nada aqui grava em Actor, flag, setting nem arquivo do mundo. É uma função pura:
// recebe os atores e devolve o relatório. A tela e o botão de exportar ficam em
// src/panels/npc-audit.mjs e em library.mjs.
import {adoptNpcFlag,inferPlaceId,npcFlag,stripTags} from './npcs.mjs';
import {vendorShop} from './vendors.mjs';

/** Verificações da "régua de completude" (seção 7 do plano). Cada uma vale 1 ponto. */
export const AUDIT_CHECKS=Object.freeze({
  portrait:{label:'Retrato próprio',hint:'A ficha ainda usa a imagem padrão do Foundry.'},
  token:{label:'Token próprio',hint:'O token ainda usa a imagem padrão do Foundry.'},
  role:{label:'Papel definido',hint:'Sem papel ou como "figurante".'},
  place:{label:'Local definido',hint:'Sem local gravado. Se aparecer um sugerido, ele vem do texto da biografia.'},
  identity:{label:'Legado, herança e classe',hint:'Falta pelo menos um destes Itens na ficha.'},
  actions:{label:'Ataque ou habilidade',hint:'Nenhuma arma, ataque ou habilidade na ficha.'},
  equipment:{label:'Equipamento',hint:'Nenhuma arma, armadura, roupa ou item na ficha.'},
  biography:{label:'Biografia',hint:'Menos de 40 letras de texto na biografia.'}
});
/** Avisos: não entram na nota, mas pedem atenção. */
export const AUDIT_WARNINGS=Object.freeze({
  unmarked:{label:'Sem marca do QUEDAÇO',hint:'O papel e o local mostrados são deduzidos e não estão gravados na ficha.'},
  level1:{label:'Nível 1',hint:'Pode ser o valor inicial; confira se é de propósito.'},
  shopEmpty:{label:'Mercador sem estoque',hint:'Papel de mercador, mas nenhuma loja com itens (antiga ou do módulo vendedor).'},
  shopDouble:{label:'Duas lojas',hint:'Estoque na loja antiga e loja nova ligada ao mesmo tempo.'},
  brokenLink:{label:'Vínculo órfão',hint:'Há vínculo com um NPC que não existe mais.'},
  openToPlayers:{label:'Aberto aos jogadores',hint:'Permissão padrão Limitado ou maior: jogadores abrem a ficha. É informação, não erro.'}
});

const DEFAULT_IMAGES=/(^$|mystery-man|icons\/svg\/|blank\.)/i;
const hasRealImage=src=>Boolean(src)&&!DEFAULT_IMAGES.test(String(src));
const itemTypes=actor=>new Set(Array.from(actor?.items??[]).map(item=>item?.type));
const hasAny=(types,list)=>list.some(type=>types.has(type));

/** Audita um NPC. `links` é a lista normalizada de vínculos; `knownUuids` o conjunto de NPCs existentes. */
export function auditNpc(actor,{links=[],knownUuids=new Set()}={}){
  const raw=npcFlag(actor),flag=raw??adoptNpcFlag(actor),types=itemTypes(actor);
  const placeId=raw?.placeId||'',suggested=!placeId?(inferPlaceId(actor)||''):'';
  const body=stripTags(actor?.system?.biography||actor?.system?.details?.description||'');
  const stock=Array.isArray(flag.shop?.stock)?flag.shop.stock.length:0,vendor=vendorShop(actor);
  const checks={
    portrait:hasRealImage(actor?.img),
    token:hasRealImage(actor?.prototypeToken?.texture?.src),
    role:Boolean(flag.role)&&flag.role!=='extra',
    place:Boolean(placeId),
    identity:['legacy','heritage','class'].every(type=>types.has(type)),
    actions:hasAny(types,['weapon','ability','spell']),
    equipment:hasAny(types,['weapon','armor','equipment','loot','clothing','consumable']),
    biography:body.length>=40
  };
  const key=actor?.uuid??actor?.id,level=Number(actor?.system?.level?.value);
  const warnings={
    unmarked:!raw,
    level1:Number.isFinite(level)&&level<=1,
    shopEmpty:flag.role==='merchant'&&stock===0&&!(vendor&&vendor.items>0),
    shopDouble:stock>0&&Boolean(vendor),
    brokenLink:links.some(link=>(link.from===key||link.to===key)&&[link.from,link.to].some(side=>!String(side).startsWith('txt:')&&!knownUuids.has(side))),
    openToPlayers:Number(actor?.ownership?.default)>=1
  };
  const failed=Object.keys(checks).filter(id=>!checks[id]);
  const score=Object.keys(checks).length-failed.length;
  return {id:actor?.id??'',uuid:key??'',name:String(actor?.name??''),score,max:Object.keys(checks).length,failed,checks,warnings,
    activeWarnings:Object.keys(warnings).filter(id=>warnings[id]),suggestedPlaceId:suggested};
}

/** Audita a lista toda e resume. Ordena do mais incompleto para o mais completo, depois por nome. */
export function auditNpcs(actors=[],{links=[]}={}){
  const list=Array.from(actors).filter(Boolean);
  const knownUuids=new Set(list.flatMap(actor=>[actor.uuid,actor.id].filter(Boolean)));
  const rows=list.map(actor=>auditNpc(actor,{links,knownUuids}))
    .sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name,'pt-BR'));
  const failCounts=Object.fromEntries(Object.keys(AUDIT_CHECKS).map(id=>[id,rows.filter(row=>!row.checks[id]).length]));
  const warnCounts=Object.fromEntries(Object.keys(AUDIT_WARNINGS).map(id=>[id,rows.filter(row=>row.warnings[id]).length]));
  const max=Object.keys(AUDIT_CHECKS).length;
  return {total:rows.length,max,complete:rows.filter(row=>row.score===max).length,failCounts,warnCounts,rows,
    average:rows.length?Math.round(rows.reduce((sum,row)=>sum+row.score,0)/rows.length*10)/10:0};
}

/** Versão para exportar: nomes e ids, sem texto de biografia, nota ou dado de loja. */
export function auditExport(report,{world='',generatedAt=new Date().toISOString()}={}){
  return {kind:'quedaco-npc-audit',version:1,world,generatedAt,total:report.total,max:report.max,complete:report.complete,average:report.average,
    failCounts:report.failCounts,warnCounts:report.warnCounts,
    npcs:report.rows.map(row=>({id:row.id,uuid:row.uuid,name:row.name,score:row.score,failed:row.failed,warnings:row.activeWarnings,suggestedPlaceId:row.suggestedPlaceId}))};
}
