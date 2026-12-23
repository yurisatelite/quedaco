import test from 'node:test';
import assert from 'node:assert/strict';
import {QUEST_FOLDER,QuestLog,normalizeQuest,plainQuestText,questCounts,questFromForien,questOwnership,questPageHtml,questView,questVisibility} from '../src/quests.mjs';
import {CampaignLibrary} from '../src/library.mjs';
import {questTrackerHTML} from '../src/panels/quests.mjs';

// Diário de mentira com a mesma regra do Foundry: update mescla objetos, não troca.
function fakeWorld({gm=true,journal=[]}={}){
  const players=[{id:'p1',name:'Bento',isGM:false},{id:'p2',name:'Caio',isGM:false}];
  const game={user:gm?{id:'gm',isGM:true}:{...players[0]},users:[{id:'gm',isGM:true,name:'Mestra'},...players],journal:[],folders:[],actors:[],scenes:[],packs:[],modules:{get:()=>null},
    settings:{get:(_m,key)=>key==='sharedContent'?{}:'',set:async()=>{}}};
  const merge=(target,changes)=>{for(const [path,value] of Object.entries(changes)){const keys=path.split('.');let at=target;while(keys.length>1)at=at[keys.shift()]??={};const key=keys[0];
    if(value&&typeof value==='object'&&!Array.isArray(value)&&at[key]&&typeof at[key]==='object'&&!Array.isArray(at[key]))Object.assign(at[key],structuredClone(value));else at[key]=structuredClone(value);}};
  const document=(data,id)=>{const entry={...structuredClone(data),id,pages:(data.pages??[]).map(page=>({...structuredClone(page),async update(changes){merge(this,changes);}})),async update(changes){merge(this,changes);return this;},async delete(){game.journal.splice(game.journal.indexOf(entry),1);}};return entry;};
  let next=1;
  globalThis.Folder={create:async data=>{const folder={...data,id:`f${next++}`};game.folders.push(folder);return folder;}};
  globalThis.JournalEntry={create:async data=>{const entry=document(data,`q${next++}`);game.journal.push(entry);return entry;}};
  for(const row of journal)game.journal.push(document(row,row.id));
  return {game,log:new QuestLog(game)};
}
const old=(extra={})=>({id:'velha',name:'A flecha',ownership:{default:0,p1:2},pages:[],flags:{'forien-quest-log':{json:{name:'A flecha perdida',status:'active',giver:'Actor.a1',giverData:{uuid:'Actor.a1',name:'Brida',img:'brida.webp'},
  description:'<p>Achar a flecha.</p><p>Recompensa: 3 pilas &amp; fama</p>',gmnotes:'<p>Está no poço</p>',tasks:[{uuidv4:'t1',name:'Falar com Brida',completed:true},{uuidv4:'t2',name:'Descer',hidden:true}],rewards:[],...extra}}}});

test('missão antiga do Forien vira missão própria, com objetivos e notas, sem tocar no Diário original',async()=>{
  const quest=questFromForien(old());
  assert.equal(quest.name,'A flecha perdida');assert.equal(quest.giver,'Brida');assert.equal(quest.image,'brida.webp');
  assert.equal(quest.description,'Achar a flecha.\nRecompensa: 3 pilas & fama');assert.equal(quest.gmNotes,'Está no poço');
  assert.deepEqual(quest.tasks.map(row=>[row.name,row.state,row.hidden]),[['Falar com Brida','done',false],['Descer','open',true]]);
  const {game,log}=fakeWorld({journal:[old()]});const before=JSON.stringify(game.journal[0]);
  assert.equal(log.foreign().length,1);
  await log.importForeign();
  assert.equal(JSON.stringify(game.journal[0]),before,'o Diário do Forien fica igual');
  assert.equal(log.quests().length,1);assert.equal(log.foreign().length,0,'não oferece de novo');
  assert.deepEqual(log.quests()[0].visibility,{mode:'some',users:['p1']},'quem já via continua vendo');
  await log.importForeign();assert.equal(log.quests().length,1,'repetir não duplica');
  assert.equal(game.folders[0].name,QUEST_FOLDER);
});

test('visibilidade: tirar um jogador tira mesmo o acesso, e rascunho nunca aparece',async()=>{
  const {game,log}=fakeWorld();
  const entry=await log.save('',{name:'Escolta',status:'active'},{mode:'some',users:['p1','p2']});
  assert.equal(entry.ownership.p2,2);
  await log.save(entry.id,{name:'Escolta',status:'active'},{mode:'some',users:['p1']});
  assert.equal(entry.ownership.p2,0);assert.equal(entry.ownership.p1,2);assert.equal(entry.ownership.default,0);
  await log.setStatus(entry.id,'inactive');assert.equal(entry.ownership.p1,0);
  await log.setStatus(entry.id,'active');assert.equal(entry.ownership.p1,2,'volta para quem já via');
  const player=new QuestLog({...game,user:{id:'p2',isGM:false}});assert.deepEqual(player.quests(),[]);
  await assert.rejects(player.update(entry.id,{name:'x'}),/Somente a Mestra/);
  assert.equal(questOwnership({mode:'all'},'inactive').default,0);
  assert.deepEqual(questVisibility({default:2}),{mode:'all',users:[]});
});

