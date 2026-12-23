import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignLibrary} from '../src/library.mjs';
import {BASE_ITEMS} from '../src/book-items.mjs';
import {buildCity,goodsFromText,goodsToText,mergeStock,planShop,suggestNpcs} from '../src/cities.mjs';
import {cityChatHtml,cityScreen} from '../src/panels/cities.mjs';

const npc=(id,npcFlag={},extra={})=>{const actor={id,uuid:`Actor.${id}`,name:id,type:'character',items:[],system:{},flags:{quedaco:{npc:{role:'extra',...npcFlag}}},...extra};
  actor.update=async data=>{for(const [path,value] of Object.entries(data)){const keys=path.split('.');let at=actor;while(keys.length>1)at=at[keys.shift()]??={};at[keys[0]]=value;}};return actor;};
const catalogItems=BASE_ITEMS.filter(row=>['Consumíveis','Equipamentos','Engenhocas magitec'].includes(row.category)).map((row,i)=>({name:row.name,type:'equipment',uuid:`Compendium.mesa.itens.Item.i${i}`,system:{price:row.price}}));
function mesa(actors=[],{isGM=true}={}){
  const game={user:{isGM},actors,users:[],packs:[],folders:[],scenes:[],journal:[],modules:{get:()=>null},settings:{get:(_m,key)=>key==='sharedContent'?{}:key==='guildArchived'?[]:'',set:async()=>{}}};
  let n=0;const created=[];
  globalThis.Folder={create:async data=>{const folder={id:`f${++n}`,...data};game.folders.push(folder);return folder;}};
  globalThis.JournalEntry={create:async data=>{const doc={id:`j${++n}`,...data};doc.update=async change=>{for(const [path,value] of Object.entries(change))if(path==='flags.quedaco.city')doc.flags.quedaco.city=value;};game.journal.push(doc);return doc;}};
  const catalog={items:[...catalogItems],entry:()=>null,load:async()=>{catalog.items.push(...created.splice(0));}};
  const library=new CampaignLibrary(game,catalog);
  library.createTableItem=async(_id,data)=>{const item={name:data.name,type:'consumable',uuid:`Compendium.mesa.itens.Item.novo${++n}`,update:async()=>{}};created.push(item);return item;};
  return {game,library};
}
const seed=buildCity('kravokia'),entry=id=>seed.entries.find(row=>row.id===id);

