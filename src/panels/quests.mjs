// Telas do registro de missões: lista, missão aberta e editor. A regra mora em ../quests.mjs.
import {QUEST_STATUSES,STATUS_LABELS,QUEST_VISIBILITIES,TASK_STATES,questCounts} from '../quests.mjs';
import {button,cardFigure,chips,e,nameKey,sortByName} from '../library.mjs';

const option=(value,label,selected)=>`<option value="${e(value)}" ${selected?'selected':''}>${e(label)}</option>`;
const MARK={open:'○',done:'✓',failed:'×'};
const TASK_LABEL=Object.fromEntries(TASK_STATES);
/** Imagem da missão; sem uma, a foto atual de quem a deu. A silhueta padrão não conta. */
function figure(lib,quest){
  const real=src=>src&&!/icons\/svg\//.test(src)?src:'';
  const actor=quest.giverUuid?Array.from(lib.game.actors??[]).find(row=>`Actor.${row.id}`===quest.giverUuid):null;
  const own=real(quest.image)||real(actor?.img);if(!own)return '';
  return cardFigure(own,quest.name,'full',[real(actor?.img)].filter(src=>src&&src!==own));
}
const placeName=(lib,quest)=>lib.catalogPlaces.find(place=>place.id===quest.placeId)?.name||quest.location;
const badges=(lib,quest,gm)=>chips([quest.statusLabel,quest.primary?'Principal':'',placeName(lib,quest),quest.giver?`Por ${quest.giver}`:'',
  gm?{gm:'Só a Mestra vê',all:'Jogadores veem',some:`${quest.visibility.users.length} jogador(es) veem`}[quest.visibility.mode]:'']);

function taskList(quest,{gm=false,limit=0}={}){
  if(!quest.tasks.length)return '';
  const rows=limit?quest.tasks.slice(0,limit):quest.tasks;
  return `<ul class="sy-quest-objectives">${rows.map(row=>{
    const mark=gm?`<button type="button" class="sy-quest-mark" data-op="lib-quest-task" data-id="${e(quest.id)}|${e(row.id)}" title="${TASK_LABEL[row.state]}: clique para mudar" aria-label="${e(row.name)}: ${TASK_LABEL[row.state]}. Mudar">${MARK[row.state]}</button>`:`<span>${MARK[row.state]}</span>`;
    return `<li class="${row.state==='done'?'is-complete':row.state==='failed'?'is-failed':''}">${mark}<em>${e(row.name)}</em>${row.hidden?'<small>oculto</small>':''}</li>`;
  }).join('')}${limit&&quest.tasks.length>limit?`<li>+ ${quest.tasks.length-limit} objetivo(s)</li>`:''}</ul>`;
}

function statusPick(quest){
  return `<label class="sy-quest-status">Estado<select name="questStatusQuick" data-id="${e(quest.id)}">${Object.entries(STATUS_LABELS).map(([id,label])=>option(id,label,id===quest.status)).join('')}</select></label>`;
}

function questCard(lib,quest,gm){
  const progress=quest.tasks.length?`${quest.completed} de ${quest.tasks.length} objetivos`:'Sem objetivos';
  const summary=quest.description.length>220?`${quest.description.slice(0,217).trimEnd()}…`:quest.description;
  return `<article class="sy-library-card sy-quest-card" data-search="${e(nameKey([quest.name,quest.description,quest.giver,placeName(lib,quest)].join(' ')))}">${figure(lib,quest)}<div class="sy-library-card-content">${badges(lib,quest,gm)}<h3>${e(quest.name)}</h3>${summary?`<p>${e(summary)}</p>`:''}${taskList(quest,{gm,limit:4})}<small>${e(progress)}${quest.rewards.length?` · ${quest.rewards.length} recompensa(s)`:''}</small><div class="sy-library-share-row">${button('quest-open',quest.id,'Abrir')}${gm?button('quest-edit',quest.id,'Editar'):''}</div></div></article>`;
}

