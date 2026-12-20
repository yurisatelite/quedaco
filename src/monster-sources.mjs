// Fonte do SRD para as etapas de monstros. Ordem: arquivo escolhido pela Mestra; senão o SRD embutido,
// completado com o que o QUEDAÇO - GERADOR guardou no mundo (criaturas que o SRD não tem).
import {cachedSources,validateSizeSources,sourceKey} from './monster-enrich.mjs';

/** O GERADOR guarda fichas no formato "meta / Armor Class / Damage Immunities"; aqui viram o formato Open5e. */
export function fromLegacySheet(sheet){
  if(typeof sheet?.meta!=='string'||sheet.size)return sheet;
  const [head,...rest]=sheet.meta.split(','),[size,...type]=head.trim().split(/\s+/);
  return {
    name:sheet.name??sheet.Name,size,type:type.join(' '),alignment:rest.join(',').trim(),
    damage_resistances:sheet['Damage Resistances']??'',damage_immunities:sheet['Damage Immunities']??'',damage_vulnerabilities:sheet['Damage Vulnerabilities']??'',
    condition_immunities:sheet['Condition Immunities']??'',skills:sheet.Skills??'',languages:sheet.Languages??'',
    challenge_rating:String(sheet.Challenge??'').split(' ')[0]
  };
}
export function mergeSources(main,extra){
  const known=new Set(main.map(s=>sourceKey(s.name)));
  return [...main,...(extra??[]).map(fromLegacySheet).filter(s=>s?.name&&!known.has(sourceKey(s.name)))];
}
export async function resolveSources(game,{text=''}={}){
  if(text?.trim())return validateSizeSources(JSON.parse(text)).map(fromLegacySheet);
  return mergeSources((await import('./dados/srd-monstros.mjs')).default,cachedSources(game));
}
