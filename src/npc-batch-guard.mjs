// Etapa 2 do plano de NPCs: prévia, confirmação e arquivo de desfazer para operações em lote.
// Funções puras (sem Foundry). Quem grava continua sendo o library.mjs, e só depois de a
// Mestra confirmar a prévia e de o arquivo de desfazer ser baixado.

export const UNDO_KIND='quedaco-npc-undo';
export const UNDO_VERSION=1;
const KINDS=Object.freeze({
  autotag:'Taguear NPCs (papel, região e local)',
  levels:'Sortear níveis',
  folders:'Organizar NPCs em pastas',
  links:'Limpar vínculos órfãos',
  complete:'Completar NPCs (só o que está vazio)',
  bios:'Importar biografias (só fichas sem biografia)'
});
export const batchTitle=kind=>KINDS[kind]??'Operação em lote';

/** Texto "de → para" de uma linha da prévia. */
export function describeRow(row){
  const parts=Object.keys(row.after).filter(key=>String(row.before?.[key]??'')!==String(row.after[key]??''))
    .map(key=>`${key}: ${row.before?.[key]||'—'} → ${row.after[key]||'—'}`);
  return `${row.name}: ${parts.join('; ')||'sem mudança'}`;
}

/** Prévia legível: contagem + as primeiras linhas. */
export function previewSummary(kind,rows,{max=12}={}){
  return {title:batchTitle(kind),total:rows.length,lines:rows.slice(0,max).map(describeRow),hidden:Math.max(0,rows.length-max)};
}

/** Arquivo de desfazer: guarda o valor ANTIGO de cada campo que a operação muda. */
export function buildUndo(kind,rows,{world='',createdAt=new Date().toISOString()}={}){
  return {kind:UNDO_KIND,version:UNDO_VERSION,operation:kind,world,createdAt,
    entries:rows.map(row=>({actorId:row.actorId,name:row.name,marked:row.marked!==false,before:{...(row.undoBefore??row.before)}}))};
}

export function parseUndo(text){
  let data;
  try{data=typeof text==='string'?JSON.parse(text):text;}catch{throw Error('Este arquivo não é um JSON válido.');}
  if(!data||data.kind!==UNDO_KIND||data.version!==UNDO_VERSION||!Array.isArray(data.entries)||!KINDS[data.operation])throw Error('Este arquivo não é um desfazer do QUEDAÇO.');
  return data;
}

/** Atualizações do Foundry que devolvem o valor antigo. `exists(actorId)` pula fichas que não existem mais. */
export function undoUpdates(undo,exists=()=>true){
  const updates=[],skipped=[];
  if(undo.operation==='links')return {updates,skipped};
  for(const entry of undo.entries){
    if(!entry?.actorId||!exists(entry.actorId)){skipped.push(entry?.name??'?');continue;}
    const update={_id:entry.actorId};
    if(undo.operation==='autotag'){
      if(entry.marked===false)update['flags.quedaco.-=npc']=null;
      else for(const key of ['role','regionId','placeId'])if(key in entry.before)update[`flags.quedaco.npc.${key}`]=entry.before[key];
    }else if(undo.operation==='complete'||undo.operation==='bios'){
      // `before` guarda o caminho e o valor antigo de cada campo preenchido; ficha sem marca volta a ficar sem marca
      Object.assign(update,entry.before);
      if(entry.marked===false){for(const key of Object.keys(update))if(key.startsWith('flags.quedaco.npc'))delete update[key];update['flags.quedaco.-=npc']=null;}
    }else if(undo.operation==='levels'){
      update['system.level.value']=Number(entry.before.level)||1;
    }else if(undo.operation==='folders'){
      update.folder=entry.before.folder||null;
    }
    updates.push(update);
  }
  return {updates,skipped};
}

/** HTML da confirmação (texto escapado). */
export function confirmHtml(summary,esc){
  const items=summary.lines.map(line=>`<li>${esc(line)}</li>`).join('');
  return `<p><strong>${esc(summary.title)}</strong>: ${esc(summary.total)} NPC(s) serão alterados.</p><ul style="max-height:240px;overflow:auto">${items}</ul>${summary.hidden?`<p>…e mais ${esc(summary.hidden)}.</p>`:''}<p>Antes de gravar, o QUEDAÇO baixa um arquivo de desfazer (<code>quedaco-desfazer-*.json</code>). Guarde-o: é a única volta.</p>`;
}

/** Vínculos cujo NPC (de um dos lados) não existe mais. Texto livre (`txt:`) nunca é órfão. */
export function findOrphanLinks(links,exists){
  const orphan=[];
  (Array.isArray(links)?links:[]).forEach((link,index)=>{
    const sides=[link?.from,link?.to].map(side=>String(side??''));
    if(sides.some(side=>side&&!side.startsWith('txt:')&&!exists(side)))orphan.push({index,link});
  });
  return orphan;
}

/** Linhas da prévia e do desfazer para a limpeza de vínculos órfãos. */
export function orphanRows(links,exists,nameOf=value=>value){
  return findOrphanLinks(links,exists).map(({index,link})=>({actorId:`link:${index}`,name:`${link.type}: ${nameOf(link.from)} → ${nameOf(link.to)}`,before:{vínculo:'ativo'},after:{vínculo:'removido'},undoBefore:{link:JSON.stringify(link)},link}));
}

/** Vínculos guardados num arquivo de desfazer de vínculos. */
export function undoLinks(undo){
  if(undo?.operation!=='links')return [];
  return undo.entries.map(entry=>{try{return JSON.parse(entry.before.link);}catch{return null;}}).filter(Boolean);
}
