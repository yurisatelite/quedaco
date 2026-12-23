/**
 * Cidades: a tela que junta tudo de um lugar quando o grupo chega.
 *
 * O texto-base de cada cidade vem de `src/cidades/`. O que a Mestra muda fica num Diário
 * privado (`flags.quedaco.city`), então atualizar o módulo não apaga edição dela.
 * NPCs não moram aqui: são sempre Actors do mundo, ligados por UUID.
 */
import {MODULE_ID} from './adapter.mjs';
import {adoptNpcFlag,npcFlag,stripTags} from './npcs.mjs';
import {normalize} from './rules.mjs';
import {KRAVOKIA} from './cidades/kravokia.mjs';

export const CITY_FLAG='city';
export const CITY_FOLDER='QUEDAÇO · Cidades';
export const CITY_SEEDS=Object.freeze({kravokia:KRAVOKIA});
export const CITY_GROUPS=Object.freeze([
  ['organizations','Organizações','fa-people-group','organização'],
  ['shops','Vendas','fa-store','venda'],
  ['customs','Costumes','fa-hands-praying','costume'],
  ['taverns','Tavernas','fa-beer-mug-empty','taverna'],
  ['quests','Quests','fa-scroll','quest'],
  ['places','Lugares','fa-archway','lugar']
]);
export const CITY_ORIGINS=Object.freeze({livro:'Livro',livreto:'Livreto',campanha:'Campanha',vazio:'A preencher'});
export const CITY_INFO=Object.freeze([['arrival','Ao chegar'],['government','Governo'],['climate','Clima'],['people','Povo'],['dangers','Perigos'],['laws','Leis']]);
const GOODS=new Set(['weapon','armor','clothing','equipment','consumable','loot']);
const GROUP_IDS=new Set(CITY_GROUPS.map(([id])=>id));

const list=value=>Array.isArray(value)?value:[];
const text=value=>String(value??'').trim();
const newId=()=>globalThis.foundry?.utils?.randomID?.()??Math.random().toString(36).slice(2,12);
const whole=value=>Math.max(0,Math.floor(Number(value)||0));

export function normalizeGood(row={}){
  return {name:text(row.name),price:whole(row.price),qty:row.qty===null||row.qty===undefined||row.qty===''?null:whole(row.qty),effect:text(row.effect),service:Boolean(row.service)};
}
export function normalizeEntry(row={}){
  return {
    id:text(row.id)||newId(),group:GROUP_IDS.has(row.group)?row.group:'places',name:text(row.name)||'Sem nome',
    origin:CITY_ORIGINS[row.origin]?row.origin:'campanha',source:text(row.source),kind:text(row.kind),
    summary:text(row.summary),secret:text(row.secret),
    details:list(row.details).map(pair=>[text(pair?.[0]),text(pair?.[1])]).filter(([label,value])=>label&&value),
    rumors:list(row.rumors).map(text).filter(Boolean),
    goods:list(row.goods).map(normalizeGood).filter(good=>good.name),
    post:text(row.post),roles:list(row.roles).map(text).filter(Boolean),hints:list(row.hints).map(text).filter(Boolean),
    npcUuid:text(row.npcUuid),guests:[...new Set(list(row.guests).map(text).filter(Boolean))],
    at:text(row.at),reward:text(row.reward),tasks:list(row.tasks).map(text).filter(Boolean)
  };
}

/** Base + edições. Edição é registro inteiro por id; `deleted` esconde o da base. */
export function buildCity(id,changes={}){
  const seed=CITY_SEEDS[id];if(!seed)return null;
  const entries=new Map(seed.entries.map(row=>[row.id,normalizeEntry(row)]));
  for(const row of list(changes?.entries)){
    if(!row?.id)continue;
    if(row.deleted)entries.delete(row.id);else entries.set(row.id,normalizeEntry(row));
  }
  return {id,placeId:seed.placeId,regionId:seed.regionId,name:seed.name,subtitle:seed.subtitle,info:{...seed.info,...(changes?.info??{})},entries:[...entries.values()]};
}

/* ---------- linhas de texto do editor ---------- */

