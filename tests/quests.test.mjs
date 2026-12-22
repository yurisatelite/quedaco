import test from 'node:test';
import assert from 'node:assert/strict';
import {QUEST_FOLDER,QuestLog,normalizeQuest,plainQuestText,questCounts,questFromForien,questOwnership,questPageHtml,questView,questVisibility} from '../src/quests.mjs';
import {CampaignLibrary} from '../src/library.mjs';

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
  await library.action('lib-quest-new','');assert.match(library.render('quests'),/data-quest-editor=""/);
  await library.action('lib-quest-save','',{data:{name:'Nova <b>',status:'active'},visibility:{mode:'all',users:[]}});
  html=library.render('quests');assert.match(html,/Nova &lt;b&gt;/);assert.match(html,/Voltar|Todas as missões/);
  const player=new CampaignLibrary({...game,user:{id:'p2',isGM:false}},{items:[],entry:()=>null});
  const view=player.render('quests',true);assert.match(view,/Nova &lt;b&gt;/);assert.doesNotMatch(view,/Nova missão|lib-quest-edit|lib-quest-task|Trazer/);
  await assert.rejects(player.action('lib-quest-save','',{data:{},visibility:{}}),/mestre/);
});

test('Início resume a mesa e leva às abas',()=>{
  const {game}=fakeWorld();game.actors=[{id:'m',name:'Lobo',type:'npc',img:'x.webp',items:[],uuid:'Actor.m'}];
  const html=new CampaignLibrary(game,{items:[],entry:()=>null}).render('home');
  assert.match(html,/data-area="monsters"[\s\S]*1 para completar/);assert.match(html,/Nenhuma missão ativa/);assert.match(html,/tool-battle/);
});
