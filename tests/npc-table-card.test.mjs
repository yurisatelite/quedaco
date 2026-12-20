import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_LINES,dialogueLines,parseDialogueText} from '../src/conversation.mjs';
import {mainAttacks,resolveFormula,simplifyFormula,tableCardData} from '../src/npc-table-card.mjs';
import {openTableCard,renderTableCard} from '../src/panels/npc-table-card.mjs';
import {CampaignLibrary} from '../src/library.mjs';

test('falas: escritas valem (até 3); sem nenhuma vale o texto da atitude; atitude estranha cai em indiferente',()=>{
  assert.deepEqual(dialogueLines({dialogue:{lines:['  Olá  ','','Oi','Tchau','Quarta']}}),{lines:['Olá','Oi','Tchau'],custom:true});
  const padrao=dialogueLines({shop:{attitude:'hostil'}});
  assert.deepEqual([padrao.custom,padrao.lines],[false,DEFAULT_LINES.hostil]);
  assert.deepEqual(dialogueLines({shop:{attitude:'inventada'}}).lines,DEFAULT_LINES.indiferente);
  assert.deepEqual(dialogueLines(undefined).lines,DEFAULT_LINES.indiferente);
  for(const lines of Object.values(DEFAULT_LINES))assert.equal(lines.length,3);
  assert.deepEqual(parseDialogueText('a\r\n\r\n b \nc\nd'),['a','b','c']);
  assert.equal(parseDialogueText('x'.repeat(500))[0].length,240);
});

test('ataques principais: resolve @ com a ficha e a arma equipada; nunca mostra @ na tela',()=>{
  const ataque={type:'ability',name:'Ataque Corpo a Corpo',system:{attack:{damage:'@weapon + @str'}}};
  const base={getRollData:()=>({str:3,dex:1})};
  const comArma={...base,items:[{type:'weapon',name:'Ataque Desarmado',system:{}},{type:'weapon',name:'Espada curta',system:{equipped:true,damage:{die:'1d6'}}},ataque]};
  assert.deepEqual(mainAttacks(comArma),[{name:'Espada curta',detail:'1d6+3'}],'a arma equipada vira o nome e não se repete');
  const semArma={...base,items:[{type:'weapon',name:'Ataque desarmado',system:{}},ataque]};
  assert.deepEqual(mainAttacks(semArma),[{name:'Ataque Corpo a Corpo',detail:''}],'sem arma: só o nome');
  const semDado={...base,items:[{type:'weapon',name:'Faca',system:{equipped:true,damage:{}}},ataque]};
  assert.deepEqual(mainAttacks(semDado).map(a=>a.detail),['','']);
  const semValor={getRollData:()=>({}),items:[{type:'weapon',name:'Espada',system:{equipped:true,damage:{die:'1d8'}}},ataque]};
  assert.equal(mainAttacks(semValor)[0].detail,'','@str ausente: não inventa valor');
  const erro={getRollData:()=>{throw Error('x');},items:[{type:'ability',name:'Golpe',system:{attack:{damage:'2d6 + 1 + 2'}}}]};
  assert.deepEqual(mainAttacks(erro),[{name:'Golpe',detail:'2d6+3'}]);
  assert.deepEqual(mainAttacks({}),[]);
  const muitos={items:[{type:'weapon',name:'A',system:{equipped:true,damage:{die:'1d4'}}},{type:'ability',name:'B',system:{attack:{damage:'1d6'}}},{type:'spell',name:'C',system:{attack:{damage:'3d6'}}},{type:'ability',name:'D',system:{attack:{damage:'1'}}}]};
  assert.equal(mainAttacks(muitos).length,3);
  for(const row of [...mainAttacks(comArma),...mainAttacks(semArma),...mainAttacks(semValor)])assert.doesNotMatch(`${row.name}${row.detail}`,/@/);
});

test('fórmulas: soma constantes, mantém dados e recusa o que sobra com @ ou lixo',()=>{
  assert.equal(simplifyFormula('1d8 + 3 + 2'),'1d8+5');
  assert.equal(simplifyFormula('2d6 - 1'),'2d6-1');
  assert.equal(simplifyFormula('4'),'4');
  assert.equal(simplifyFormula('1d6 + @str'),'');
  assert.equal(simplifyFormula('abc'),'');
  assert.equal(resolveFormula('@weapon + @str',{weaponDie:'1d6',rollData:{str:2}}),'1d6+2');
  assert.equal(resolveFormula('@weapon + @str',{rollData:{str:2}}),'');
  assert.equal(resolveFormula('@str',{rollData:{str:'x'}}),'');
});

