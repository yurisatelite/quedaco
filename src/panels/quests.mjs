// Telas do registro de missões. A disposição segue a do Forien's Quest Log: lista com abas
// de estado, missão aberta em duas colunas e edição no próprio lugar, pelo lápis.
// A regra mora em ../quests.mjs; a escuta dos campos, em ../quest-edit.mjs.
import {STATUS_LABELS,QUEST_VISIBILITIES,TASK_STATES,questCounts} from '../quests.mjs';
import {e,nameKey,sortByName} from '../library.mjs';

/** Ordem das abas. Rascunhos só a Mestra vê. */
const TAB_ICON={available:'fa-clipboard',active:'fa-play',completed:'fa-circle-check',failed:'fa-circle-xmark',inactive:'fa-pen-ruler'};
export const QUEST_TABS=Object.freeze([['available','Disponíveis'],['active','Ativas'],['completed','Concluídas'],['failed','Fracassadas'],['inactive','Rascunhos']]);
const TASK_LABEL=Object.fromEntries(TASK_STATES);
const TASK_ICON={open:'fa-regular fa-square',done:'fa-solid fa-square-check',failed:'fa-solid fa-square-xmark'};
const STATUS_MOVES={
  active:[['completed','fa-circle-check','Marcar como concluída'],['failed','fa-circle-xmark','Marcar como fracassada'],['inactive','fa-pen-ruler','Voltar para rascunho'],['available','fa-clipboard','Marcar como disponível']],
  available:[['active','fa-play','Ativar'],['inactive','fa-pen-ruler','Voltar para rascunho']],
  completed:[['failed','fa-circle-xmark','Marcar como fracassada'],['active','fa-play','Reativar'],['inactive','fa-pen-ruler','Voltar para rascunho']],
  failed:[['completed','fa-circle-check','Marcar como concluída'],['active','fa-play','Reativar'],['inactive','fa-pen-ruler','Voltar para rascunho']],
  inactive:[['active','fa-play','Ativar'],['available','fa-clipboard','Marcar como disponível']]
};

const option=(value,label,selected)=>`<option value="${e(value)}" ${selected?'selected':''}>${e(label)}</option>`;
const real=src=>src&&!/icons\/svg\//.test(src)?src:'';
const icon=(name,style='fa-solid')=>`<i class="${name.startsWith('fa-regular')||name.startsWith('fa-solid')?name:`${style} ${name}`}" aria-hidden="true"></i>`;
const act=(op,id,glyph,label,className='')=>`<button type="button" class="sy-ql-icon ${className}" data-op="lib-quest-${op}" data-id="${e(id)}" title="${e(label)}" aria-label="${e(label)}">${icon(glyph)}</button>`;
const textButton=(op,id,glyph,label)=>`<button type="button" class="sy-ql-button" data-op="lib-quest-${op}" data-id="${e(id)}">${icon(glyph)} ${e(label)}</button>`;
const lines=value=>value.split(/\n+/).filter(Boolean).map(line=>`<p>${e(line)}</p>`).join('');
const placeName=(lib,quest)=>lib.catalogPlaces.find(place=>place.id===quest.placeId)?.name||quest.location;
const giverActor=(lib,quest)=>quest.giverUuid?Array.from(lib.game.actors??[]).find(row=>`Actor.${row.id}`===quest.giverUuid):null;
const seenBy=visibility=>({gm:'Só a Mestra vê',all:'Todos os jogadores veem',some:visibility.users.length===1?'1 jogador vê':`${visibility.users.length} jogadores veem`}[visibility.mode]);
const primaryStar='<i class="fa-solid fa-star sy-ql-star" title="Missão principal" aria-label="Missão principal"></i>';

/** Campo aberto pelo lápis. O rascunho digitado volta igual se a tela for refeita no meio. */
function fieldInput(state,field,value,{label,long=false,list=''}={}){
  const text=state.questDraft?.field===field?state.questDraft.value:value;
  const attributes=`data-quest-field="${e(field)}" aria-label="${e(label)}" placeholder="${e(label)}"`;
  return long?`<textarea name="questField" ${attributes}>${e(text)}</textarea>`:`<input type="text" name="questField" ${attributes} value="${e(text)}"${list?` list="${list}"`:''} autocomplete="off">`;
}
const pencil=(field,label)=>act('field',field,'fa-pen',label);

