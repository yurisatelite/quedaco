// Tela das cidades. Só desenha; quem grava é CityBook (src/cities.mjs).
import {e,button,iconButton,npcRoleChip,sortByName} from '../library.mjs';
import {adoptNpcFlag,npcFlag,NPC_ROLES} from '../npcs.mjs';
import {precoFormatado,normalize} from '../rules.mjs';
import {CITY_GROUPS,CITY_INFO,CITY_ORIGINS,CITY_SEEDS,cityNpcs,detailsToText,entryFromForm,goodsToText,planShop,suggestNpcs} from '../cities.mjs';

const flagOf=actor=>npcFlag(actor)??adoptNpcFlag(actor);
const prose=value=>String(value??'').split(/\n+/).filter(Boolean).map(line=>`<p>${e(line)}</p>`).join('');
const origin=entry=>`<span class="sy-city-origin is-${e(entry.origin)}" title="${e(entry.source||CITY_ORIGINS[entry.origin])}">${e(CITY_ORIGINS[entry.origin])}</span>`;
const icon=name=>`<i class="fa-solid ${name}" aria-hidden="true"></i>`;
const face=actor=>`<img src="${e(actor.img||'icons/svg/mystery-man.svg')}" alt="" loading="lazy">`;
const ref=(city,entry)=>`${city.id}|${entry.id}`;
const block=(title,body,extra='')=>body?`<section class="sy-city-block ${extra}"><h3>${e(title)}</h3>${body}</section>`:'';

function rowLine(book,city,entry){
  if(entry.group==='taverns'||entry.group==='shops'){const actor=book.actor(entry.npcUuid);return actor?`${actor.name}${entry.kind?` · ${entry.kind}`:''}`:`${entry.kind||'Venda'} · sem NPC`;}
  if(entry.group==='quests')return book.questFor(city,entry)?.statusLabel??(city.entries.find(row=>row.id===entry.at)?.name??entry.kind);
  return entry.kind||(entry.origin==='vazio'?'Vazio':entry.summary);
}
const row=(op,id,name,line,search,lead='')=>`<li data-city-row="${e(normalize(search))}"><button data-op="lib-city-${op}" data-id="${e(id)}">${lead}<span><strong>${e(name)}</strong><small>${e(line)}</small></span></button></li>`;
const box=(title,ico,count,body,add='')=>`<section class="sy-city-box"><div class="sy-city-box-head"><h3>${icon(ico)}${e(title)}</h3><small>${count}</small>${add}</div>${body}</section>`;
const addButton=(city,group,label)=>`<button class="sy-city-add" data-op="lib-city-new" data-id="${e(`${city.id}|${group}`)}" title="Adicionar ${e(label)}" aria-label="Adicionar ${e(label)}">${icon('fa-plus')}</button>`;

function npcOptions(city,actors,selected=''){
  const place=new Map([[city.placeId,`de ${city.name}`]]);
  const groups=[[],[]];for(const actor of sortByName(actors))groups[flagOf(actor).placeId===city.placeId?0:1].push(actor);
  const options=rows=>rows.map(actor=>`<option value="${e(actor.uuid)}" ${actor.uuid===selected?'selected':''}>${e(actor.name)} · ${e(NPC_ROLES[flagOf(actor).role]??'NPC')}</option>`).join('');
  return `<option value="">Escolher do banco…</option>${groups[0].length?`<optgroup label="Já ${e(place.get(city.placeId))}">${options(groups[0])}</optgroup>`:''}<optgroup label="Todos os outros">${options(groups[1])}</optgroup>`;
}

