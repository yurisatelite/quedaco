// Rastreador de missões: janela pequena sobre o mapa, com as missões ativas e os objetivos.
// Cada pessoa abre, fecha e posiciona a sua; a escolha fica guardada no navegador dela.
import {MODULE_ID} from './adapter.mjs';
import {QuestLog} from './quests.mjs';
import {questTrackerHTML} from './panels/quests.mjs';

const KEY='questTracker',START=Object.freeze({open:true,onlyPrimary:false,left:null,top:80,width:300});
let tracker=null,saveTimer=null;
const prefs=()=>({...START,...game.settings.get(MODULE_ID,KEY)});
const savePrefs=changes=>game.settings.set(MODULE_ID,KEY,{...prefs(),...changes});
const activeQuests=()=>new QuestLog(game).quests().filter(quest=>quest.status==='active');

export function registerQuestTracker(){game.settings.register(MODULE_ID,KEY,{scope:'client',config:false,type:Object,default:{...START}});}

function createTracker(){
  const saved=prefs();
  class QuestTracker extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS={id:'quedaco-rastreador',classes:['qd-ui','sy-tracker'],tag:'section',window:{title:'Missões ativas',icon:'fa-solid fa-list-check',resizable:true},position:{height:'auto'}};
    async _renderFrame(options){
      const frame=await super._renderFrame(options);
      this.window.close?.insertAdjacentHTML('beforebegin','<button type="button" class="header-control icon fa-solid fa-star sy-qt-only" data-track-primary></button>');
      return frame;
    }
    async _renderHTML(){return questTrackerHTML(new QuestLog(game).quests(),{gm:game.user.isGM,onlyPrimary:prefs().onlyPrimary});}
    _replaceHTML(result,content){content.innerHTML=result;}
    _onRender(context,options){
      super._onRender(context,options);
      const only=prefs().onlyPrimary,star=this.element.querySelector('[data-track-primary]'),label=only?'Mostrar todas as missões ativas':'Mostrar só a missão principal';
      if(star){star.setAttribute('aria-pressed',String(only));star.dataset.tooltip=label;star.setAttribute('aria-label',label);}
      if(this._bound===this.element)return;this._bound=this.element;
      this.element.addEventListener('click',async event=>{
        const target=event.target.closest('[data-track-open],[data-track-task],[data-track-primary]');if(!target)return;
        try{
          if(target.dataset.trackOpen)return void game.modules.get(MODULE_ID).api.openQuestLog(target.dataset.trackOpen);
          if(target.dataset.trackTask){const [id,task]=target.dataset.trackTask.split('|');return void await new QuestLog(game).cycleTask(id,task);}
          await savePrefs({onlyPrimary:!prefs().onlyPrimary});void this.render(false);
        }catch(error){ui.notifications.warn(error.message);}
      });
    }
    _onPosition(position){super._onPosition?.(position);clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(this.rendered)void savePrefs({left:Math.round(position.left),top:Math.round(position.top),width:Math.round(Number(position.width)||START.width)});},400);}
    /** O Esc do Foundry fecha as janelas; o rastreador fica, porque faz parte da tela. */
    async close(options={}){return options.closeKey?this:super.close(options);}
    /** Fechar no X é escolha da pessoa: não volta sozinho na próxima vez. */
    _onClose(options){super._onClose(options);clearTimeout(saveTimer);tracker=null;void savePrefs({open:false});}
  }
  // Primeira vez: encostado na barra da direita, longe dos controles do mapa e da Catarse.
  const bar=document.getElementById('sidebar')?.getBoundingClientRect().left||window.innerWidth-60;
  saved.left??=bar-saved.width-16;
  const left=Math.min(Math.max(0,saved.left),Math.max(0,window.innerWidth-saved.width)),top=Math.min(Math.max(0,saved.top),Math.max(0,window.innerHeight-80));
  return new QuestTracker({position:{left,top,width:saved.width}});
}

function open(){tracker??=createTracker();return tracker.render({force:true});}
export function toggleQuestTracker(){
  if(tracker?.rendered)return tracker.close();
  void savePrefs({open:true});return open();
}
/** No começo só aparece se houver missão ativa que esta pessoa possa ver. */
export function startQuestTracker(){if(prefs().open&&activeQuests().length)void open();}
export function refreshQuestTracker(){if(tracker?.rendered)void tracker.render(false);else startQuestTracker();}
