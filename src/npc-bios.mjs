// Importar biografias de um arquivo. Puro: só monta o plano; quem grava é o library.mjs,
// depois de prévia, confirmação e arquivo de desfazer. Só preenche biografia vazia.
export const BIOS_KIND='quedaco-bios';
const strip=value=>String(value??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').trim();

export function parseBios(text){
  let data;
  try{data=typeof text==='string'?JSON.parse(text):text;}catch{throw Error('Este arquivo não é um JSON válido.');}
  if(!data||data.kind!==BIOS_KIND||!Array.isArray(data.rows))throw Error('Este arquivo não é um arquivo de biografias do QUEDAÇO.');
  return data;
}

/** `find(id)` devolve a ficha. Pula ficha inexistente, renomeada ou que já tem biografia. */
export function planBios(data,find,{limit=Infinity}={}){
  const rows=[],skipped=[];
  for(const entry of data.rows){
    if(rows.length>=limit)break;
    const actor=entry?.id?find(entry.id):null;
    if(!actor||actor.name!==entry.name||!strip(entry.html)||strip(actor.system?.biography)){skipped.push(entry?.name??'?');continue;}
    rows.push({actorId:actor.id,name:actor.name,before:{biografia:'vazia'},after:{biografia:'texto novo'},
      update:{_id:actor.id,'system.biography':entry.html},undoBefore:{'system.biography':actor.system?.biography??''}});
  }
  return {rows,skipped};
}