/** Na lista, só ícones. Na missão aberta há espaço: as duas ações principais levam texto. */
const SHORT={completed:'Concluir',failed:'Fracassar',active:'Ativar',available:'Disponível',inactive:'Rascunho'};
function statusActions(quest,{named=false}={}){
  return `<div class="sy-ql-actions${named?' is-named':''}">${STATUS_MOVES[quest.status].map(([status,glyph,label],index)=>named&&index<2?textButton('state',`${quest.id}|${status}`,glyph,SHORT[status]):act('state',`${quest.id}|${status}`,glyph,label)).join('')}${act('delete',quest.id,'fa-trash','Apagar missão','is-danger')}</div>`;
}

function questRow(lib,quest,gm){
  const picture=real(giverActor(lib,quest)?.img)||real(quest.image),place=placeName(lib,quest);
  const search=nameKey([quest.name,quest.description,quest.giver,place].join(' '));
  return `<li class="sy-ql-row" data-search="${e(search)}"><button type="button" class="sy-ql-open" data-op="lib-quest-open" data-id="${e(quest.id)}" aria-label="Abrir ${e(quest.name)}">
<span class="sy-ql-thumb"${quest.giver?` title="${e(quest.giver)}"`:''}>${picture?`<img src="${e(picture)}" alt="" loading="lazy">`:icon('fa-scroll')}</span>
${quest.primary?primaryStar:''}${gm&&quest.visibility.mode==='gm'?'<i class="fa-solid fa-eye-slash" title="Os jogadores não veem"></i>':''}${gm&&quest.visibility.mode==='some'?`<i class="fa-solid fa-user-shield" title="${e(seenBy(quest.visibility))}"></i>`:''}
<span class="sy-ql-name" title="${e(quest.name)}"><strong>${e(quest.name)}</strong>${place?`<small>${e(place)}</small>`:''}</span>
<span class="sy-ql-count" title="Objetivos feitos">${quest.completed}/${quest.tasks.length}</span></button>${gm?statusActions(quest):''}</li>`;
}

function questList(lib,all,gm){
  const state=lib.state,counts=questCounts(all),tabs=QUEST_TABS.filter(([id])=>gm||id!=='inactive');
  if(!tabs.some(([id])=>id===state.questStatus))state.questStatus='active';
  const visible=all.filter(quest=>quest.status===state.questStatus),label=tabs.find(([id])=>id===state.questStatus)[1];
  const foreign=gm?lib.quests.foreign():[];
  const bring=foreign.length?`<aside class="sy-quest-import"><p><strong>${foreign.length===1?'1 missão':`${foreign.length} missões`} do antigo Forien's Quest Log</strong><br>${foreign.map(row=>e(row.quest.name)).join(' · ')}</p><p class="sy-note">Trazer cria uma cópia aqui, com quem já podia ver. Os Diários antigos ficam como estão.</p>${textButton('import','','fa-download','Trazer missões antigas')}</aside>`:'';
  const empty=all.length?`Nenhuma missão em ${label}.`:gm?'Nenhuma missão ainda. Use “Nova missão” para começar.':'A Mestra ainda não liberou nenhuma missão.';
  return `<div class="sy-ql sy-ql-log"><div class="sy-ql-marks" role="group" aria-label="Estado das missões">${tabs.map(([id,name])=>`<button type="button" data-op="lib-quest-filter" data-id="${id}" aria-current="${id===state.questStatus?'page':'false'}">${icon(TAB_ICON[id])}<span>${name}</span><small>${counts[id]}</small></button>`).join('')}</div>
<div class="sy-ql-body"><div class="sy-ql-head"><h3>Missões ${label.toLowerCase()}</h3>${visible.length>1?`<input name="libraryQuery" type="search" autocomplete="off" placeholder="Buscar missão" aria-label="Buscar missão">`:''}${textButton('tracker','','fa-list-check','Rastreador')}${gm?textButton('new','','fa-plus','Nova missão'):''}</div>${bring}
<ul class="sy-ql-table">${visible.map(quest=>questRow(lib,quest,gm)).join('')||`<li class="sy-ql-empty">${empty}</li>`}</ul>${visible.length>1?'<p class="sy-library-no-results sy-ql-empty" hidden>Nenhuma missão com esse nome.</p>':''}</div></div>`;
}