test('visibilidade: a Mestra dona do Diário não conta como jogador que vê',()=>{
  globalThis.game={users:[{id:'mestra',isGM:true},{id:'p1',isGM:false}]};
  try{
    assert.deepEqual(questVisibility({default:0,mestra:3,p1:0}),{mode:'gm',users:[]});
    assert.deepEqual(questVisibility({default:0,mestra:3,p1:2}),{mode:'some',users:['p1']});
  }finally{delete globalThis.game;}
});

test('jogador não recebe objetivo, recompensa nem nota oculta, e a página do Diário também não',()=>{
  const quest=normalizeQuest({name:'Roubo',status:'active',description:'Ação <b>x</b>',gmNotes:'traidor',tasks:[{name:'Entrar'},{name:'Trair',hidden:true},{name:'  '}],rewards:[{name:'Ouro'},{name:'Mapa',hidden:true}]});
  assert.equal(quest.tasks.length,2,'linha vazia some');
  const view=questView({id:'q',ownership:{default:2},flags:{quedaco:{quest}}});
  assert.deepEqual(view.tasks.map(row=>row.name),['Entrar']);assert.deepEqual(view.rewards.map(row=>row.name),['Ouro']);assert.equal(view.gmNotes,'');
  const html=questPageHtml(quest);assert.doesNotMatch(html,/Trair|Mapa|traidor/);assert.match(html,/Ação &lt;b&gt;x&lt;\/b&gt;/);
});

test('clicar no objetivo alterna aberto, feito e falhou; contagem por estado',async()=>{
  const {log}=fakeWorld();const entry=await log.save('',{name:'Poço',status:'active',tasks:[{id:'t',name:'Descer'}]},{mode:'all',users:[]});
  const state=()=>log.get(entry.id).tasks[0].state;
  await log.cycleTask(entry.id,'t');assert.equal(state(),'done');await log.cycleTask(entry.id,'t');assert.equal(state(),'failed');await log.cycleTask(entry.id,'t');assert.equal(state(),'open');
  assert.equal(questCounts(log.quests()).active,1);assert.match(entry.pages[0].text?.content??entry.pages[0]['text.content']??'',/Descer/);
  assert.equal(plainQuestText('a<br>b'),'a\nb');
});

test('aba Missões: Mestra cria, edita e traz antigas; jogador só consulta',async()=>{
  const {game}=fakeWorld({journal:[old()]});const library=new CampaignLibrary(game,{items:[],entry:()=>null});
  let html=library.render('quests');assert.match(html,/Nova missão/);assert.match(html,/Trazer missões antigas/);assert.doesNotMatch(html,/não está disponível/);
  await library.action('lib-quest-new','');html=library.render('quests');assert.match(html,/data-quest-field="name"/,'nasce com o nome pronto para escrever');
  const id=library.state.questOpen;assert.deepEqual(library.quests.get(id).visibility,{mode:'gm',users:[]});
  await library.action('lib-quest-set',id,{field:'name',value:'Nova <b>'});await library.action('lib-quest-state',`${id}|active`);await library.action('lib-quest-visibility',id,{visibility:{mode:'all',users:[]}});
  await library.action('lib-quest-field','');html=library.render('quests');assert.match(html,/Nova &lt;b&gt;/);assert.match(html,/data-quest-drop="giver"/);assert.match(html,/data-quest-drop="reward"/);
  const player=new CampaignLibrary({...game,user:{id:'p2',isGM:false}},{items:[],entry:()=>null});
  let view=player.render('quests',true);assert.match(view,/Nova &lt;b&gt;/);assert.doesNotMatch(view,/Nova missão|lib-quest-state|Trazer|Rascunhos/);
  await player.action('lib-quest-open',id);view=player.render('quests',true);assert.match(view,/Descrição[\s\S]*Objetivos[\s\S]*Recompensas/);
  assert.doesNotMatch(view,/lib-quest-(field|set|task|hide|delete|state|image)|data-quest-drop|Notas da Mestra|Configurações/);
  await assert.rejects(player.action('lib-quest-set',id,{field:'name',value:'x'}),/mestre/);
  await assert.rejects(player.action('lib-quest-new',''),/mestre/);
});

test('Início resume a mesa e leva às abas',()=>{
  const {game}=fakeWorld();game.actors=[{id:'m',name:'Lobo',type:'npc',img:'x.webp',items:[],uuid:'Actor.m'}];
  const html=new CampaignLibrary(game,{items:[],entry:()=>null}).render('home');
  assert.match(html,/data-area="monsters"[\s\S]*1 para completar/);assert.match(html,/Nenhuma missão ativa/);assert.match(html,/tool-battle/);
});

