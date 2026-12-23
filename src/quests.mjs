// Registro de missões do próprio QUEDAÇO (substitui a integração com o Forien's Quest Log).
// Cada missão é um Diário nativo com os dados em `flags.quedaco.quest`; quem pode vê-la é a
// permissão do próprio Diário. Sem isto, o Diário continua legível no Foundry.
import {MODULE_ID} from './adapter.mjs';

export const QUEST_FLAG='quest';
export const QUEST_FOLDER='QUEDAÇO · Missões';
const FORIEN_FLAG='forien-quest-log';

export const QUEST_STATUSES=Object.freeze([
  ['all','Todas'],['active','Ativas'],['available','Disponíveis'],['completed','Concluídas'],['failed','Fracassadas'],['inactive','Rascunhos']
]);
export const QUEST_VISIBILITIES=Object.freeze([['gm','Só a Mestra'],['all','Todos os jogadores'],['some','Jogadores escolhidos']]);
export const TASK_STATES=Object.freeze([['open','Em aberto'],['done','Feito'],['failed','Falhou']]);
/** Uma missão só: "Ativa", não "Ativas". */
export const STATUS_LABELS=Object.freeze({active:'Ativa',available:'Disponível',completed:'Concluída',failed:'Fracassada',inactive:'Rascunho'});
const STATUS_ORDER=Object.keys(STATUS_LABELS);
const OBSERVER=2,NONE=0;
const ROW_KEYS={task:'tasks',reward:'rewards'};
const EDITABLE_FIELDS=['name','giver','placeId','location','image','description','playerNotes','gmNotes','primary'];

const list=value=>Array.isArray(value)?value:[];
const text=value=>String(value??'').trim();
const newId=()=>globalThis.foundry?.utils?.randomID?.()??Math.random().toString(36).slice(2,12);