function giverBox(lib,quest,gm){
  const actor=giverActor(lib,quest),picture=real(actor?.img);
  if(!quest.giver&&!actor)return `<div class="sy-ql-giver${gm?' is-drop" data-quest-drop="giver':''}">${gm?'<span>Arraste aqui o ator que deu a missão</span>':icon('fa-scroll')}</div>`;
  const face=picture?`<img src="${e(picture)}" alt="${e(quest.giver)}">`:icon('fa-user');
  return `<div class="sy-ql-giver"${gm?' data-quest-drop="giver"':''}>${gm&&actor?`<button type="button" class="sy-ql-face" data-op="lib-quest-giver" data-id="${e(quest.id)}" title="Abrir a ficha de ${e(quest.giver)}">${face}</button>`:face}${gm?act('clear',`${quest.id}|giver`,'fa-xmark','Tirar quem deu a missão','sy-ql-corner'):''}</div>`;
}

function rowActions(quest,kind,row){
  const key=`${quest.id}|${kind}|${row.id}`,noun=kind==='task'?'objetivo':'recompensa';
  return `<div class="sy-ql-actions"><span class="sy-ql-icon sy-ql-sort" draggable="true" title="Arraste para mudar a ordem">${icon('fa-sort')}</span>${act('hide',key,row.hidden?'fa-eye-slash':'fa-eye',row.hidden?'Oculto dos jogadores. Mostrar':'Jogadores veem. Ocultar')}${pencil(`${kind}:${row.id}`,`Editar ${noun}`)}${act('row-delete',key,'fa-trash',`Apagar ${noun}`,'is-danger')}</div>`;
}
function box(quest,kind,rows,gm,state,lead){
  const adding=state.questField===`${kind}:new`,label=kind==='task'?'Escreva o objetivo e aperte Enter':'Escreva a recompensa e aperte Enter';
  const body=rows.map(row=>`<li class="sy-ql-line is-${row.state??'reward'}${row.hidden?' is-hidden':''}" data-quest-line="${kind}|${e(row.id)}">${lead(row)}<div class="sy-ql-text"${gm&&row.uuid?` draggable="true" data-drag-item="${e(row.uuid)}"`:''}>${gm&&state.questField===`${kind}:${row.id}`?fieldInput(state,`${kind}:${row.id}`,row.name,{label:'Texto'}):`<p>${e(row.name)}</p>`}</div>${gm?rowActions(quest,kind,row):''}</li>`).join('');
  const drop=gm&&kind==='reward'?'<li class="sy-ql-drop">Arraste itens aqui para usar como recompensa</li>':'';
  const none=!rows.length&&!adding&&!drop?`<li class="sy-ql-empty">${kind==='task'?'Nenhum objetivo.':'Nenhuma recompensa informada.'}</li>`:'';
  return `<ul class="sy-ql-box"${gm&&kind==='reward'?' data-quest-drop="reward"':''}>${body}${gm&&adding?`<li class="sy-ql-line"><div class="sy-ql-text">${fieldInput(state,`${kind}:new`,'',{label})}</div></li>`:''}${none}${drop}</ul>`;
}

function longText(quest,field,label,gm,state,empty){
  if(gm&&state.questField===field)return `<div class="sy-ql-paper is-editing">${fieldInput(state,field,quest[field],{label,long:true})}<small>Salva ao clicar fora. Esc cancela.</small></div>`;
  return `<div class="sy-ql-paper">${lines(quest[field])||`<p class="sy-ql-empty">${empty}</p>`}</div>`;
}