function questDetail(lib,quest,gm){
  const actor=quest.giverUuid&&Array.from(lib.game.actors??[]).find(row=>`Actor.${row.id}`===quest.giverUuid);
  const paragraphs=quest.description.split(/\n+/).filter(Boolean).map(line=>`<p>${e(line)}</p>`).join('');
  const rewards=quest.rewards.length?`<h4>Recompensas</h4><ul class="sy-quest-rewards">${quest.rewards.map(row=>`<li>${e(row.name)}${row.hidden?' <small>oculta</small>':''}</li>`).join('')}</ul>`:'';
  const tools=gm?`<div class="sy-library-share-row">${statusPick(quest)}${button('quest-edit',quest.id,'Editar')}${actor?button('npc-open',actor.id,`Ficha de ${quest.giver}`):''}${button('quest-delete',quest.id,'Apagar','sy-danger')}</div>`:'';
  return `<div class="sy-library-breadcrumb">${button('quest-open','','← Todas as missões')}</div><section class="sy-library-detail sy-quest-detail">${figure(lib,quest)}${badges(lib,quest,gm)}<h3>${e(quest.name)}</h3>${tools}${paragraphs||'<p class="sy-note">Sem descrição.</p>'}${quest.tasks.length?`<h4>Objetivos</h4>${taskList(quest,{gm})}`:''}${rewards}${gm&&quest.gmNotes?`<h4>Notas da Mestra</h4>${quest.gmNotes.split(/\n+/).map(line=>`<p>${e(line)}</p>`).join('')}`:''}</section>`;
}

export function questTaskRow(row={}){
  return `<div class="sy-quest-row" data-quest-row="task" data-row-id="${e(row.id??'')}"><input type="text" name="questTaskName" value="${e(row.name??'')}" placeholder="Objetivo" aria-label="Objetivo"><select name="questTaskState" aria-label="Situação do objetivo">${TASK_STATES.map(([id,label])=>option(id,label,id===(row.state??'open'))).join('')}</select><label><input type="checkbox" name="questTaskHidden" ${row.hidden?'checked':''}> Oculto</label></div>`;
}
export function questRewardRow(row={}){
  return `<div class="sy-quest-row" data-quest-row="reward" data-row-id="${e(row.id??'')}"><input type="text" name="questRewardName" value="${e(row.name??'')}" placeholder="Recompensa" aria-label="Recompensa"><label><input type="checkbox" name="questRewardHidden" ${row.hidden?'checked':''}> Oculta</label></div>`;
}

function questEditor(lib,quest,visibility){
  const npcs=sortByName(lib.allNpcActors()),regions=sortByName(lib.catalogRegions);
  const places=regions.map(region=>{const rows=sortByName(lib.catalogPlaces.filter(place=>place.regionId===region.id));return rows.length?`<optgroup label="${e(region.name)}">${rows.map(place=>option(place.id,place.name,place.id===quest.placeId)).join('')}</optgroup>`:'';}).join('');
  const players=lib.quests.players;
  return `<section class="sy-library-detail sy-quest-editor" data-quest-editor="${e(quest.id??'')}"><h3>${quest.id?'Editar missão':'Nova missão'}</h3>
<label>Nome<input type="text" name="questName" value="${e(quest.name??'')}" placeholder="Nome da missão"></label>
<div class="sy-quest-fields"><label>Estado<select name="questStatus">${Object.entries(STATUS_LABELS).map(([id,label])=>option(id,label,id===(quest.status??'active'))).join('')}</select></label>
<label>Quem deu a missão<input type="text" name="questGiver" list="sy-quest-npcs" value="${e(quest.giver??'')}" placeholder="Escolha um NPC ou escreva"><datalist id="sy-quest-npcs">${npcs.map(actor=>`<option value="${e(actor.name)}"></option>`).join('')}</datalist></label>
<label>Local<select name="questPlace"><option value="">Sem local</option>${places}</select></label>
<label>Local escrito<input type="text" name="questLocation" value="${e(quest.location??'')}" placeholder="Se não estiver na lista"></label></div>
<label><input type="checkbox" name="questPrimary" ${quest.primary?'checked':''}> Missão principal</label>
<label>Imagem<span class="sy-quest-image"><input type="text" name="questImage" value="${e(quest.image??'')}" placeholder="Vazio usa a foto de quem deu a missão"><button type="button" data-op="lib-quest-image" data-id="">Escolher</button></span></label>
<label>Descrição<textarea name="questDescription" rows="6">${e(quest.description??'')}</textarea></label>
<h4>Objetivos</h4><div data-quest-rows="task">${(quest.tasks?.length?quest.tasks:[{}]).map(questTaskRow).join('')}</div><button type="button" data-op="lib-quest-row" data-id="task">+ Objetivo</button>
<h4>Recompensas</h4><div data-quest-rows="reward">${(quest.rewards?.length?quest.rewards:[{}]).map(questRewardRow).join('')}</div><button type="button" data-op="lib-quest-row" data-id="reward">+ Recompensa</button>
<h4>Quem vê</h4><label>Visível para<select name="questVisibility">${QUEST_VISIBILITIES.map(([id,label])=>option(id,label,id===visibility.mode)).join('')}</select></label>
${players.length?`<fieldset class="sy-quest-players" ${visibility.mode==='some'?'':'hidden'}><legend>Jogadores</legend>${players.map(user=>`<label><input type="checkbox" name="questUser" value="${e(user.id)}" ${visibility.users?.includes(user.id)?'checked':''}> ${e(user.name)}</label>`).join('')}</fieldset>`:''}
<p class="sy-note">Rascunho nunca aparece para os jogadores.</p>
<label>Notas da Mestra<textarea name="questGmNotes" rows="3">${e(quest.gmNotes??'')}</textarea></label>
<p class="sy-note">Notas e itens ocultos não aparecem na tela dos jogadores, mas ficam guardados no Diário. Quem entende de programação consegue ler: não escreva aqui o segredo maior da campanha.</p>
<div class="sy-library-share-row">${button('quest-save',quest.id??'','Salvar missão')}${button('quest-cancel','','Cancelar')}</div></section>`;
}

