// Janela de missões do jogador. O painel principal é só da Mestra; aqui o jogador consulta as
// missões que pode ver, sem editar. A Mestra usa a aba Missões do painel.
import {Catalog} from './catalog.mjs';
import {CampaignLibrary} from './library.mjs';
import {MODULE_ID} from './adapter.mjs';
import {QUEST_FLAG,QuestLog,questBridge} from './quests.mjs';
import {renderQuests} from './panels/quests.mjs';
import {refreshQuestTracker,registerQuestTracker,startQuestTracker,toggleQuestTracker} from './quest-tracker.mjs';

const isQuest=entry=>Boolean(entry?.flags?.[MODULE_ID]?.[QUEST_FLAG]);
let app=null;

function createWindow(){
  class QuestWindow extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS={id:'quedaco-missoes',classes:['sy-creator'],tag:'section',window:{title:'QUEDAÇO - Missões',icon:'fa-solid fa-scroll',resizable:true},position:{width:1000,height:640}};
    constructor(options){super(options);this.library=new CampaignLibrary(game,new Catalog(game));}
    async _renderHTML(){return `<div class="sy-shell"><main class="sy-library"><h2>Missões</h2>${renderQuests(this.library,true)}</main></div>`;}
    _replaceHTML(result,content){content.innerHTML=result;this.library.filter(content);}
    _onRender(context,options){
      super._onRender(context,options);
      if(this._bound)return;this._bound=true;
      this.element.addEventListener('click',event=>{const button=event.target.closest('button[data-op^="lib-quest-"]');if(!button)return;void this.library.action(button.dataset.op,button.dataset.id).then(()=>this.render(false)).catch(error=>ui.notifications.warn(error.message));});
      this.element.addEventListener('input',event=>{if(event.target.name==='libraryQuery')this.library.filter(this.element);});
    }
    _onClose(options){super._onClose(options);this._bound=false;}
  }
  return new QuestWindow();
}

export function openQuestLog(questId=null){
  const api=game.modules.get(MODULE_ID)?.api;
  if(game.user?.isGM&&typeof api?.openCampaign==='function')return api.openCampaign('quests',{questOpen:questId});
  app??=createWindow();Object.assign(app.library.state,{questOpen:questId,questTab:'details'});
  return app.render({force:true});
}

for(const hook of ['createJournalEntry','updateJournalEntry','deleteJournalEntry'])Hooks.on(hook,entry=>{if(!isQuest(entry))return;if(app?.rendered)void app.render(false);refreshQuestTracker();Hooks.callAll('quedaco.questsChanged',entry.id);});

Hooks.once('init',registerQuestTracker);
Hooks.once('ready',()=>{
  const module=game.modules.get(MODULE_ID);
  module.api=Object.freeze({...module.api,openQuestLog,toggleQuestTracker,quests:questBridge(new QuestLog(game)),capabilities:Object.freeze({...module.api?.capabilities,questLog:true})});
  Hooks.callAll('quedaco:register',module.api);
  startQuestTracker();
});
Hooks.on('getSceneControlButtons',controls=>{
  const tool={name:'quedaco-missoes',title:'QUEDAÇO - Missões',icon:'fa-solid fa-scroll',button:true,order:98,onClick:()=>openQuestLog()};
  const group=Array.isArray(controls)?controls.find(row=>row.name==='tokens')??controls[0]:controls.tokens??Object.values(controls)[0];
  if(Array.isArray(group?.tools)){if(!group.tools.some(row=>row.name===tool.name))group.tools.push(tool);}else if(group?.tools)group.tools[tool.name]=tool;
});