/** "Nome | preço | quantidade | efeito | serviço" — quantidade vazia é sem limite. */
export const goodsToText=goods=>list(goods).map(row=>[row.name,row.price,row.qty??'',row.effect,row.service?'serviço':''].join(' | ').replace(/(\s\|\s*)+$/,'')).join('\n');
export function goodsFromText(value){
  return String(value??'').split('\n').map(line=>line.trim()).filter(Boolean).map((line,index)=>{
    const [name,price='',qty='',effect='',service='']=line.split('|').map(part=>part.trim());
    const amount=price.replace(/^T\$\s*/i,'').replace(/\./g,'');
    if(!name)throw Error(`Linha ${index+1}: falta o nome.`);
    if(!/^\d+$/.test(amount))throw Error(`Linha ${index+1} (${name}): o preço precisa ser um número inteiro em T$.`);
    if(qty&&!/^\d+$/.test(qty))throw Error(`Linha ${index+1} (${name}): a quantidade precisa ser um número, ou ficar vazia.`);
    return normalizeGood({name,price:amount,qty:qty===''?null:qty,effect,service:/^servi/i.test(service)});
  });
}
export const detailsToText=details=>list(details).map(([label,value])=>`${label}: ${value}`).join('\n');
export const detailsFromText=value=>String(value??'').split('\n').map(line=>{const at=line.indexOf(':');return at>0?[line.slice(0,at).trim(),line.slice(at+1).trim()]:['Nota',line.trim()];}).filter(([,content])=>content);
const lines=value=>String(value??'').split('\n').map(text).filter(Boolean);

/* ---------- NPCs do mundo ---------- */

const flagOf=actor=>npcFlag(actor)??adoptNpcFlag(actor);
export const cityNpcs=(city,actors)=>Array.from(actors??[]).filter(actor=>flagOf(actor).placeId===city.placeId);

/** Quem do banco combina com o posto. Só sugere gente da cidade, da região ou sem lugar;
 *  tirar alguém de outra cidade é escolha à mão, na lista completa. */