function board(lib,city){
  const book=lib.cities,actors=lib.allNpcActors(),npcs=sortByName(cityNpcs(city,actors));
  const boxes=CITY_GROUPS.map(([group,title,ico,label])=>{
    const entries=city.entries.filter(entry=>entry.group===group);
    const rows=entries.map(entry=>row('open',ref(city,entry),entry.name,rowLine(book,city,entry),[entry.name,entry.kind,entry.summary,entry.secret,entry.rumors.join(' '),entry.goods.map(good=>good.name).join(' '),detailsToText(entry.details)].join(' '))).join('');
    return [group,box(title,ico,entries.length,rows?`<ul>${rows}</ul>`:'<p class="sy-city-none">Nada aqui ainda.</p>',addButton(city,group,label))];
  });
  // missões vivas da mesa neste lugar que não nasceram desta tela
  const extra=book.liveQuests(city).filter(quest=>!quest.source.startsWith('city:'));
  const people=npcs.map(actor=>row('npc',`${city.id}|${actor.uuid}`,actor.name,NPC_ROLES[flagOf(actor).role]??'NPC',`${actor.name} ${NPC_ROLES[flagOf(actor).role]??''} ${flagOf(actor).note??''}`,face(actor))).join('');
  const npcBox=box('NPCs','fa-masks-theater',npcs.length,`${people?`<ul class="sy-city-people">${people}</ul>`:'<p class="sy-city-none">Ninguém do banco está marcado nesta cidade.</p>'}<div class="sy-city-pick"><select name="cityNpcPick" aria-label="NPC do banco">${npcOptions(city,actors.filter(actor=>flagOf(actor).placeId!==city.placeId))}</select>${button('city-npc-bring',city.id,'Trazer para cá')}</div>`);
  const map=Object.fromEntries(boxes);
  const empty=city.entries.filter(entry=>entry.post&&!book.actor(entry.npcUuid)).length;
  return `<div class="sy-city-tools"><label class="sy-city-search">${icon('fa-magnifying-glass')}<input type="search" name="cityQuery" value="${e(lib.state.city.query??'')}" placeholder="Buscar em ${e(city.name)}" aria-label="Buscar em ${e(city.name)}"></label>${empty?iconButton('city-fill',city.id,'fa-user-check',`Preencher ${empty} ${empty===1?'posto vazio':'postos vazios'} com o banco`):''}</div>
<div class="sy-city-board">${map.organizations}${npcBox}${map.shops}${map.customs}${map.taverns}${map.quests}${map.places}</div><p class="sy-city-none" data-city-nothing hidden>Nada em ${e(city.name)} com esse nome.</p>
${extra.length?block('Missões da mesa neste lugar',`<ul class="sy-city-links">${extra.map(quest=>`<li>${button('quest-open',quest.id,`${quest.name} · ${quest.statusLabel}`)}</li>`).join('')}</ul>`):''}`;
}

function postPanel(lib,city,entry){
  if(!entry.post)return '';
  const book=lib.cities,actors=lib.allNpcActors(),actor=book.actor(entry.npcUuid);
  const pick=`<div class="sy-city-pick"><select name="cityPostPick" aria-label="${e(entry.post)}">${npcOptions(city,actors,entry.npcUuid)}</select>${button('city-post',ref(city,entry),actor?'Trocar':'Usar este')}</div>`;
  if(!actor){
    const tips=suggestNpcs(city,entry,actors);
    return block(entry.post,`${tips.length?`<p>Do seu banco, combinam com este posto:</p><ul class="sy-city-people">${tips.map(tip=>row('post-use',`${ref(city,entry)}|${tip.uuid}`,tip.name,NPC_ROLES[flagOf(tip).role]??'NPC','',face(tip))).join('')}</ul>`:'<p>Nenhum NPC da região combina sozinho. Escolha na lista.</p>'}${pick}`,'is-side');
  }
  const flag=flagOf(actor),shop=book.shopState(actor),plan=planShop(entry,lib.catalog?.items??[]);
  const selling=entry.goods.length?`<p class="sy-city-shop-state">${shop.on?`${shop.open?'Loja aberta aos jogadores':'Loja fechada para os jogadores'} · ${shop.items} ${shop.items===1?'item':'itens'}`:'Ainda não está vendendo.'}</p>
<div class="sy-city-actions">${plan.ready.length?button('city-shop',ref(city,entry),shop.on?'Atualizar preços e estoque':`Pôr para vender · ${plan.ready.length}`):''}${plan.missing.length?button('city-missing',ref(city,entry),`Criar ${plan.missing.length} ${plan.missing.length===1?'item que falta':'itens que faltam'}`):''}${shop.on?button('city-shop-open',`${ref(city,entry)}|${actor.uuid}`,'Ver loja'):''}${shop.on?button('city-shop-toggle',`${ref(city,entry)}|${actor.uuid}`,shop.open?'Fechar aos jogadores':'Abrir aos jogadores'):''}</div>
${plan.missing.length?`<p class="sy-city-hint">Sem item no compêndio: ${e(plan.missing.map(good=>good.name).join(', '))}.</p>`:''}`:'';
  return block(entry.post,`<div class="sy-city-person">${face(actor)}<div><strong>${e(actor.name)}</strong>${npcRoleChip(flag.role)}<p>${e(flag.note||'')}</p></div></div><div class="sy-city-actions">${button('npc-open',actor.id,'Abrir ficha')}</div>${selling}<details class="sy-city-more"><summary>Trocar NPC</summary>${pick}</details>`,'is-side');
}

