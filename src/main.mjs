import {CampaignApp} from './app.mjs';
import {MODULE_ID,assertCompatible} from './adapter.mjs';
import {registerBranding,loadBranding} from './branding.mjs';
import {ASK_RELEASE_ON_ACTIVATE_KEY,CampaignLibrary,NPC_LOCALITIES_KEY,REGION_SCENES_KEY,SCENES_KEY,SCENE_ATLAS_KEY,registerLibrarySettings,shouldAskReleaseOnActivate} from './library.mjs';
import {CHANGELOG,entriesSince,isNewer} from './changelog.mjs';
import {registerArcaneOverload} from './arcane-overload.mjs';
import {registerSheetV2} from './sheet-v2.mjs';
import {registerCharacterNotes} from './character-notes-foundry.mjs';
import {guildLevel} from './guilds.mjs';
import {PLACES,REGIONS} from './book-world.mjs';
import {explorerCatalog,publicRegions,registeredNpcs,setNpcExplorerLocation} from './integration.mjs';
import {createFamilyRegistry} from './family.mjs';
import {createWorldCatalogService,registerWorldCatalog} from './world-catalog.mjs';
import {createNpcModelService} from './npc-models.mjs';
import {createNpcRequestService} from './npc-requests.mjs';
import {createNpcPopulationService} from './npc-population.mjs';
import {openAmbientImporter} from './panels/ambient-import.mjs';
import {actorChangeAffectsPanel,createRefreshScheduler} from './panel-refresh.mjs';
import {bindTokenTalk,talkEnabled} from './token-talk.mjs';
import {openConversation} from './panels/conversa.mjs';
import {bindImageDrop} from './image-drop.mjs';
let worldCatalog;
let app;
let family;
const LAST_SEEN_VERSION='lastSeenVersion';
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
function openCampaign(startArea='home',focus={}){
  try{
    assertCompatible(game);
    // O painel é exclusivo da Mestra. Jogadores abrem a loja pelo token do vendedor.
    if(!game.user.isGM)return ui.notifications.info('O painel do QUEDAÇO é uma ferramenta da Mestra.');
    const area=startArea;
    if(app?.rendered){app.area=area;if(focus.npcActor)app.library.state.npcActor=focus.npcActor;if('questOpen' in focus)Object.assign(app.library.state,{questOpen:focus.questOpen,questTab:'details',questField:null,questDraft:null});app.render(false);return app.bringToFront();}
    app=new CampaignApp();
    app.family=family;
    app.area=area;if(focus.npcActor)app.library.state.npcActor=focus.npcActor;if('questOpen' in focus)app.library.state.questOpen=focus.questOpen;
    return app.start();
  }catch(error){ui.notifications.error(error.message);}
}
function showChangelog(entries,current){
  const content=`<div class="sy-changelog-content">${entries.map(entry=>`<section><small>VERSÃO ${escape(entry.version)} · ${escape(entry.date.split('-').reverse().join('/'))}</small><h2>${escape(entry.title)}</h2><ul>${entry.notes.map(note=>`<li>${escape(note)}</li>`).join('')}</ul></section>`).join('')}<a class="sy-changelog-link" href="https://github.com/yurisatelite/quedaco/releases" target="_blank" rel="noopener">Ver no GitHub</a></div>`;
  const DialogV2=foundry.applications.api.DialogV2;
  const dialog=new DialogV2({classes:['sy-changelog'],window:{title:'QUEDAÇO — Novidades'},position:{width:520},content,buttons:[{action:'close',label:'Fechar',default:true}]});
  dialog.addEventListener('close',()=>{void game.settings.set(MODULE_ID,LAST_SEEN_VERSION,current);},{once:true});
  dialog.render({force:true});
}
Hooks.once('init',()=>{registerWorldCatalog(game,Hooks);worldCatalog=createWorldCatalogService(game,Hooks);family=createFamilyRegistry({game,hooks:Hooks,onChange:()=>{if(app?.rendered&&app.area==='modules')app.render(false);}});registerBranding();registerLibrarySettings(game,()=>{if(app?.rendered)app.render(false);});registerArcaneOverload(game);Hooks.once('ready',()=>registerSheetV2(MODULE_ID));try{registerCharacterNotes();}catch(error){console.error(MODULE_ID,'anotações por personagem não puderam ser ligadas.',error);}game.settings.register(MODULE_ID,LAST_SEEN_VERSION,{scope:'client',config:false,type:String,default:''});});
Hooks.once('ready',()=>{
  const module=game.modules.get(MODULE_ID);
  const npcModels=createNpcModelService(game,worldCatalog);
  const npcRequests=createNpcRequestService(game,worldCatalog);
  const npcPopulation=createNpcPopulationService(game,worldCatalog,npcRequests);
  const descriptor=Object.freeze({family:'quedaco',contractVersion:1,id:MODULE_ID,title:module.title,version:module.version,capabilities:Object.freeze({npcDatabase:true,regionDatabase:true,campaignPanel:true,familyRegistry:true,explorerCatalog:true,npcLocation:true,worldCatalog:true,localityDatabase:true,tagDatabase:true,climateDatabase:true,ambientDatabase:true,ambientContentImport:true,npcModelCatalog:true,npcBatch:true,npcDescriptionRequests:true,npcPopulation:true,npcFolderOrganization:true}),getStatus:()=>({ready:true}),open:openCampaign,openCampaign,listNpcs:()=>registeredNpcs(game),...worldCatalog,...npcModels,...npcRequests,...npcPopulation,npcFolderPlan:()=>app?.library?.npcFolderPlan()??null,applyNpcFolderOrganization:()=>{if(!app)app=new CampaignApp();return app.library.applyNpcFolderOrganization();},openAmbientImporter:()=>openAmbientImporter({...worldCatalog,...npcModels,...npcRequests,...npcPopulation}),setNpcExplorerLocation:(uuid,location)=>setNpcExplorerLocation(game,uuid,location),familyRegistry:Object.freeze({list:()=>family.scan().list(),open:id=>family.open(id),withCapability:capability=>family.withCapability(capability)})});
  module.api=descriptor;family.scan();Hooks.callAll('quedaco:register',descriptor);void loadBranding();
  const current=String(module.version??''),seen=String(game.settings.get(MODULE_ID,LAST_SEEN_VERSION)??'');
  if(seen!==current&&isNewer(current,seen)){const fresh=entriesSince(CHANGELOG,seen);if(fresh.length)showChangelog(fresh,current);}
});
// Missão mudou em outro lugar: refaz a aba, menos com o editor aberto (perderia o texto) ou no meio de
// uma ação do painel, que já refaz a tela no fim (dois redesenhos seguidos engoliam o clique seguinte).
for(const hook of ['createJournalEntry','updateJournalEntry','deleteJournalEntry'])Hooks.on(hook,entry=>{if(entry?.flags?.[MODULE_ID]?.quest&&app?.rendered&&app.area==='quests'&&!app.busy&&!app.questPending&&!app.library.state.questField)app.render(false);});
// Botão de campanha. Criação de personagens pertence ao módulo separado.
Hooks.on('getSceneControlButtons',(controls)=>{
  if(!game.user?.isGM)return;
  const tool={name:'quedaco',title:'QUEDAÇO',icon:'fa-solid fa-dragon',button:true,order:99,onClick:()=>openCampaign()};
  if(Array.isArray(controls)){const group=controls.find(c=>c.name==='tokens')??controls[0];group?.tools?.push(tool);}
  else{const group=controls.tokens??Object.values(controls)[0];if(group?.tools)group.tools[tool.name]=tool;}
});
Hooks.on('getHeaderControlsActorSheetV2',(sheet,controls)=>{
  const actor=sheet.actor??sheet.document;if(!game.user?.isGM||!actor?.flags?.[MODULE_ID]?.npc||controls.some(control=>control.action==='quedacoNpc'))return;
  controls.push({action:'quedacoNpc',icon:'fa-solid fa-dragon',label:'QUEDAÇO · NPC',onClick:()=>openCampaign('npcs',{npcActor:actor.id})});
});
async function refreshOpenPanel(){
  if(!app?.rendered)return;
  app.library.loaded=false;
  if(app.area==='monsters'&&game.user?.isGM)await app.library.loadActors(true);
  app.render(false);
}
// Etapa 5 do plano de NPCs: só refaz o painel se a mudança é de algo que ele mostra, e
// junta várias mudanças seguidas (criar 25 monstros, mover pastas) em uma só renderização.
const panelRefresh=createRefreshScheduler(()=>{void refreshOpenPanel();});
const onActorChange=(actor,changed)=>{if(app?.rendered&&actorChangeAffectsPanel(actor,changed,{area:app.area}))panelRefresh.schedule();};
Hooks.on('createActor',actor=>onActorChange(actor));
Hooks.on('updateActor',(actor,changed)=>onActorChange(actor,changed));
Hooks.on('deleteActor',actor=>onActorChange(actor));
Hooks.on('updateUser',(_user,changed)=>{
  const roleChanged=foundry.utils.hasProperty(changed,'flags.quedaco.npcRoles2')||Object.keys(changed).some(key=>key.startsWith('flags.quedaco.npcRoles2'));
  if(app?.rendered&&app.area==='npcs'&&roleChanged)app.render(false);
});
// Estrutura da guilda: system.level = maior nível entre os membros-jogador (mín. 2).
async function syncGuildLevels(){
  if(!game.user?.isGM)return;
  const guilds=(game.actors??[]).filter(actor=>actor.type==='guild');if(!guilds.length)return;
  const resolve=uuid=>{try{return fromUuidSync(uuid);}catch{return null;}};
  for(const guild of guilds){const wanted=guildLevel(guild,resolve);if(Number(guild.system?.level)!==wanted)await guild.update({'system.level':wanted});}
}
Hooks.on('updateActor',(actor,changed)=>{
  if(actor.type==='guild'&&foundry.utils.hasProperty(changed,'system.members'))void syncGuildLevels();
  else if(actor.type==='character'&&foundry.utils.hasProperty(changed,'system.level'))void syncGuildLevels();
});
// A entrada é administrativa, não a Scene em si. Ao apagar a Scene no Foundry,
// removemos somente essa entrada e mantemos as ligações para poder repará-las depois.
Hooks.on('deleteScene',(scene)=>{
  if(!game.user?.isGM||!scene?.id)return;
  try{
    const atlas=game.settings.get(MODULE_ID,SCENE_ATLAS_KEY);
    if(!atlas?.scenes?.[scene.id])return;
    void game.settings.set(MODULE_ID,SCENE_ATLAS_KEY,{...atlas,scenes:Object.fromEntries(Object.entries(atlas.scenes).filter(([id])=>id!==scene.id))}).catch(error=>console.error(MODULE_ID,'não foi possível atualizar o local das cenas após apagar uma cena.',error));
  }catch(error){console.error(MODULE_ID,'não foi possível ler o local das cenas após apagar uma cena.',error);}
});

Hooks.on('quedaco:catalog-updated',()=>{if(app?.rendered)app.render(false);});

// Etapa 8 (T28): conversa ao clicar no token, só para NPC em que a Mestra ligou a conversa.
// O módulo vendedor pergunta antes de abrir a loja; aqui dizemos "não" quando a conversa vai abrir,
// e a própria conversa abre a loja no fim.
let unbindTalk=()=>{};
Hooks.on('canvasReady',canvas=>{
  unbindTalk();
  unbindTalk=bindTokenTalk(canvas,game.user,(actor,token)=>{openConversation(actor,{token}).catch(error=>ui.notifications.warn(error.message));});
});
Hooks.on('canvasTearDown',()=>{unbindTalk();unbindTalk=()=>{};});
// Foto solta no mapa pergunta antes: criar ator (como antes) ou mostrar como imagem pelo Jornal.
Hooks.once('ready',()=>{try{bindImageDrop();}catch(error){console.error(MODULE_ID,'soltar imagem não pôde ser ligado.',error);}});
Hooks.on('quedaco-npcs-de-venda.preOpen',actor=>talkEnabled(actor)&&!game.user?.isGM?false:undefined);