export function suggestNpcs(city,entry,actors,{limit=3,exclude=[]}={}){
  const used=new Set([...exclude,...city.entries.filter(row=>row.id!==entry.id).map(row=>row.npcUuid)].filter(Boolean));
  return Array.from(actors??[]).filter(actor=>!used.has(actor.uuid)&&!actor.hasPlayerOwner).map(actor=>{
    const flag=flagOf(actor);
    if(flag.placeId&&flag.placeId!==city.placeId&&flag.regionId!==city.regionId)return null;
    if(!flag.placeId&&flag.regionId&&flag.regionId!==city.regionId)return null;
    const bio=normalize(`${actor.name} ${flag.note??''} ${stripTags(actor.system?.details?.description??actor.system?.biography??'')}`);
    const words=entry.hints.filter(word=>bio.includes(normalize(word))).length;
    const role=entry.roles.includes(flag.role)?3:0,fit=role+Math.min(3,words)*2;
    const home=flag.placeId===city.placeId?4:flag.regionId===city.regionId?2:0;
    return fit?{actor,score:fit+home}:null;
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.actor.name.localeCompare(b.actor.name,'pt-BR')).slice(0,limit).map(row=>row.actor);
}

/* ---------- venda ---------- */

/** Casa cada mercadoria com o item do compêndio pelo nome. Serviço não vira item. */
export function planShop(entry,items=[]){
  const byName=new Map();
  for(const item of items)if(GOODS.has(item.type)&&String(item.uuid??'').startsWith('Compendium.')){const key=normalize(item.name);if(!byName.has(key))byName.set(key,item);}
  const ready=[],missing=[],services=[];
  for(const good of entry.goods){
    if(good.service){services.push(good);continue;}
    const item=byName.get(normalize(good.name));
    if(item)ready.push({uuid:item.uuid,price:good.price,qty:good.qty,qtyMax:good.qty,note:good.effect});else missing.push(good);
  }
  return {ready,missing,services};
}
/** Junta com o que a loja já tem: mesmo item recebe o preço da cidade, o resto fica. */
export function mergeStock(current=[],ready=[]){
  const next=new Map(list(current).map(row=>[row.uuid,row]));
  for(const row of ready)next.set(row.uuid,{...next.get(row.uuid),...row});
  return [...next.values()];
}

/* ---------- gravação ---------- */

export class CityBook {
  constructor(library){this.library=library;}
  get game(){return this.library.game;}
  entryDoc(id){return Array.from(this.game.journal??[]).find(doc=>doc?.flags?.[MODULE_ID]?.[CITY_FLAG]?.cityId===id)??null;}
  changes(id){return this.entryDoc(id)?.flags?.[MODULE_ID]?.[CITY_FLAG]??{};}
  city(id){return buildCity(id,this.changes(id));}
  find(cityId,entryId){const city=this.city(cityId),entry=city?.entries.find(row=>row.id===entryId);if(!entry)throw Error('Este registro não está mais na cidade.');return {city,entry};}
  async write(id,change){
    this.library.assertGM();const doc=this.entryDoc(id),current=this.changes(id);
    const next=change({cityId:id,info:{...(current.info??{})},entries:[...list(current.entries)]});
    if(doc)return doc.update({[`flags.${MODULE_ID}.${CITY_FLAG}`]:next});
    const folder=Array.from(this.game.folders??[]).find(row=>row.type==='JournalEntry'&&row.name===CITY_FOLDER)??await globalThis.Folder.create({name:CITY_FOLDER,type:'JournalEntry'});
    const created=await globalThis.JournalEntry.create({name:CITY_SEEDS[id].name,folder:folder?.id??null,ownership:{default:0},flags:{[MODULE_ID]:{[CITY_FLAG]:next}}});
    if(!created)throw Error('O Foundry não guardou a cidade.');return created;
  }
  saveEntry(cityId,row){const entry=normalizeEntry(row);return this.write(cityId,next=>({...next,entries:[...next.entries.filter(old=>old.id!==entry.id),entry]})).then(()=>entry);}
  patch(cityId,entryId,change){return this.saveEntry(cityId,{...this.find(cityId,entryId).entry,...change});}
  removeEntry(cityId,entryId){
    const seeded=CITY_SEEDS[cityId].entries.some(row=>row.id===entryId);
    return this.write(cityId,next=>({...next,entries:[...next.entries.filter(row=>row.id!==entryId),...(seeded?[{id:entryId,deleted:true}]:[])]}));
  }
  saveInfo(cityId,info){return this.write(cityId,next=>({...next,info:{...next.info,...info}}));}
  actor(uuid){return uuid?this.library.allNpcActors().find(actor=>actor.uuid===uuid)??null:null;}

  /** Escolhe, para cada posto vazio, o NPC do banco que mais combina. Não mexe na ficha. */
  async fillPosts(cityId){
    const city=this.city(cityId),actors=this.library.allNpcActors(),taken=[],changed=[];
    for(const entry of city.entries){
      if(!entry.post||this.actor(entry.npcUuid))continue;
      const [best]=suggestNpcs(city,entry,actors,{limit:1,exclude:taken});
      if(best){taken.push(best.uuid);changed.push({...entry,npcUuid:best.uuid});}
    }
    if(changed.length)await this.write(cityId,next=>({...next,entries:[...next.entries.filter(row=>!changed.some(entry=>entry.id===row.id)),...changed]}));
    return changed.length;
  }
  /** Põe o NPC para vender: papel, lugar e estoque com os preços da cidade. */
  async openShop(cityId,entryId){
    this.library.assertGM();const {city,entry}=this.find(cityId,entryId),actor=this.actor(entry.npcUuid);
    if(!actor)throw Error('Escolha primeiro o NPC deste posto.');
    const plan=planShop(entry,this.library.catalog?.items??[]);
    if(!plan.ready.length)throw Error('Nenhuma mercadoria foi achada nos compêndios. Crie os itens que faltam primeiro.');
    const flag=flagOf(actor);
    await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,role:'merchant',regionId:city.regionId,placeId:city.placeId,
      shop:{...flag.shop,enabled:true,public:flag.shop?.public===true,markup:1,note:flag.shop?.note||`${entry.name}, ${city.name}`,stock:mergeStock(flag.shop?.stock,plan.ready)}}});
    // depois da primeira compra, o módulo de vendas guarda preço próprio e o dele vale
    const own=new Map(list(actor.flags?.['quedaco-npcs-de-venda']?.shop?.stock).map(row=>[row.origin,row]));
    return {...plan,kept:plan.ready.filter(row=>own.has(row.uuid)&&(own.get(row.uuid).price!==row.price||own.get(row.uuid).qty!==row.qty)).length};
  }
  /** Cria no compêndio da mesa os itens que só existem nesta cidade e já põe na loja. */
  async createMissing(cityId,entryId){
    this.library.assertGM();const {entry}=this.find(cityId,entryId),actor=this.actor(entry.npcUuid);
    if(!actor)throw Error('Escolha primeiro o NPC deste posto.');
    const {missing}=planShop(entry,this.library.catalog?.items??[]);
    try{
      for(const good of missing){
        const document=await this.library.createTableItem(actor.id,{name:good.name,category:'Consumíveis',price:good.price,volume:1});
        if(good.effect)await document.update?.({'system.description.value':good.effect});
      }
    }finally{await this.library.catalog?.load?.();} // relê mesmo se parar no meio, para não criar repetido
    await this.openShop(cityId,entryId);
    return missing.length;
  }
  shopState(actor){
    const mine=npcFlag(actor)?.shop,other=actor?.flags?.['quedaco-npcs-de-venda']?.shop;
    return {on:Boolean(other?.enabled??mine?.enabled),open:Boolean(other?.public??mine?.public),items:new Set([...list(mine?.stock).map(row=>row.uuid),...list(other?.stock).map(row=>row.origin??row.id)]).size};
  }
  async toggleOpen(actorUuid){
    this.library.assertGM();const actor=this.actor(actorUuid);if(!actor)throw Error('NPC não encontrado.');
    const open=!this.shopState(actor).open;
    // quem já foi configurado no módulo de vendas obedece a ele; nos outros vale a marca do QUEDAÇO
    if(actor.flags?.['quedaco-npcs-de-venda']?.shop)throw Error('Esta loja já foi configurada no módulo de vendas. Abra ou feche por lá.');
    const flag=flagOf(actor);await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,public:open}}});return open;
  }
  liveQuests(city){return this.library.quests.quests().filter(quest=>quest.placeId===city.placeId||quest.source.startsWith(`city:${city.id}:`));}
  questFor(city,entry){return this.library.quests.quests().find(quest=>quest.source===`city:${city.id}:${entry.id}`)??null;}
  async makeQuest(cityId,entryId){
    const {city,entry}=this.find(cityId,entryId);if(this.questFor(city,entry))throw Error('Esta quest já virou missão.');
    const giver=this.actor(entry.npcUuid)??this.actor(city.entries.find(row=>row.id===entry.at)?.npcUuid);
    return this.library.quests.create({name:entry.name,status:'inactive',giver:giver?.name??'',giverUuid:giver?.uuid??'',placeId:city.placeId,location:city.name,description:entry.summary,gmNotes:entry.secret,
      tasks:entry.tasks.map(name=>({name})),rewards:entry.reward?[{name:entry.reward}]:[],source:`city:${city.id}:${entry.id}`});
  }
}

/** Dados lidos do formulário → registro. Campo ausente do formulário mantém o valor. */
export function entryFromForm(form,before={}){
  const next={...before};
  for(const field of ['name','origin','kind','summary','secret','source','at','reward','post'])if(form[field]!==undefined)next[field]=form[field];
  if(form.details!==undefined)next.details=detailsFromText(form.details);
  if(form.rumors!==undefined)next.rumors=lines(form.rumors);
  if(form.tasks!==undefined)next.tasks=lines(form.tasks);
  if(form.goods!==undefined)next.goods=goodsFromText(form.goods);
  if(!text(next.name))throw Error('Dê um nome antes de salvar.');
  return next;
}