/** Lê o formulário aberto. Puro em relação ao Foundry. */
export function readQuestForm(root,actors=[]){
  const field=name=>root.querySelector(`[name="${name}"]`),value=name=>field(name)?.value??'';
  const giver=value('questGiver').trim(),actor=actors.find(row=>row.name===giver);
  const rows=kind=>Array.from(root.querySelectorAll(`[data-quest-row="${kind}"]`));
  return {
    data:{name:value('questName'),status:value('questStatus'),primary:Boolean(field('questPrimary')?.checked),giver,giverUuid:actor?`Actor.${actor.id}`:'',
      placeId:value('questPlace'),location:value('questLocation'),image:value('questImage').trim(),description:value('questDescription'),gmNotes:value('questGmNotes'),
      tasks:rows('task').map(row=>({id:row.dataset.rowId,name:row.querySelector('[name="questTaskName"]').value,state:row.querySelector('[name="questTaskState"]').value,hidden:row.querySelector('[name="questTaskHidden"]').checked})),
      rewards:rows('reward').map(row=>({id:row.dataset.rowId,name:row.querySelector('[name="questRewardName"]').value,hidden:row.querySelector('[name="questRewardHidden"]').checked}))},
    visibility:{mode:value('questVisibility')||'gm',users:Array.from(root.querySelectorAll('[name="questUser"]:checked')).map(input=>input.value)}
  };
}

export function renderQuests(lib,readonly=false){
  const gm=!readonly&&lib.quests.gm,all=lib.quests.quests(),state=lib.state;
  if(gm&&state.questEditing!==null&&state.questEditing!==undefined){
    const quest=state.questEditing?all.find(row=>row.id===state.questEditing):{};
    if(quest)return questEditor(lib,quest,state.questEditing?lib.quests.visibility(state.questEditing):{mode:'all',users:[]});
    state.questEditing=null;
  }
  const opened=state.questOpen?all.find(row=>row.id===state.questOpen):null;
  if(opened)return questDetail(lib,opened,gm);
  const counts=questCounts(all),statuses=QUEST_STATUSES.filter(([id])=>gm||id!=='inactive');
  if(!statuses.some(([id])=>id===state.questStatus))state.questStatus='all';
  const visible=state.questStatus==='all'?all:all.filter(quest=>quest.status===state.questStatus);
  const foreign=gm?lib.quests.foreign():[];
  const bring=foreign.length?`<aside class="sy-quest-import"><p><strong>${foreign.length} missão(ões) do antigo Forien's Quest Log</strong><br>${foreign.map(row=>e(row.quest.name)).join(' · ')}</p><p class="sy-note">Trazer cria uma cópia aqui, com quem já podia ver. Os Diários antigos ficam como estão.</p>${button('quest-import','','Trazer missões antigas')}</aside>`:'';
  const pick=`<label class="sy-quest-status">Mostrar<select name="questStatusFilter">${statuses.map(([id,label])=>option(id,`${label} (${counts[id]??0})`,id===state.questStatus)).join('')}</select></label>`;
  const cards=visible.map(quest=>questCard(lib,quest,gm)).join('');
  const empty=all.length?'Nenhuma missão com esse estado.':gm?'Nenhuma missão ainda. Use “Nova missão” para começar.':'A Mestra ainda não liberou nenhuma missão.';
  return `<div class="sy-library-share-row sy-quest-bar">${pick}${gm?button('quest-new','','Nova missão'):''}</div>${bring}${all.length?lib.filters([],'Buscar missão por nome, local ou contratante'):''}<div class="sy-library-grid sy-quest-grid">${cards||`<p class="sy-library-deferred">${empty}</p>`}</div>`;
}