test('edição no lugar: um campo por vez, sem apagar o resto; ordem, item e ocultar tudo',async()=>{
  const {game,log}=fakeWorld();const library=new CampaignLibrary(game,{items:[],entry:()=>null});
  const {id}=await log.save('',{name:'Poço',status:'active',description:'Texto',tasks:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}]},{mode:'all',users:[]});
  const names=()=>log.get(id).tasks.map(row=>row.name).join('');
  await log.moveRow(id,'task','a','c');assert.equal(names(),'BCA');await log.moveRow(id,'task','a','b');assert.equal(names(),'ABC');
  await log.setField(id,'task:b','Bê');await log.setField(id,'task:new','D');await log.setField(id,'task:c','  ');assert.equal(names(),'ABêCD','em branco não apaga');
  await log.setField(id,'name','');assert.equal(log.get(id).name,'Poço');await log.setField(id,'description','');assert.equal(log.get(id).description,'');
  await library.action('lib-quest-set',id,{field:'reward:new',value:'Espada',extra:{image:'e.webp',uuid:'Item.i1'}});
  const [prize]=log.get(id).rewards;assert.deepEqual([prize.name,prize.image,prize.uuid,prize.hidden],['Espada','e.webp','Item.i1',false]);
  await library.action('lib-quest-rewards',`${id}|hide`);assert.equal(log.get(id).rewards[0].hidden,true);
  await assert.rejects(log.setField(id,'status','x'),/desconhecido/);assert.deepEqual(log.get(id).visibility,{mode:'all',users:[]},'editar não muda quem vê');
});

test('texto que está sendo digitado sobrevive a um redesenho da tela',async()=>{
  const {game,log}=fakeWorld();const library=new CampaignLibrary(game,{items:[],entry:()=>null});
  const {id}=await log.save('',{name:'Poço',status:'active',description:'Antigo'},{mode:'gm',users:[]});
  await library.action('lib-quest-open',id);await library.action('lib-quest-field','description');library.state.questDraft={field:'description',value:'Meio <escrito'};
  assert.match(library.render('quests'),/<textarea[^>]*>Meio &lt;escrito<\/textarea>/);
});

test('rastreador mostra só missões ativas, e o jogador não recebe botão de marcar',async()=>{
  const {log}=fakeWorld();
  await log.save('',{name:'Principal',status:'active',primary:true,tasks:[{name:'Ir'}]},{mode:'all',users:[]});await log.save('',{name:'Lateral',status:'active'},{mode:'all',users:[]});await log.save('',{name:'Velha',status:'completed'},{mode:'all',users:[]});
  const all=questTrackerHTML(log.quests(),{gm:true});assert.match(all,/Principal[\s\S]*Lateral/);assert.doesNotMatch(all,/Velha/);assert.match(all,/data-track-task/);
  assert.doesNotMatch(questTrackerHTML(log.quests(),{onlyPrimary:true}),/Lateral|data-track-task/);assert.match(questTrackerHTML([]),/Nenhuma missão ativa/);
});

test('linhas digitadas depressa não se perdem enquanto a anterior é salva',async()=>{
  const {bindQuestEditing}=await import('../src/quest-edit.mjs');
  const listeners={},root={dataset:{},querySelector:()=>null,addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);}};
  const saved=[];let running=0;const until=async check=>{for(let i=0;i<400&&!check();i++)await new Promise(done=>setTimeout(done,5));};
  const lib={state:{questField:'task:new',questDraft:null},action:async(op,id,data)=>{assert.equal(running++,0,'um salvamento de cada vez');await new Promise(done=>setTimeout(done,5));running--;if(data.value==='Falha')throw new Error('sem conexão');saved.push([op,id,data.value]);}};
  let drawn=0;bindQuestEditing(root,lib,()=>{drawn++;});
  const field={tagName:'INPUT',value:'',dataset:{questField:'task:new'},matches:()=>true,closest:()=>({dataset:{questId:'q1'}})};
  const type=value=>{field.value=value;listeners.input[0]({target:field});},enter=()=>listeners.keydown[0]({key:'Enter',target:field,preventDefault(){}});
  type('Um');enter();assert.equal(field.value,'');type('Dois');enter();type('Tr');
  await until(()=>drawn===2);
  assert.deepEqual(saved,[['lib-quest-set','q1','Um'],['lib-quest-set','q1','Dois']]);assert.equal(drawn,2);
  assert.deepEqual(lib.state.questDraft,{field:'task:new',value:'Tr'});assert.equal(lib.state.questField,'task:new');
  type('Falha');enter();await until(()=>drawn===3);assert.equal(lib.state.questDraft.value,'Falha');
});