test('dados do cartão e tela escapam texto da ficha',()=>{
  const actor={id:'a',name:'<i>Zé</i>',img:'x.webp',system:{level:{value:3},biography:'<p>'+'historia '.repeat(40)+'</p>'},items:[]};
  const card=tableCardData(actor,{note:'<b>nota</b>',shop:{attitude:'aliado'},dialogue:{lines:['Fala <script>']}},{place:'Alberich',roleLabel:'Mercador'});
  assert.equal(card.attitudeLabel,'Aliado');assert.equal(card.customLines,true);assert.ok(card.summary.length<=221);
  const html=renderTableCard(card);
  assert.doesNotMatch(html,/<script>|<i>Z/);assert.match(html,/&lt;script&gt;/);assert.match(html,/NV 3/);assert.match(html,/Sem ataque cadastrado/);
  assert.match(renderTableCard(tableCardData({name:'X',items:[]},{})),/texto padrão da atitude/);
});

test('falar no chat só acontece ao clicar numa fala',async()=>{
  const created=[],clicks=[];let render;
  class Dialog{constructor(o){this.o=o;this.element={querySelectorAll:()=>[{dataset:{say:'1'},addEventListener:(_t,fn)=>clicks.push(fn)}]};}addEventListener(_t,fn){render=fn;}async render(){}}
  const card=tableCardData({name:'Zé',items:[]},{dialogue:{lines:['um','dois']}});
  await openTableCard(card,{DialogV2:Dialog,chat:{create:async d=>created.push(d)}});
  render();assert.equal(created.length,0,'abrir não fala');
  clicks[0]();assert.deepEqual([created.length,created[0].speaker.alias,created[0].content],[1,'Zé','<p>dois</p>']);
  await assert.rejects(openTableCard(card,{DialogV2:null}),/janela de diálogo/);
});

test('salvar NPC guarda as falas; cartão de mesa abre pelo painel e nada é gravado',async()=>{
  const updates=[];
  const actor={id:'a',uuid:'Actor.a',name:'Zé',type:'character',img:'',items:[],ownership:{default:0},system:{level:{value:2}},flags:{quedaco:{npc:{role:'merchant',regionId:'',placeId:'',shop:{markup:1,stock:[]},forge:{enabled:false,markup:1},dialogue:{enabled:false,lines:[]}}}},async update(d){updates.push(d);}};
  const game={user:{isGM:true},actors:[actor],users:[],packs:[],folders:[],scenes:[],world:{id:'w'},settings:{get:()=>''}};
  const lib=new CampaignLibrary(game,{items:[]});
  const prev=globalThis.ui;globalThis.ui={notifications:{info(){},warn(){}}};
  try{
    await lib.saveNpc('a',{role:'merchant',dialogue:'Bom dia\n\nVolte sempre',markup:1});
    assert.deepEqual(updates[0]['flags.quedaco.npc'].dialogue,{enabled:false,lines:['Bom dia','Volte sempre']});
    await lib.saveNpc('a',{role:'merchant',markup:1});
    assert.deepEqual(updates[1]['flags.quedaco.npc'].dialogue.lines,[],'sem campo de falas, não mexe nas falas');
  }finally{globalThis.ui=prev;}
  assert.match(lib.render('npcs'),/data-op="lib-npc-table-card" data-id="a"/);
  const n=updates.length,card=lib.npcTableCard(actor);
  assert.equal(card.role,'Mercador');assert.equal(updates.length,n);
});

test('B4: todo NPC criado pelo QUEDAÇO começa sem permissão aberta aos jogadores (tokenVisible falso); só a ficha que já existia e é adotada mantém o padrão antigo',async()=>{
  const {catalogCreatedNpc}=await import('../src/adapter.mjs');
  const {initialNpcFlag}=await import('../src/npcs.mjs');
  let gravado;const actor={update:async d=>{gravado=d;}};
  await catalogCreatedNpc(actor,{role:'guard'});
  assert.equal(gravado['flags.quedaco.npc'].tokenVisible,false);
  assert.equal(initialNpcFlag({}).tokenVisible,true,'adoção de ficha existente não muda: "salvar NPC concede visão limitada"');
});