function detailsTab(lib,quest,gm){
  const state=lib.state,place=placeName(lib,quest);
  const name=gm&&state.questField==='name'?fieldInput(state,'name',quest.name,{label:'Nome da missão'}):`<h3>${e(quest.name)}</h3>${gm?pencil('name','Editar nome'):''}`;
  const giver=gm&&state.questField==='giver'?`${fieldInput(state,'giver',quest.giver,{label:'Quem deu a missão',list:'sy-quest-npcs'})}<datalist id="sy-quest-npcs">${sortByName(lib.allNpcActors()).map(actor=>`<option value="${e(actor.name)}"></option>`).join('')}</datalist>`:`<span class="sy-ql-giver-name">${e(quest.giver||(gm?'Sem contratante':''))}</span>${gm?pencil('giver','Editar quem deu a missão'):''}`;
  const allVisible=quest.rewards.every(row=>!row.hidden);
  const task=row=>gm?`<button type="button" class="sy-ql-check" data-op="lib-quest-task" data-id="${e(quest.id)}|${e(row.id)}" title="${TASK_LABEL[row.state]}: clique para mudar" aria-label="${e(row.name)}: ${TASK_LABEL[row.state]}. Mudar">${icon(TASK_ICON[row.state])}</button>`:`<span class="sy-ql-check" title="${TASK_LABEL[row.state]}">${icon(TASK_ICON[row.state])}</span>`;
  const reward=row=>`<span class="sy-ql-check sy-ql-prize">${real(row.image)||row.image?`<img src="${e(row.image)}" alt="" loading="lazy">`:icon('fa-gift')}</span>`;
  return `<div class="sy-ql-top">${giverBox(lib,quest,gm)}<div class="sy-ql-setup"><div class="sy-ql-title">${name}</div><div class="sy-ql-band"><div class="sy-ql-facts"><div>${giver}</div><p>${[quest.statusLabel,place,gm?seenBy(lib.quests.visibility(quest.id)):''].filter(Boolean).map(value=>`<span>${e(value)}</span>`).join('')}</p></div>${quest.image?`<button type="button" class="sy-ql-art" data-op="lib-quest-art" data-id="${e(quest.id)}" title="Ver a imagem"><img src="${e(quest.image)}" alt="Imagem da missão">${icon('fa-eye')}</button>`:''}${gm?statusActions(quest,{named:true}):''}</div></div></div>
<div class="sy-ql-info"><section class="sy-ql-description"><div class="sy-ql-head"><h4>Descrição</h4>${gm&&state.questField!=='description'?textButton('field','description','fa-pen','Editar'):''}</div>${longText(quest,'description','Descrição da missão',gm,state,'Sem descrição.')}</section>
<div class="sy-ql-right"><section><div class="sy-ql-head"><h4>Objetivos</h4>${gm?textButton('field','task:new','fa-plus','Objetivo'):''}</div>${box(quest,'task',quest.tasks,gm,state,task)}</section>
<section><div class="sy-ql-head"><h4>Recompensas</h4>${gm&&quest.rewards.length?textButton('rewards',`${quest.id}|${allVisible?'hide':'show'}`,allVisible?'fa-eye-slash':'fa-eye',allVisible?'Ocultar todas':'Mostrar todas'):''}${gm?textButton('field','reward:new','fa-plus','Recompensa'):''}</div>${box(quest,'reward',quest.rewards,gm,state,reward)}</section></div></div>`;
}

function notesTab(quest,field,title,gm,state,note){
  return `<section class="sy-ql-notes"><div class="sy-ql-head"><h4>${title}</h4>${gm&&state.questField!==field?textButton('field',field,'fa-pen','Editar'):''}</div>${note&&gm?`<p class="sy-note">${note}</p>`:''}${longText(quest,field,title,gm,state,'Nada escrito ainda.')}</section>`;
}

function manageTab(lib,quest){
  const visibility=lib.quests.visibility(quest.id),players=lib.quests.players,regions=sortByName(lib.catalogRegions);
  const places=regions.map(region=>{const rows=sortByName(lib.catalogPlaces.filter(place=>place.regionId===region.id));return rows.length?`<optgroup label="${e(region.name)}">${rows.map(place=>option(place.id,place.name,place.id===quest.placeId)).join('')}</optgroup>`:'';}).join('');
  return `<div class="sy-ql-manage"><section><h4>Configurações da missão</h4>
<label>Quem vê<select name="questVisibility">${QUEST_VISIBILITIES.map(([id,label])=>option(id,label,id===visibility.mode)).join('')}</select></label>
${visibility.mode==='some'?`<fieldset class="sy-ql-players"><legend>Jogadores</legend>${players.map(user=>`<label><input type="checkbox" name="questUser" value="${e(user.id)}" ${visibility.users?.includes(user.id)?'checked':''}> ${e(user.name)}</label>`).join('')||'<small>Nenhum jogador nesta mesa.</small>'}</fieldset>`:''}
${quest.status==='inactive'?'<p class="sy-note">Esta missão é rascunho: ninguém vê até você ativar ou deixar disponível.</p>':''}
<label>Local<select name="questPlace"><option value="">Sem local da lista</option>${places}</select></label>
${quest.placeId?'':`<label>Local escrito<input type="text" name="questLocation" value="${e(quest.location)}" placeholder="Se não estiver na lista"></label>`}</section>
<section><h4>Imagem da missão</h4><div class="sy-ql-splash"><button type="button" class="sy-ql-face${quest.image?'':' is-drop'}" data-op="lib-quest-image" data-id="${e(quest.id)}" title="Escolher imagem">${quest.image?`<img src="${e(quest.image)}" alt="Imagem da missão">`:'<span>Clique para escolher a imagem</span>'}</button>${quest.image?act('clear',`${quest.id}|image`,'fa-xmark','Tirar imagem','sy-ql-corner'):''}</div></section></div>`;
}