/** HTML do editor antigo vira texto simples, com parágrafos preservados. */
export function plainQuestText(value){
  return String(value??'')
    .replace(/<\s*br\s*\/?\s*>/gi,'\n').replace(/<\s*\/\s*(p|div|li|h[1-6])\s*>/gi,'\n').replace(/<[^>]*>/g,'')
    .replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#(?:39|x27);/gi,"'").replace(/&amp;/gi,'&')
    .replace(/[ \t]+/g,' ').replace(/ ?\n ?/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}

export function normalizeQuest(value={}){
  const taskStates=new Set(TASK_STATES.map(([id])=>id));
  return {
    name:text(value.name)||'Missão sem nome',
    status:STATUS_LABELS[value.status]?value.status:'inactive',
    primary:Boolean(value.primary),
    giver:text(value.giver),giverUuid:text(value.giverUuid),
    placeId:text(value.placeId),location:text(value.location),
    image:text(value.image),
    description:String(value.description??'').trim(),
    gmNotes:String(value.gmNotes??'').trim(),
    playerNotes:String(value.playerNotes??'').trim(),
    tasks:list(value.tasks).filter(row=>text(row?.name)).map(row=>({id:text(row.id)||newId(),name:text(row.name),state:taskStates.has(row.state)?row.state:'open',hidden:Boolean(row.hidden)})),
    rewards:list(value.rewards).filter(row=>text(row?.name)).map(row=>({id:text(row.id)||newId(),name:text(row.name),image:text(row.image),uuid:text(row.uuid),hidden:Boolean(row.hidden)})),
    source:text(value.source)
  };
}

/** Quem enxerga, lido da permissão do Diário. A Mestra fica fora: ela é dona e não é jogador. */
export function questVisibility(ownership={}){
  if(Number(ownership?.default)>=OBSERVER)return {mode:'all',users:[]};
  const gms=new Set(Array.from(globalThis.game?.users??[]).filter(user=>user.isGM).map(user=>user.id));
  const users=Object.entries(ownership??{}).filter(([id,level])=>id!=='default'&&!gms.has(id)&&Number(level)>=OBSERVER).map(([id])=>id);
  return users.length?{mode:'some',users}:{mode:'gm',users:[]};
}

/** Permissão a gravar. Jogador que sai da lista recebe 0 de propósito: só omitir a chave não
 *  tira o acesso, porque o Foundry mescla os objetos. Rascunho nunca aparece aos jogadores. */
export function questOwnership({mode='gm',users=[]}={},status='active',playerIds=[],current={}){
  const open=status!=='inactive',wanted=new Set(mode==='some'?users:[]);
  const ids=new Set([...playerIds,...Object.keys(current??{}).filter(id=>id!=='default'&&Number(current[id])<3)]);
  const result={default:open&&mode==='all'?OBSERVER:NONE};
  for(const id of ids)result[id]=open&&wanted.has(id)?OBSERVER:(mode==='all'&&open?OBSERVER:NONE);
  return result;
}

/** O que a tela mostra. Para jogador, objetivo, recompensa e notas ocultos não saem daqui. */
export function questView(entry,{gm=false}={}){
  const quest=normalizeQuest(entry?.flags?.[MODULE_ID]?.[QUEST_FLAG]);
  const tasks=gm?quest.tasks:quest.tasks.filter(row=>!row.hidden);
  const rewards=gm?quest.rewards:quest.rewards.filter(row=>!row.hidden);
  return {...quest,id:String(entry?.id??entry?._id??''),statusLabel:STATUS_LABELS[quest.status],tasks,rewards,gmNotes:gm?quest.gmNotes:'',
    completed:tasks.filter(row=>row.state==='done').length,failed:tasks.filter(row=>row.state==='failed').length,
    visibility:questVisibility(entry?.ownership)};
}

export function questCounts(quests){
  const counts={all:quests.length,...Object.fromEntries(STATUS_ORDER.map(id=>[id,0]))};
  for(const quest of quests)if(Object.hasOwn(counts,quest.status))counts[quest.status]++;
  return counts;
}

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
/** Página do Diário: só o que não é segredo, para a missão continuar legível fora do painel. */
export function questPageHtml(quest){
  const tasks=quest.tasks.filter(row=>!row.hidden),rewards=quest.rewards.filter(row=>!row.hidden),mark={open:'○',done:'✓',failed:'×'};
  const meta=[STATUS_LABELS[quest.status],quest.location,quest.giver?`Por ${quest.giver}`:''].filter(Boolean).map(escape).join(' · ');
  return `<p><em>${meta}</em></p>${quest.description.split(/\n+/).filter(Boolean).map(line=>`<p>${escape(line)}</p>`).join('')}${tasks.length?`<h3>Objetivos</h3><ul>${tasks.map(row=>`<li>${mark[row.state]} ${escape(row.name)}</li>`).join('')}</ul>`:''}${rewards.length?`<h3>Recompensas</h3><ul>${rewards.map(row=>`<li>${escape(row.name)}</li>`).join('')}</ul>`:''}`;
}

/** Converte uma missão antiga, guardada pelo Forien no Diário. Não depende do módulo dele. */
export function questFromForien(entry){
  const old=entry?.flags?.[FORIEN_FLAG]?.json;if(!old)return null;
  return normalizeQuest({
    name:old.name||entry.name,status:old.status,primary:false,
    giver:old.giverData?.name??(old.giverName&&old.giverName!=='actor'?old.giverName:''),giverUuid:old.giverData?.uuid??(/^Actor\./.test(old.giver??'')?old.giver:''),
    location:old.location,image:old.splash||old.giverData?.img,
    description:plainQuestText([old.description,old.playernotes].filter(Boolean).join('\n')),gmNotes:plainQuestText(old.gmnotes),
    tasks:list(old.tasks).map(task=>({id:task?.uuidv4,name:plainQuestText(task?.name),state:task?.completed?'done':task?.failed?'failed':'open',hidden:task?.hidden})),
    rewards:list(old.rewards).map(reward=>({id:reward?.uuidv4,name:plainQuestText(reward?.data?.name??reward?.name??''),hidden:reward?.hidden})),
    source:`forien:${entry.id??entry._id}`
  });
}

export class QuestLog {
  constructor(game){this.game=game;}
  get gm(){return Boolean(this.game?.user?.isGM);}
  get entries(){return Array.from(this.game?.journal??[]).filter(entry=>entry?.flags?.[MODULE_ID]?.[QUEST_FLAG]);}
  canSee(entry){
    if(this.gm)return true;
    if(normalizeQuest(entry.flags[MODULE_ID][QUEST_FLAG]).status==='inactive')return false;
    if(typeof entry.testUserPermission==='function')return entry.testUserPermission(this.game.user,'OBSERVER');
    const own=entry.ownership??{};return Number(own[this.game?.user?.id]??own.default??0)>=OBSERVER;
  }
  quests(){
    return this.entries.filter(entry=>this.canSee(entry)).map(entry=>questView(entry,{gm:this.gm}))
      .sort((a,b)=>STATUS_ORDER.indexOf(a.status)-STATUS_ORDER.indexOf(b.status)||Number(b.primary)-Number(a.primary)||a.name.localeCompare(b.name,'pt-BR'));
  }
  get(id){return this.quests().find(quest=>quest.id===id)??null;}
  entry(id){const found=this.entries.find(entry=>entry.id===id);if(!found)throw Error('Missão não encontrada.');return found;}
  assertGM(){if(!this.gm)throw Error('Somente a Mestra pode alterar missões.');}
  get players(){return Array.from(this.game?.users??[]).filter(user=>!user.isGM);}
  async folder(){
    const found=Array.from(this.game.folders??[]).find(row=>row.type==='JournalEntry'&&row.name===QUEST_FOLDER);
    return found??globalThis.Folder.create({name:QUEST_FOLDER,type:'JournalEntry'});
  }
  async create(data,visibility={mode:'gm'}){
    this.assertGM();const quest=normalizeQuest(data),folder=await this.folder();
    const entry=await globalThis.JournalEntry.create({name:quest.name,folder:folder?.id??null,
      ownership:questOwnership(visibility,quest.status,this.players.map(user=>user.id)),flags:{[MODULE_ID]:{[QUEST_FLAG]:quest}},
      pages:[{name:quest.name,type:'text',text:{content:questPageHtml(quest),format:1}}]});
    if(!entry?.id)throw Error('O Foundry não criou a missão.');return entry;
  }
  async update(id,data,visibility=null){
    this.assertGM();const entry=this.entry(id),quest=normalizeQuest({...entry.flags[MODULE_ID][QUEST_FLAG],...data});
    const changes={name:quest.name,[`flags.${MODULE_ID}.${QUEST_FLAG}`]:quest};
    // a visibilidade escolhida fica guardada: ao sair de rascunho a missão volta para quem já via
    const wanted=visibility??entry.flags[MODULE_ID].questVisibility??questVisibility(entry.ownership);
    changes[`flags.${MODULE_ID}.questVisibility`]=wanted;
    changes.ownership=questOwnership(wanted,quest.status,this.players.map(user=>user.id),entry.ownership);
    await entry.update(changes);
    const page=Array.from(entry.pages??[])[0];
    if(page?.update)await page.update({name:quest.name,'text.content':questPageHtml(quest)});
    return entry;
  }
  visibility(id){const entry=this.entry(id);return entry.flags[MODULE_ID].questVisibility??questVisibility(entry.ownership);}
  save(id,data,visibility){return id?this.update(id,data,visibility):this.create(data,visibility).then(async entry=>{await entry.update({[`flags.${MODULE_ID}.questVisibility`]:visibility});return entry;});}
  setStatus(id,status){if(!STATUS_LABELS[status])throw Error('Estado de missão desconhecido.');return this.update(id,{status});}
  async cycleTask(id,taskId){
    const order=TASK_STATES.map(([state])=>state),quest=normalizeQuest(this.entry(id).flags[MODULE_ID][QUEST_FLAG]);
    const tasks=quest.tasks.map(row=>row.id===taskId?{...row,state:order[(order.indexOf(row.state)+1)%order.length]}:row);
    return this.update(id,{tasks});
  }
  /** Edição no próprio lugar: um campo por vez. `task:new` acrescenta; `task:<id>` renomeia.
   *  Nome e item em branco não apagam nada: apagar tem botão próprio. */
  async setField(id,field,value,extra={}){
    const [kind,rowId]=String(field).split(':'),content=String(value??'').trim();
    if(kind==='task'||kind==='reward'){
      if(!content)return this.entry(id);
      const key=ROW_KEYS[kind],rows=normalizeQuest(this.entry(id).flags[MODULE_ID][QUEST_FLAG])[key];
      return this.update(id,{[key]:rowId==='new'?[...rows,{...extra,name:content}]:rows.map(row=>row.id===rowId?{...row,name:content}:row)});
    }
    if(!EDITABLE_FIELDS.includes(kind))throw Error('Campo de missão desconhecido.');
    if(kind==='name'&&!content)return this.entry(id);
    return this.update(id,{...extra,[kind]:kind==='primary'?Boolean(value):content});
  }
  /** Muda, move ou apaga uma linha de objetivo ou recompensa. */
  async changeRows(id,kind,change){
    const key=ROW_KEYS[kind];if(!key)throw Error('Lista de missão desconhecida.');
    return this.update(id,{[key]:change(normalizeQuest(this.entry(id).flags[MODULE_ID][QUEST_FLAG])[key])});
  }
  moveRow(id,kind,from,to){
    return this.changeRows(id,kind,rows=>{
      const start=rows.findIndex(row=>row.id===from),end=rows.findIndex(row=>row.id===to);if(start<0||end<0||start===end)return rows;
      const next=[...rows],[moved]=next.splice(start,1);next.splice(end,0,moved);return next;
    });
  }
  async remove(id){this.assertGM();await this.entry(id).delete();}
  /** Missões antigas do Forien que ainda não foram trazidas. Só leitura. */
  foreign(){
    if(!this.gm)return [];
    const done=new Set(this.entries.map(entry=>entry.flags[MODULE_ID][QUEST_FLAG].source).filter(Boolean));
    return Array.from(this.game?.journal??[]).map(entry=>({entry,quest:questFromForien(entry)})).filter(row=>row.quest&&!done.has(row.quest.source));
  }
  /** Copia as missões antigas. Os Diários do Forien não são alterados nem apagados. */
  async importForeign(){
    this.assertGM();const created=[];
    for(const {entry,quest} of this.foreign()){const visibility=questVisibility(entry.ownership);const row=await this.create(quest,visibility);await row.update({[`flags.${MODULE_ID}.questVisibility`]:visibility});created.push(row);}
    return created;
  }
}

/** Ponte para os módulos da família (Campanhas): mesma forma que eles já liam do Forien. */
export function questBridge(log){
  const wrap=entry=>{
    const quest=normalizeQuest(entry.flags[MODULE_ID][QUEST_FLAG]);
    const row={id:entry.id,name:quest.name,status:quest.status,description:quest.description,splash:quest.image,giverName:quest.giver,giverData:{name:quest.giver,uuid:quest.giverUuid,img:quest.image},
      tasks:quest.tasks.map(task=>({uuidv4:task.id,name:task.name,completed:task.state==='done',failed:task.state==='failed',hidden:task.hidden})),
      addTask(task){row.tasks.push({uuidv4:newId(),completed:false,failed:false,hidden:false,...task});},
      save:()=>log.update(entry.id,{description:plainQuestText(row.description),tasks:row.tasks.map(task=>({id:task.uuidv4,name:task.name,state:task.completed?'done':task.failed?'failed':'open',hidden:task.hidden}))})};
    return row;
  };
  return Object.freeze({DB:Object.freeze({getAllQuests:()=>log.entries.filter(entry=>log.canSee(entry)).map(wrap),hooks:Object.freeze({changed:'quedaco.questsChanged'})}),open:({questId}={})=>globalThis.game?.modules?.get?.(MODULE_ID)?.api?.openQuestLog?.(questId)});
}