function goodsTable(entry){
  if(!entry.goods.length)return '';
  const tavern=entry.group==='taverns';
  return block(tavern?'Cardápio':'Mercadorias',`<table class="sy-city-goods"><thead><tr><th>Item</th><th>Preço</th><th>${tavern?'Efeito':'Para que serve'}</th></tr></thead><tbody>${entry.goods.map(good=>`<tr><td>${e(good.name)}${good.service?'<small>serviço</small>':good.qty===null?'':`<small>${good.qty} em estoque</small>`}</td><td>${e(precoFormatado(good.price))}</td><td>${e(good.effect)}</td></tr>`).join('')}</tbody></table>`);
}

function detail(lib,city,entry){
  const book=lib.cities,actors=lib.allNpcActors(),group=CITY_GROUPS.find(([id])=>id===entry.group);
  const quests=city.entries.filter(rowEntry=>rowEntry.group==='quests'&&rowEntry.at===entry.id);
  const mission=entry.group==='quests'?book.questFor(city,entry):null,at=city.entries.find(rowEntry=>rowEntry.id===entry.at);
  const guests=entry.guests.map(uuid=>book.actor(uuid)).filter(Boolean);
  const hasGuests=['taverns','places','organizations'].includes(entry.group);
  const main=[
    entry.summary?`<div class="sy-city-lead">${prose(entry.summary)}</div>`:`<p class="sy-city-none">Sem descrição. Use Editar para preencher.</p>`,
    entry.details.length?`<dl class="sy-city-details">${entry.details.map(([label,value])=>`<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>`:'',
    goodsTable(entry),
    entry.tasks.length?block('Passos',`<ol>${entry.tasks.map(task=>`<li>${e(task)}</li>`).join('')}</ol>`):'',
    entry.reward?block('Recompensa',prose(entry.reward)):'',
    entry.rumors.length?block('Boatos',`<ul class="sy-city-rumors">${entry.rumors.map((rumor,index)=>`<li><span>${e(rumor)}</span><button data-op="lib-city-chat" data-id="${e(`${ref(city,entry)}|${index}`)}" title="Mandar no chat" aria-label="Mandar este boato no chat">${icon('fa-comment')}</button></li>`).join('')}</ul>`):'',
    entry.secret?block('Só para você',prose(entry.secret),'is-secret'):''
  ].join('');
  const side=[
    postPanel(lib,city,entry),
    entry.group==='quests'?block('Missão',mission?`<p>${e(mission.statusLabel)}</p>${button('quest-open',mission.id,'Abrir missão')}`:`<p>Ainda é só uma ideia.</p>${button('city-quest',ref(city,entry),'Virar missão')}`,'is-side'):'',
    at?block('Onde começa',`<ul class="sy-city-links">${row('open',ref(city,at),at.name,at.kind,'')}</ul>`,'is-side'):'',
    quests.length?block('Quests daqui',`<ul class="sy-city-links">${quests.map(quest=>row('open',ref(city,quest),quest.name,book.questFor(city,quest)?.statusLabel??'Ainda é ideia','')).join('')}</ul>`,'is-side'):'',
    hasGuests?block(entry.group==='taverns'?'Quem está aqui':'NPCs ligados',`${guests.length?`<ul class="sy-city-people">${guests.map(actor=>`<li><button data-op="lib-city-npc" data-id="${e(`${city.id}|${actor.uuid}`)}">${face(actor)}<span><strong>${e(actor.name)}</strong><small>${e(NPC_ROLES[flagOf(actor).role]??'NPC')}</small></span></button><button class="sy-city-x" data-op="lib-city-guest-remove" data-id="${e(`${ref(city,entry)}|${actor.uuid}`)}" title="Tirar daqui" aria-label="Tirar ${e(actor.name)} daqui">${icon('fa-xmark')}</button></li>`).join('')}</ul>`:'<p class="sy-city-none">Ninguém ainda.</p>'}<div class="sy-city-pick"><select name="cityGuestPick" aria-label="NPC do banco">${npcOptions(city,actors.filter(actor=>!entry.guests.includes(actor.uuid)&&actor.uuid!==entry.npcUuid))}</select>${button('city-guest',ref(city,entry),'Adicionar')}</div>`,'is-side'):''
  ].join('');
  return `<div class="sy-city-title"><div><small>${icon(group[2])}${e(entry.kind||group[1])}</small><h2>${e(entry.name)}</h2>${origin(entry)}${entry.source?`<span class="sy-city-source">${e(entry.source)}</span>`:''}</div><div class="sy-city-actions">${iconButton('city-chat',ref(city,entry),'fa-comment','Mandar no chat')}${iconButton('city-edit',ref(city,entry),'fa-pencil','Editar')}</div></div>
<div class="sy-city-detail ${side?'':'is-single'}"><div>${main}</div>${side?`<div>${side}</div>`:''}</div>`;
}

function npcDetail(lib,city,actor){
  const flag=flagOf(actor),org=lib.catalogOrganizations.find(rowOrg=>rowOrg.id===flag.organizationId),quests=lib.quests.quests().filter(quest=>quest.giverUuid===actor.uuid);
  const spots=city.entries.filter(entry=>entry.npcUuid===actor.uuid||entry.guests.includes(actor.uuid));
  return `<div class="sy-city-title"><div class="sy-city-person">${face(actor)}<div><h2>${e(actor.name)}</h2>${npcRoleChip(flag.role)}</div></div><div class="sy-city-actions">${button('npc-open',actor.id,'Abrir ficha')}</div></div>
<div class="sy-city-detail is-single"><div>${flag.note?`<div class="sy-city-lead">${prose(flag.note)}</div>`:'<p class="sy-city-none">Sem nota no banco. Abra a ficha para ver a biografia.</p>'}
${org?block('Organização',`<p>${e(org.name)}</p>`):''}
${spots.length?block('Onde aparece',`<ul class="sy-city-links">${spots.map(entry=>row('open',ref(city,entry),entry.name,entry.npcUuid===actor.uuid?entry.post||entry.kind:entry.kind,'')).join('')}</ul>`):''}
${quests.length?block('Missões que oferece',`<ul class="sy-city-links">${quests.map(quest=>`<li>${button('quest-open',quest.id,`${quest.name} · ${quest.statusLabel}`)}</li>`).join('')}</ul>`):''}</div></div>`;
}

const area=(name,label,value,hint='',rows=4)=>`<label>${e(label)}<textarea name="city-${name}" rows="${rows}">${e(value)}</textarea>${hint?`<small>${e(hint)}</small>`:''}</label>`;
const input=(name,label,value)=>`<label>${e(label)}<input type="text" name="city-${name}" value="${e(value)}"></label>`;

function editor(city,entry,isNew,form={}){
  const val=(name,fallback)=>form[name]??fallback;
  const sells=['taverns','shops'].includes(entry.group),places=city.entries.filter(rowEntry=>['taverns','shops','places','organizations'].includes(rowEntry.group));
  return `<div class="sy-city-title"><h2>${isNew?'Novo registro':`Editar ${e(entry.name)}`}</h2></div><section class="sy-city-form" data-city-form>
${input('name','Nome',val('name',isNew?'':entry.name))}${input('kind','Tipo ou função',val('kind',entry.kind))}
<label>Origem<select name="city-origin">${Object.entries(CITY_ORIGINS).map(([id,label])=>`<option value="${id}" ${val('origin',entry.origin)===id?'selected':''}>${e(label)}</option>`).join('')}</select></label>${input('source','Fonte ou página',val('source',entry.source))}
${sells?input('post','Posto do NPC',val('post',entry.post)):''}
${entry.group==='quests'?`<label>Onde começa<select name="city-at"><option value="">Sem lugar</option>${places.map(place=>`<option value="${e(place.id)}" ${place.id===val('at',entry.at)?'selected':''}>${e(place.name)}</option>`).join('')}</select></label>${input('reward','Recompensa',val('reward',entry.reward))}`:''}
<div class="is-wide">${area('summary','Descrição',val('summary',entry.summary),'É o que vai no chat.',5)}</div>
<div class="is-wide">${area('secret','Só para você',val('secret',entry.secret),'Nunca vai no chat.',4)}</div>
<div class="is-wide">${area('details','Detalhes',val('details',detailsToText(entry.details)),'Um por linha, no formato Rótulo: texto.')}</div>
${sells?`<div class="is-wide">${area('goods',entry.group==='taverns'?'Cardápio':'Mercadorias',val('goods',goodsToText(entry.goods)),'Um por linha: Nome | preço em T$ | quantidade | efeito | serviço. Quantidade vazia é sem limite.',10)}</div>`:''}
${entry.group==='quests'?`<div class="is-wide">${area('tasks','Passos',val('tasks',entry.tasks.join('\n')),'Um por linha.')}</div>`:''}
<div class="is-wide">${area('rumors','Boatos',val('rumors',entry.rumors.join('\n')),'Um por linha.')}</div>
<div class="sy-city-actions is-wide">${button('city-save',ref(city,entry),'Salvar','sy-city-primary')}${button('city-cancel',ref(city,entry),'Cancelar')}${isNew?'':button('city-delete',ref(city,entry),'Apagar','sy-city-danger')}</div></section>`;
}
const infoEditor=(city,form={})=>`<div class="sy-city-title"><h2>Editar ${e(city.name)}</h2></div><section class="sy-city-form" data-city-form>${CITY_INFO.map(([id,label])=>`<div class="is-wide">${area(id,label,form[id]??city.info[id]??'','',id==='arrival'?5:3)}</div>`).join('')}<div class="sy-city-actions is-wide">${button('city-info-save',city.id,'Salvar','sy-city-primary')}${button('city-cancel',city.id,'Cancelar')}</div></section>`;

export function renderCities(lib){
  const state=lib.state.city,city=lib.cities.city(state.id),wrap=body=>`<main class="sy-library sy-city">${body}</main>`;
  const back=`<button class="sy-city-back" data-op="lib-city-home" data-id="${e(city.id)}">${icon('fa-arrow-left')}${e(city.name)}</button>`;
  if(state.editInfo)return wrap(back+infoEditor(city,state.form));
  if(state.draft)return wrap(back+editor(city,state.draft,true,state.form));
  const entry=state.entry?city.entries.find(rowEntry=>rowEntry.id===state.entry):null;
  if(entry)return wrap(back+(state.edit?editor(city,entry,false,state.form):detail(lib,city,entry)));
  const actor=state.npc?lib.cities.actor(state.npc):null;
  if(actor)return wrap(back+npcDetail(lib,city,actor));
  const region=lib.catalogRegions.find(rowRegion=>rowRegion.id===city.regionId)?.name??'';
  const others=Object.values(CITY_SEEDS).length>1?`<div class="sy-city-tabs">${Object.values(CITY_SEEDS).map(seed=>`<button data-op="lib-city-home" data-id="${e(seed.id)}" aria-current="${seed.id===city.id?'page':'false'}">${e(seed.name)}</button>`).join('')}</div>`:'';
  return wrap(`${others}<div class="sy-city-hero"><div class="sy-city-title"><div><small>${e([city.subtitle,region].filter(Boolean).join(' · '))}</small><h2>${e(city.name)}</h2></div><div class="sy-city-actions">${iconButton('city-chat',city.id,'fa-comment','Mandar chegada no chat')}${iconButton('city-info',city.id,'fa-pencil','Editar')}</div></div>
<blockquote>${prose(city.info.arrival)}</blockquote></div>
<dl class="sy-city-facts">${CITY_INFO.slice(1).filter(([id])=>city.info[id]).map(([id,label])=>`<div><dt>${e(label)}</dt><dd>${e(city.info[id])}</dd></div>`).join('')}</dl>${board(lib,city)}`);
}

/** Texto que vai aos jogadores: nunca inclui segredo. */
export function cityChatHtml(city,entry=null,rumorIndex=null){
  if(!entry)return `<h3>${e(city.name)}</h3>${prose(city.info.arrival)}`;
  if(rumorIndex!==null)return `<p><em>${e(entry.rumors[rumorIndex]??'')}</em></p>`;
  return `<h3>${e(entry.name)}</h3>${prose(entry.summary)}${entry.goods.length?`<ul>${entry.goods.map(good=>`<li><strong>${e(good.name)}</strong>, ${e(precoFormatado(good.price))}</li>`).join('')}</ul>`:''}`;
}

export function filterCity(root){
  const input=root.querySelector('[name="cityQuery"]');if(!input)return;
  const query=normalize(input.value);let shown=0;
  for(const item of root.querySelectorAll('.sy-city-board [data-city-row]')){item.hidden=Boolean(query)&&!item.dataset.cityRow.includes(query);if(!item.hidden)shown++;}
  for(const section of root.querySelectorAll('.sy-city-board .sy-city-box'))section.hidden=Boolean(query)&&!section.querySelector('[data-city-row]:not([hidden])');
  const nothing=root.querySelector('[data-city-nothing]');if(nothing)nothing.hidden=!query||shown>0;
}
/** O que o clique precisa levar: formulário aberto e a escolha feita na caixa ao lado do botão. */
export function readCityData(buttonEl){
  const data={},form=buttonEl.closest('[data-city-form]');
  for(const field of form?.querySelectorAll('[name^="city-"]')??[])data[field.name.slice(5)]=field.value;
  data.pick=buttonEl.closest('.sy-city-pick')?.querySelector('select')?.value??'';
  return data;
}
/** Ações `lib-city-*`. */
// Qual tela da cidade está aberta: quando muda, a rolagem volta ao topo.
export const cityScreen=state=>JSON.stringify([state?.id,state?.entry,state?.npc,Boolean(state?.edit),Boolean(state?.editInfo),Boolean(state?.draft)]);
export async function cityAction(lib,op,id,data={}){
  lib.assertGM();const book=lib.cities,state=lib.state.city,[cityId,entryId='',extra='']=String(id??'').split('|');
  const say=message=>globalThis.ui?.notifications?.info?.(message);
  const show=(change={})=>{lib.state.city={id:cityId||state.id,query:state.query??'',...change};};
  switch(op.slice(9)){
    case 'home':show();break;
    case 'open':show({entry:entryId});break;
    case 'npc':show({npc:entryId});break;
    case 'edit':show({entry:entryId,edit:true});break;
    case 'info':show({editInfo:true});break;
    case 'cancel':show(entryId&&!state.draft?{entry:entryId}:{});break;
    case 'new':show({draft:{...entryDraft(entryId)}});break;
    case 'save':{
      state.form={...data};
      const saved=await book.saveEntry(cityId,entryFromForm(data,state.draft??book.find(cityId,entryId).entry));show({entry:saved.id});break;
    }
    case 'info-save':state.form={...data};await book.saveInfo(cityId,Object.fromEntries(CITY_INFO.map(([field])=>[field,String(data[field]??'').trim()])));show();break;
    case 'delete':{
      const {entry}=book.find(cityId,entryId),Dialog=globalThis.foundry?.applications?.api?.DialogV2;if(!Dialog?.confirm)throw Error('Não foi possível pedir a confirmação.');
      if(await Dialog.confirm({window:{title:'Apagar da cidade'},content:`<p>Apagar <strong>${e(entry.name)}</strong> da cidade? As fichas dos NPCs ficam como estão.</p>`})){await book.removeEntry(cityId,entryId);show();}break;
    }
    case 'fill':{const count=await book.fillPosts(cityId);say(count?`${count} ${count===1?'posto preenchido':'postos preenchidos'} com o banco. Nenhuma ficha mudou.`:'Nenhum NPC da região combinou. Escolha à mão em cada venda.');break;}
    case 'post':case 'post-use':{const uuid=op.endsWith('-use')?extra:data.pick;if(!book.actor(uuid))throw Error('Escolha um NPC na lista.');await book.patch(cityId,entryId,{npcUuid:uuid});break;}
    case 'guest':{if(!book.actor(data.pick))throw Error('Escolha um NPC na lista.');await book.patch(cityId,entryId,{guests:[...book.find(cityId,entryId).entry.guests,data.pick]});break;}
    case 'guest-remove':await book.patch(cityId,entryId,{guests:book.find(cityId,entryId).entry.guests.filter(uuid=>uuid!==extra)});break;
    case 'npc-bring':{
      const actor=book.actor(data.pick),city=book.city(cityId);if(!actor)throw Error('Escolha um NPC na lista.');
      await actor.update({'flags.quedaco.npc':{...flagOf(actor),regionId:city.regionId,placeId:city.placeId}});say(`${actor.name} agora está em ${city.name}.`);break;
    }
    case 'shop':{const plan=await book.openShop(cityId,entryId);say(plan.kept?`${plan.kept} ${plan.kept===1?'item já tinha':'itens já tinham'} preço ou estoque próprio no módulo de vendas e não mudaram. Ajuste por lá.`:`${plan.ready.length} ${plan.ready.length===1?'item':'itens'} à venda com o preço da cidade.`);break;}
    case 'missing':{const count=await book.createMissing(cityId,entryId);say(`${count} ${count===1?'item criado':'itens criados'} no compêndio da mesa.`);break;}
    case 'shop-open':{const api=lib.game.modules?.get?.('quedaco-npcs-de-venda');if(!api?.active||!api.api?.open)throw Error('Ative o módulo NPCs de venda para abrir a loja.');await api.api.open(book.actor(extra));break;}
    case 'shop-toggle':say(await book.toggleOpen(extra)?'Loja aberta aos jogadores.':'Loja fechada para os jogadores.');break;
    case 'quest':{await book.makeQuest(cityId,entryId);say('Missão criada como rascunho. Os jogadores ainda não veem.');break;}
    case 'chat':{const city=book.city(cityId),entry=entryId?book.find(cityId,entryId).entry:null;await globalThis.ChatMessage.create({content:cityChatHtml(city,entry,extra===''?null:Number(extra))});say('Mandado no chat.');break;}
    default:throw Error('Ação de cidade desconhecida.');
  }
}
function entryDraft(group){
  return {id:'',group,name:'',origin:'campanha',source:'',kind:'',summary:'',secret:'',details:[],rumors:[],goods:[],post:group==='taverns'?'Taverneiro':group==='shops'?'Quem vende':'',roles:['merchant'],hints:[],npcUuid:'',guests:[],at:'',reward:'',tasks:[]};
}
