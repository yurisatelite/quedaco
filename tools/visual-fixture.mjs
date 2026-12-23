// Prévia com dados falsos: usa os renderizadores reais; não conecta ao Foundry.
globalThis.foundry={applications:{api:{ApplicationV2:class{}}}};
const store={campaignFocus:{enabled:false},sceneAtlas:{scenes:{s1:{parentId:'place:alberich'}},edges:[]},regionScenes:{thurthur:['s1']}};
const blank='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"><rect width="240" height="320" fill="#234251"/><circle cx="120" cy="85" r="48" fill="#85b1bb"/><path d="M30 320V200a90 90 0 0 1 180 0v120" fill="#527b86"/></svg>');
const actors=Array.from({length:9},(_,i)=>({id:`n${i}`,uuid:`Actor.n${i}`,name:i===0?'NomeMuitoLongoSemEspaçosParaConferirOsLimitesDoCartão':`Morador de Alberich ${i}`,type:'character',img:blank,visible:true,items:[],flags:{quedaco:{npc:{role:i%2?'merchant':'extra',regionId:'thurthur',placeId:'alberich',active:true,shop:{stock:[]}}}},system:{level:2,resources:{hp:{value:15,max:20},ep:{value:5,max:8}},biography:'Descrição fictícia para verificar o enquadramento da interface.'},getFlag(scope,key){return this.flags?.[scope]?.[key];}}));
actors.get=id=>actors.find(a=>a.id===id);
actors.forEach((actor,index)=>{actor.flags.quedaco.npc.organizationId=index%2?'dips':'copa';});
const scenes=[{id:'s1',uuid:'Scene.s1',name:'Praça central de Alberich com um nome bastante comprido',visible:true,img:blank,background:{src:blank}}];scenes.get=id=>scenes.find(s=>s.id===id);
globalThis.game={user:{isGM:true,id:'gm'},actors,scenes,folders:[],packs:[],items:[],journal:[],modules:new Map(),settings:{get:(_m,k)=>store[k],set:async(_m,k,v)=>{store[k]=v;}},system:{id:'skyfall'}};
globalThis.ui={notifications:{warn(){},error(){},info(){}}};
const {createWorldCatalogService,planAmbientContent}=await import('/src/world-catalog.mjs');
store.worldCatalog=planAmbientContent({},{format:'quedaco-ambientacao',schemaVersion:1,id:'visual',title:'Dados falsos para layout',records:{environments:[{id:'posto-visual',name:'Posto de investigação com um nome extenso para testar a quebra de linha',organizationId:'dips',regionId:'thurthur',placeId:'alberich',sections:[{id:'rotina',title:'Rotina de trabalho',text:'Descrição de ambiente fictício para testar o espaçamento entre seções.'}]}],npcModels:[{id:'modelo-visual',name:'Nome de personagem extenso para conferir os limites do cartão',organizationId:'dips',model:{name:'Personagem fictício',legacy:'Anuro',heritage:'Bufonin',characterClass:'Combatente',background:'Militar',level:2,cash:30,attributes:{str:2,dex:1,con:2,int:0,wis:1,cha:0},inventory:[]}}]}}).next;
game.modules.set('quedaco',{api:createWorldCatalogService(game)});
(await import('/src/filter-popover.mjs')).installFilterPopovers();
const {CampaignApp}=await import('/src/app.mjs');
const {createFamilyRegistry}=await import('/src/family.mjs');
const app=new CampaignApp();app.loading=false;
app.family=createFamilyRegistry({game,hooks:{on(){}}});
app.family.register({family:'quedaco',contractVersion:1,id:'quedaco-tabelas',title:'Tabelas com nome extenso para validar o cartão de integração',version:'0.4.2',capabilities:{tables:true},getStatus:()=>({ready:true}),open(){}});
const lib=app.library;await lib.loadActors();
lib.state.atlasRegion='thurthur';lib.images.resolve=()=>({src:blank,fallbacks:[]});
const root=document.querySelector('.window-content');
globalThis.preview={app,lib,async render(area='npcs',variant=''){
 app.area=area;lib.state.npcActor=variant==='editor'?'n0':null;
 lib.state.regionTakeover=variant==='region';lib.state.region=variant==='region'?'thurthur':null;
 lib.state.atlasView=variant==='list'?'list':'puzzle';
 root.innerHTML=await app._renderHTML();
 if(variant==='editor')root.querySelectorAll('.sy-npc-editor details').forEach(d=>d.open=true);
 if(area==='ambientacao'&&variant==='profiles')root.querySelectorAll('.sy-ambientacao details').forEach(d=>d.open=true);
 document.querySelectorAll('img').forEach(img=>{if(!img.src.startsWith('data:'))img.src=blank;});
 return true;
}};
await preview.render();
document.addEventListener('click',async event=>{const b=event.target.closest('[data-op]');if(b?.dataset.op==='area')await preview.render(b.dataset.area);});
// Cidades: a prévia executa os cliques de verdade, sobre fichas e compêndio falsos.
const {readCityData,filterCity}=await import('/src/panels/cities.mjs');
const {BASE_ITEMS}=await import('/src/book-items.mjs');
const setPath=(target,data)=>{for(const [path,value] of Object.entries(data)){const keys=path.split('.');let at=target;while(keys.length>1)at=at[keys.shift()]??={};at[keys[0]]=value;}return target;};
let serial=0;
globalThis.Folder={create:async data=>{const row={id:`pasta${++serial}`,...data};game.folders.push(row);return row;}};
globalThis.JournalEntry={create:async data=>{const row={id:`diario${++serial}`,...data};row.update=async change=>setPath(row,change);game.journal.push(row);return row;}};
globalThis.ChatMessage={create:async data=>{preview.chat=data.content;}};
for(const [i,[name,role,placeId]] of [['Taverneira de teste','merchant','kravokia'],['Alquimista de teste','merchant','kravokia'],['Caravaneiro de teste','merchant',''],['Morador de teste','extra','kravokia']].entries()){
 const actor={...actors[1],id:`k${i}`,uuid:`Actor.k${i}`,name,flags:{quedaco:{npc:{role,regionId:'mirmir',placeId,active:true,note:'Ficha fictícia da prévia.',shop:{stock:[]}}}}};
 actor.update=async data=>setPath(actor,data);actors.push(actor);
}
await lib.loadActors();
const novos=[];
lib.catalog.items=BASE_ITEMS.filter(row=>['Consumíveis','Equipamentos','Engenhocas magitec'].includes(row.category)).map((row,i)=>({name:row.name,type:'equipment',uuid:`Compendium.previa.itens.Item.i${i}`,system:{price:row.price}}));
lib.catalog.load=async()=>{lib.catalog.items.push(...novos.splice(0));};
lib.createTableItem=async(_id,data)=>{const row={name:data.name,type:'consumable',uuid:`Compendium.previa.itens.Item.n${++serial}`,system:{price:data.price},update:async()=>{}};novos.push(row);return row;};
document.addEventListener('click',async event=>{const b=event.target.closest('[data-op^="lib-city-"]');if(!b)return;preview.erro='';try{await lib.action(b.dataset.op,b.dataset.id,readCityData(b));}catch(error){preview.erro=error.message;}await preview.render('cities');});
document.addEventListener('input',event=>{if(event.target.name==='cityQuery'){lib.state.city.query=event.target.value;filterCity(root);}});
document.documentElement.dataset.ready='true';