test('Kravokia: Diretório Carmesim vazio, uma taverna e duas lojas',()=>{
  const dir=entry('diretorio-carmesim');
  assert.equal(dir.group,'organizations');assert.equal(dir.summary+dir.secret+dir.kind+dir.source,'');assert.deepEqual(dir.details,[]);
  assert.deepEqual(seed.entries.filter(row=>row.group==='taverns').map(row=>row.name),['Osso Suado']);
  assert.equal(seed.entries.filter(row=>row.group==='shops').length,2);
  assert.equal(new Set(seed.entries.map(row=>row.id)).size,seed.entries.length);
  for(const row of seed.entries){if(row.at)assert.ok(entry(row.at),row.at);if(row.origin!=='vazio')assert.ok(row.source,row.name);}
});
test('todo preço é o da tabela do livro',()=>{
  for(const row of seed.entries)for(const good of row.goods)assert.equal(good.price,BASE_ITEMS.find(item=>item.name===good.name)?.price,good.name);
  assert.equal(entry('osso-suado').goods.find(good=>good.name==='Hospedagem Modesta').price,25);
});
test('mercadoria vai e volta pelo editor e linha errada é recusada',()=>{
  for(const id of ['osso-suado','ultima-duna'])assert.deepEqual(goodsFromText(goodsToText(entry(id).goods)),entry(id).goods);
  assert.throws(()=>goodsFromText('Cerveja | dois'),/Linha 1 \(Cerveja\)/);
  assert.equal(goodsFromText('Carroça | T$ 1.500')[0].price,1500);
});
test('loja separa o que existe, o que falta e o que é serviço',()=>{
  const plan=planShop(entry('osso-suado'),catalogItems);
  assert.equal(plan.services.length,6);assert.equal(plan.missing.length,3);assert.equal(plan.ready.length,0);
  assert.equal(planShop(entry('frascos-cruzados'),catalogItems).missing.length,0);
  assert.equal(planShop(entry('ultima-duna'),catalogItems).missing.length,0);
  assert.deepEqual(mergeStock([{uuid:'a',price:9},{uuid:'b',price:1}],[{uuid:'a',price:2}]).map(row=>row.price),[2,1]);
});
test('sugestão usa gente da cidade ou da região e não tira ninguém de longe',()=>{
  const local=npc('Local',{role:'merchant',placeId:'kravokia',regionId:'mirmir'}),longe=npc('Longe',{role:'merchant',placeId:'alberich',regionId:'thurthur'}),pj=npc('PJ',{role:'merchant',placeId:'kravokia'},{hasPlayerOwner:true});
  assert.deepEqual(suggestNpcs(seed,entry('osso-suado'),[longe,pj,local]).map(actor=>actor.id),['Local']);
});
test('preencher postos não mexe nas fichas; pôr para vender grava preço exato e loja fechada',async()=>{
  const actors=['A','B','C'].map(id=>npc(id,{role:'merchant',regionId:'mirmir',placeId:'kravokia'}));
  const before=JSON.stringify(actors),{library}=mesa(actors);
  await library.action('lib-city-fill','kravokia');
  assert.equal(JSON.stringify(actors),before);
  const posts=library.cities.city('kravokia').entries.filter(row=>row.post);
  assert.equal(new Set(posts.map(row=>row.npcUuid)).size,3);
  await library.action('lib-city-shop','kravokia|frascos-cruzados');
  const seller=library.cities.actor(posts.find(row=>row.id==='frascos-cruzados').npcUuid),flag=seller.flags.quedaco.npc;
  assert.equal(flag.shop.enabled,true);assert.equal(flag.shop.public,false);assert.equal(flag.shop.markup,1);
  assert.equal(flag.shop.stock.find(row=>row.uuid===catalogItems.find(item=>item.name==='Poção de Cura').uuid).price,250);
  assert.equal(seller.flags['quedaco-npcs-de-venda'],undefined);
});
test('taverna cria as bebidas que faltam uma vez só e passa a vender',async()=>{
  const {library}=mesa([npc('A',{role:'merchant',placeId:'kravokia',regionId:'mirmir'})]);
  await library.action('lib-city-post-use','kravokia|osso-suado|Actor.A');
  await assert.rejects(library.action('lib-city-shop','kravokia|osso-suado'),/Nenhuma mercadoria/);
  await library.action('lib-city-missing','kravokia|osso-suado');
  const stock=library.cities.actor('Actor.A').flags.quedaco.npc.shop.stock;
  assert.deepEqual(stock.map(row=>row.price),[2,20,100]);
  await library.action('lib-city-missing','kravokia|osso-suado');
  assert.equal(library.cities.actor('Actor.A').flags.quedaco.npc.shop.stock.length,3);
});
test('editar, criar e apagar ficam no diário; erro não perde o texto digitado',async()=>{
  const {library,game}=mesa();
  await library.action('lib-city-save','kravokia|diretorio-carmesim',{name:'Diretório Carmesim',summary:'Agora tem texto.',origin:'campanha'});
  assert.equal(library.cities.find('kravokia','diretorio-carmesim').entry.summary,'Agora tem texto.');
  assert.equal(game.journal.length,1);assert.equal(game.journal[0].ownership.default,0);
  await library.action('lib-city-new','kravokia|customs');
  await library.action('lib-city-save','kravokia|',{name:'Festa'});
  assert.equal(library.cities.city('kravokia').entries.filter(row=>row.group==='customs').length,6);
  await library.cities.removeEntry('kravokia','convite');
  assert.equal(library.cities.city('kravokia').entries.some(row=>row.id==='convite'),false);
  await library.action('lib-city-edit','kravokia|osso-suado');
  await assert.rejects(library.action('lib-city-save','kravokia|osso-suado',{name:'Osso',goods:'Cerveja | x',secret:'texto longo'}));
  assert.match(library.render('cities'),/texto longo/);
});
test('segredo nunca vai no chat e a tela é só da Mestra',async()=>{
  for(const row of seed.entries)if(row.secret)assert.ok(!cityChatHtml(seed,row).includes(row.secret),row.name);
  const {library}=mesa([],{isGM:false});
  assert.equal(library.render('cities',true),'');
  await assert.rejects(library.action('lib-city-open','kravokia|osso-suado'));
});
test('todas as telas desenham, sem texto cru',()=>{
  const {library}=mesa([npc('A',{role:'merchant',placeId:'kravokia'})]);
  for(const state of [{},{editInfo:true},{npc:'Actor.A'},...seed.entries.flatMap(row=>[{entry:row.id},{entry:row.id,edit:true}])]){
    library.state.city={id:'kravokia',...state};const html=library.render('cities');
    assert.doesNotMatch(html,/undefined|\[object|NaN|<header|<footer/,JSON.stringify(state));
  }
});
test('trocar de tela na cidade volta ao topo; mexer na mesma tela mantém a rolagem',async()=>{
  const {library}=mesa([npc('A',{role:'merchant',placeId:'kravokia'})]);
  const screen=()=>cityScreen(library.state.city),inicio=screen();
  await library.action('lib-city-open','kravokia|osso-suado');const taverna=screen();assert.notEqual(taverna,inicio);
  await library.action('lib-city-post-use','kravokia|osso-suado|Actor.A');assert.equal(screen(),taverna);
  await library.action('lib-city-edit','kravokia|osso-suado');const editor=screen();assert.notEqual(editor,taverna);
  await assert.rejects(library.action('lib-city-save','kravokia|osso-suado',{name:'Osso',goods:'Cerveja | x'}));assert.equal(screen(),editor);
  await library.action('lib-city-home','kravokia');assert.notEqual(screen(),editor);
});