function questDetail(lib,quest,gm){
  const state=lib.state,tabs=[['details','Detalhes','fa-scroll'],['notes','Notas dos jogadores','fa-users'],...(gm?[['gm','Notas da Mestra','fa-user-secret'],['manage','Configurações','fa-gear']]:[])];
  if(!tabs.some(([id])=>id===state.questTab))state.questTab='details';
  const body=state.questTab==='notes'?notesTab(quest,'playerNotes','Notas dos jogadores',gm,state,'Quem vê a missão lê este texto.')
    :state.questTab==='gm'?notesTab(quest,'gmNotes','Notas da Mestra',gm,state,'Não aparece para os jogadores, mas fica guardado no Diário. Quem entende de programação consegue ler: não escreva aqui o segredo maior da campanha.')
    :state.questTab==='manage'?manageTab(lib,quest):detailsTab(lib,quest,gm);
  const marks=gm?`${act('primary',quest.id,quest.primary?'fa-solid fa-star':'fa-regular fa-star',quest.primary?'É a missão principal. Desmarcar':'Marcar como missão principal','sy-ql-star')}${quest.visibility.mode==='gm'?act('tab','manage','fa-eye-slash','Os jogadores não veem. Abrir Configurações'):''}`:quest.primary?primaryStar:'';
  return `<div class="sy-ql sy-ql-quest" data-quest-id="${e(quest.id)}"><div class="sy-ql-tabs"><button type="button" class="sy-ql-back" data-op="lib-quest-open" data-id="" aria-label="Voltar para as missões">${icon('fa-arrow-left')}<span>Missões</span></button>${tabs.map(([id,label,glyph])=>`<button type="button" data-op="lib-quest-tab" data-id="${id}" aria-current="${id===state.questTab?'page':'false'}">${icon(glyph)}<span>${label}</span></button>`).join('')}${marks}</div><div class="sy-ql-page">${body}</div></div>`;
}

export function renderQuests(lib,readonly=false){
  const gm=!readonly&&lib.quests.gm,all=lib.quests.quests(),opened=lib.state.questOpen?all.find(row=>row.id===lib.state.questOpen):null;
  return opened?questDetail(lib,opened,gm):questList(lib,all,gm);
}

/** Rastreador: só as missões ativas e os objetivos, para ficar sobre o mapa. */
export function questTrackerHTML(quests,{gm=false,onlyPrimary=false}={}){
  const rows=quests.filter(quest=>quest.status==='active'&&(!onlyPrimary||quest.primary));
  if(!rows.length)return `<p class="sy-qt-none">${onlyPrimary?'Nenhuma missão principal ativa.':'Nenhuma missão ativa.'}</p>`;
  return rows.map(quest=>`<section><div class="sy-qt-title"><button type="button" data-track-open="${e(quest.id)}">${e(quest.name)}</button>${quest.primary?primaryStar:''}${gm&&quest.visibility.mode==='gm'?'<i class="fa-solid fa-eye-slash" title="Os jogadores não veem"></i>':''}</div>${quest.tasks.length?`<ul>${quest.tasks.map(row=>{const text=`${icon(TASK_ICON[row.state])}<span>${e(row.name)}</span>`;return `<li class="is-${row.state}${row.hidden?' is-hidden':''}">${gm?`<button type="button" data-track-task="${e(quest.id)}|${e(row.id)}" title="${TASK_LABEL[row.state]}: clique para mudar">${text}</button>`:text}</li>`;}).join('')}</ul>`:''}</section>`).join('');
}
