import { hierarchyIdentifier } from './monster-enrich.mjs';
import { wallet, walletTotal } from './rules.mjs';
import { DEFAULT_ATTITUDE, buyerConditions, itemKind, quote, sellQuote } from './negotiation.mjs';
export const MODULE_ID='quedaco';
/** Adapter for the inspected Skyfall 1.0.1 schema. Never reimplements its effects. */
export function assertCompatible(game) {
  if (game.system.id !== 'skyfall') throw Error('Este criador requer o sistema Skyfall.');
  if (![13,14].includes(Number(String(game.version).split('.')[0]))) throw Error('Esta versão foi preparada para o Foundry 13 e 14.');
}
export function escapeHTML(value) {return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
/** O global saveDataToFile saiu no Foundry 13; os botões de exportar morriam calados.
 *  Usa a API nova, cai no global antigo e, em último caso, baixa por Blob na mão. */
export function baixarArquivo(data,type,filename) {
  const nativo=globalThis.foundry?.utils?.saveDataToFile??globalThis.saveDataToFile;
  if(typeof nativo==='function')return nativo(data,type,filename);
  const blob=new Blob([data],{type}),url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=filename;
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function safeImage(path) {
  const value=String(path??'');
  if (!value || /^(?:javascript|data|file):/i.test(value) || value.startsWith('//')) return 'icons/svg/mystery-man.svg';
  return value;
}
export const classOrigins=level=>Array.from({length:Math.max(1,Math.min(12,Number(level)||1))},(_,index)=>`class-${String(index+1).padStart(2,'0')}`);
export function embeddedSource(document,originId=null,level=null) {
  const data=document.toObject();delete data._id;
  data._stats={...data._stats,compendiumSource:document.uuid};
  // Trilhas recebem o slot (path-01/path-02) do próprio ciclo de criação do Skyfall.
  if (originId&&document.type!=='path') data.system.origin=[originId];
  if(document.type==='class') {const target=Math.max(1,Math.min(12,Number(level)||1));data.system.level=target;data.system.initial=true;data.system.origin=classOrigins(target);data.system.hitDie.value=target;}
  return data;
}
export async function purchaseItem(buyer,merchantActor,entry,qty=1,resolveDocument=globalThis.fromUuid,{haggleWon=false}={}){
  if(!buyer?.isOwner)throw Error('Você não tem acesso de edição ao comprador.');
  if(!Number.isInteger(qty)||qty<1)throw Error('A quantidade deve ser um inteiro positivo.');
  if(!String(entry?.uuid??'').startsWith('Compendium.'))throw Error('A loja só entrega itens vindos de compêndio.');
  const document=await resolveDocument(entry.uuid);
  if(!document)throw Error('O item do compêndio não foi encontrado.');
  const shop=merchantActor?.flags?.[MODULE_ID]?.npc?.shop??{};
  const stock=Array.from(shop.stock??[]),stockIndex=stock.findIndex(item=>item.uuid===entry.uuid);
  const stockEntry=stockIndex>=0?stock[stockIndex]:entry;
  if(Number.isFinite(stockEntry.qty)&&stockEntry.qty<qty)throw Error('A loja não possui essa quantidade.');
  const basePrice=Number(document.system?.price??0),markup=Number(shop.markup??1);
  const tabelado=entry.price==null?Math.round(basePrice*(Number.isFinite(markup)&&markup>0?markup:1)):Number(entry.price);
  if(!Number.isSafeInteger(tabelado)||tabelado<0)throw Error('O preço deste item é inválido.');
  // atitude do mercador + condições do livro na ficha de quem compra
  const conta=quote({unitBase:tabelado,attitude:shop.attitude??DEFAULT_ATTITUDE,attitudeOverride:shop.attitudeOverride,
    conditions:buyerConditions(buyer),kind:itemKind(document),haggleWon:Boolean(haggleWon),qty});
  const unit=conta.unit,total=conta.total,current=walletTotal(buyer.system?.currency??{});
  if(current<total)throw Error('Moeda insuficiente.');
  const source=embeddedSource(document);source.system={...source.system,quantity:qty};
  // Crime que Compensa troca preço por desgaste: o descritor QUEBRADIÇO é do próprio
  // sistema Skyfall (chave 'brittle'), então o item comprado assim já nasce marcado.
  if(conta.brittle){
    const atuais=Array.from(source.system.descriptors??[]);
    if(!atuais.includes('brittle'))source.system={...source.system,descriptors:[...atuais,'brittle']};
  }
  await buyer.update({'system.currency':wallet(current-total)});
  let created=[];
  try{created=await buyer.createEmbeddedDocuments('Item',[source])??[];}
  catch(error){await buyer.update({'system.currency':wallet(current)});throw error;}
  if(stockIndex>=0&&Number.isFinite(stockEntry.qty)){
    stock[stockIndex]={...stockEntry,qty:stockEntry.qty-qty};
    await merchantActor.update({[`flags.${MODULE_ID}.npc.shop.stock`]:stock});
  }
  return {unit,total,remaining:current-total,source,created,quote:conta};
}
/**
 * Fecha o carrinho inteiro de uma vez. Cada linha passa pelo mesmo `purchaseItem`,
 * então a conta de atitude/condições continua sendo uma só. Se qualquer linha falhar
 * no meio (dinheiro acabou, estoque sumiu), desfaz tudo: devolve a moeda ao saldo de
 * antes, apaga os itens já entregues e repõe o estoque do mercador como estava.
 */
export async function purchaseCart(buyer,merchantActor,lines=[],resolveDocument=globalThis.fromUuid,{haggleWon=false}={}){
  if(!Array.isArray(lines)||!lines.length)throw Error('O carrinho está vazio.');
  const saldoInicial=walletTotal(buyer?.system?.currency??{});
  const estoqueInicial=Array.from(merchantActor?.flags?.[MODULE_ID]?.npc?.shop?.stock??[]);
  const compras=[],entregues=[];
  try{
    for(const line of lines){
      const compra=await purchaseItem(buyer,merchantActor,line.entry,Math.max(1,Number(line.qty)||1),resolveDocument,{haggleWon});
      compras.push(compra);
      for(const document of compra.created??[])if(document?.id)entregues.push(document.id);
    }
  }catch(error){
    try{if(entregues.length)await buyer.deleteEmbeddedDocuments('Item',entregues);}catch(falha){console.error(MODULE_ID,'carrinho: itens não devolvidos',falha);}
    try{await buyer.update({'system.currency':wallet(saldoInicial)});}catch(falha){console.error(MODULE_ID,'carrinho: moeda não devolvida',falha);}
    try{await merchantActor?.update?.({[`flags.${MODULE_ID}.npc.shop.stock`]:estoqueInicial});}catch(falha){console.error(MODULE_ID,'carrinho: estoque não reposto',falha);}
    throw error;
  }
  return {lines:compras,total:compras.reduce((soma,compra)=>soma+compra.total,0),remaining:saldoInicial-compras.reduce((soma,compra)=>soma+compra.total,0)};
}
/**
 * O grupo vende um item da própria ficha para um NPC. Vale para qualquer NPC, tenha
 * ele estoque de venda ou não — quem compra do grupo não precisa ter loja montada.
 * O preço sai de `sellQuote`: metade do preço do livro, salvo Crime que Compensa.
 */
export async function sellItem(seller,merchantActor,item,qty=1,{haggleWon=false}={}){
  if(!seller?.isOwner)throw Error('Você não tem acesso de edição a essa ficha.');
  if(!item?.id)throw Error('Escolha um item da ficha para vender.');
  if(!Number.isInteger(qty)||qty<1)throw Error('A quantidade deve ser um inteiro positivo.');
  const disponivel=Math.max(1,Math.floor(Number(item.system?.quantity)||1));
  if(qty>disponivel)throw Error('Você não tem essa quantidade para vender.');
  const unitBase=Number(item.system?.price);
  if(!Number.isFinite(unitBase)||unitBase<=0)throw Error('Este item não tem preço de tabela para revender.');
  const conta=sellQuote({unitBase,conditions:buyerConditions(seller),haggleWon:Boolean(haggleWon),qty});
  const atual=walletTotal(seller.system?.currency??{});
  await seller.update({'system.currency':wallet(atual+conta.total)});
  try{
    if(qty>=disponivel)await seller.deleteEmbeddedDocuments('Item',[item.id]);
    else await seller.updateEmbeddedDocuments('Item',[{_id:item.id,'system.quantity':disponivel-qty}]);
  }catch(error){await seller.update({'system.currency':wallet(atual)});throw error;}
  return {unit:conta.unit,total:conta.total,remaining:atual+conta.total,quote:conta};
}


// T24, passo 5 — a ficha nativa mostra "Complexo (Bruto)" lendo Itens `hierarchy`/
// `archetype` embutidos no Actor (não um texto). Cada um carrega os próprios Itens
// `ability` de passiva na lista `system.benefits` (ex.: o arquétipo "Bruto" carrega a
// passiva "Bruto", dado extra + crítico em 19–20). Confirmado em 17/09/2026 com 4 Actors
// nativos do compêndio skyfall-core.enemies — ver docs/T24-MONSTROS-COMPLETOS.md.
export const NPC_CREATION_PACK='skyfall-core.npc-creation';
/** Acha o Item `hierarchy`/`archetype` do compêndio pelo `system.identifier` (mesma
 * string do tier/arquétipo do conversor — não precisa de tabela de conversão). */
async function findRoleItem(pack,type,identifier){
  const index=await pack.getIndex({fields:['type','system.identifier']});
  const entry=index.find?.(e=>e.type===type&&e.system?.identifier===identifier)
    ??[...(index.values?.()??[])].find(e=>e.type===type&&e.system?.identifier===identifier);
  return entry?pack.getDocument(entry._id):null;
}
/** Copia o Item de hierarquia/arquétipo do compêndio pro `_source` do Actor, com os
 * Itens de passiva que ele concede (`system.benefits`, resolvidos por `resolveDocument`).
 * Falta no compêndio (não instalado, ou identificador sem correspondência) não trava a
 * conversão — só deixa a hierarquia/arquétipo como estavam, só em `system.hierarchy`/
 * `system.archetype` (texto), do jeito que já funcionava antes desta tarefa. */
export async function attachCreatureRoleItems(game,actorSource,resolveDocument=globalThis.fromUuid,packId=NPC_CREATION_PACK){
  const pack=game.packs?.get?.(packId);
  if(!pack)return actorSource;
  const wanted=[{type:'hierarchy',identifier:hierarchyIdentifier(actorSource.system?.hierarchy)},...(actorSource.system?.archetype??[]).map(identifier=>({type:'archetype',identifier}))];
  const extraItems=[];
  for(const {type,identifier} of wanted){
    if(!identifier)continue;
    let doc;try{doc=await findRoleItem(pack,type,identifier);}catch{doc=null;}
    if(!doc)continue;
    const clone=doc.toObject();delete clone._id;
    extraItems.push(clone);
    for(const benefit of clone.system?.benefits??[]){
      if(benefit?.type!=='ability'||!benefit.uuid)continue;
      let benefitDoc;try{benefitDoc=await resolveDocument(benefit.uuid);}catch{benefitDoc=null;}
      if(!benefitDoc)continue;
      const benefitClone=benefitDoc.toObject();delete benefitClone._id;
      extraItems.push(benefitClone);
    }
  }
  if(!extraItems.length)return actorSource;
  return {...actorSource,items:[...extraItems,...(actorSource.items??[])]};
}

/** Cataloga somente o Actor recém-criado pela ponte do Criador. */
export async function catalogCreatedNpc(actor,model){
  return actor.update({'flags.quedaco.npc':{role:model.role??'extra',organizationId:model.organizationId??'',environmentId:model.environmentId??'',teamId:model.teamId??'',tags:model.tags??[],sourceModule:model.sourceModule??'',regionId:model.regionId??'',placeId:model.placeId??'',tokenVisible:false,note:model.job??''}});
}
