import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTokenTalk,talkEnabled} from '../src/token-talk.mjs';
import {conversationData,openConversation,renderConversation} from '../src/panels/conversa.mjs';
import {CampaignLibrary} from '../src/library.mjs';

const falante=(extra={})=>({name:'Zé',img:'ze.webp',flags:{quedaco:{npc:{role:'merchant',dialogue:{enabled:true,lines:['um','dois']}}}},...extra});

function fixture(actor=falante()){
  const handlers=new Map(),opened=[];
  const token={actor,isVisible:true,document:{name:'Mercador',texture:{src:'token.webp'}},bounds:{contains:(x,y)=>x===10&&y===20}};
  const canvas={stage:{on:(n,f)=>handlers.set(n,f),off:(n,f)=>{if(handlers.get(n)===f)handlers.delete(n);},toLocal:p=>({x:p.x/2,y:p.y/2})},tokens:{active:true,placeables:[token]}};
  return {token,canvas,handlers,opened,click:(extra={})=>handlers.get('pointertap')?.({button:0,global:{x:20,y:40},...extra}),bind:(user={isGM:false})=>bindTokenTalk(canvas,user,(a,t)=>opened.push([a,t]))};
}

test('talkEnabled só vale com a chave ligada e nunca lança erro',()=>{
  assert.equal(talkEnabled(falante()),true);
  assert.equal(talkEnabled({flags:{quedaco:{npc:{dialogue:{enabled:false}}}}}),false);
  for(const estranho of [undefined,null,{},{flags:{quedaco:{npc:{dialogue:{enabled:'sim'}}}}}])assert.equal(talkEnabled(estranho),false);
});

test('jogador clica no token com conversa ligada e a janela é pedida; o resto não muda',()=>{
  const f=fixture();f.bind();f.click();
  assert.equal(f.opened.length,1);assert.equal(f.opened[0][1],f.token);
  for(const change of [x=>x.token.isVisible=false,x=>x.token.actor=falante({flags:{quedaco:{npc:{dialogue:{enabled:false}}}}}),x=>x.canvas.tokens.active=false]){
    const g=fixture();g.bind();change(g);g.click();assert.equal(g.opened.length,0);
  }
  const g=fixture();g.bind();for(const extra of [{button:2},{shiftKey:true},{ctrlKey:true},{altKey:true},{metaKey:true},{global:{x:500,y:500}}])g.click(extra);
  assert.equal(g.opened.length,0);
});

test('a Mestra não é afetada e a limpeza remove o ouvinte',()=>{
  const f=fixture();f.bind({isGM:true});assert.equal(f.handlers.size,0);
  const off=f.bind();off();f.click();assert.equal(f.opened.length,0);
});

test('dados da conversa: nome do token, retrato do token, personagem do jogador; ficha não é tocada',()=>{
  const actor=falante({update(){throw Error('não pode gravar');}});
  const fix=fixture(actor);
  const d=conversationData(actor,{token:fix.token,playerActor:{name:'Herói',img:'h.webp'},user:{name:'Ana'}});
  assert.deepEqual([d.npc.name,d.npc.img,d.player.name,d.lines],['Mercador','token.webp','Herói',['um','dois']]);
  assert.equal(conversationData(actor,{user:{name:'Ana',avatar:'a.webp'}}).player.img,'a.webp','sem personagem usa o avatar do usuário');
  const html=renderConversation({...d,npc:{name:'<b>X</b>',img:'x'}},0);
  assert.doesNotMatch(html,/<b>X<\/b>/);assert.match(html,/Continuar/);assert.match(renderConversation(d,1),/Encerrar/);
  assert.match(renderConversation({...d,vendor:true},1),/Abrir loja/);
});

test('a conversa avança, pula e abre a loja do módulo vendedor só no fim',async()=>{
  const abertas=[];let render;const clicks={};
  class Dialog{constructor(){this.element=null;}addEventListener(_t,fn){render=fn;}async render(){this.element=root;}async close(){this.element=null;}}
  const mkBtn=name=>({addEventListener:(_t,fn)=>{clicks[name]=fn;}});
  const content={outerHTML:''};
  const root={querySelectorAll:()=>[],querySelector:sel=>sel==='.dialog-buttons'?{setAttribute(){}}:sel==='.sy-conv'?content:sel.includes('skip')?mkBtn('skip'):sel.includes('next')?mkBtn('next'):null};
  const actor=falante({flags:{quedaco:{npc:{dialogue:{enabled:true,lines:['um','dois']}}},'quedaco-npcs-de-venda':{shop:{enabled:true,public:true,stock:[]}}}});
  const game={user:{name:'Ana',character:{name:'H',img:'h'}},modules:{get:()=>({active:true,api:{open:async a=>abertas.push(a)}})}};
  const res=await openConversation(actor,{game,DialogV2:Dialog});
  render();
  clicks.next();assert.equal(abertas.length,0,'primeira fala não abre loja');
  assert.match(content.outerHTML,/dois/);
  clicks.next();await new Promise(r=>setTimeout(r,0));assert.deepEqual(abertas,[actor]);
  await res.finish();assert.equal(abertas.length,1,'só abre uma vez');
  const avisos=[];
  const outro=await openConversation(actor,{game:{...game,modules:{get:()=>({active:false})}},DialogV2:Dialog,notify:{warn:m=>avisos.push(m)}});
  await outro.finish();assert.match(avisos[0],/não está ativo/);
  await assert.rejects(openConversation(actor,{game,DialogV2:null}),/janela de diálogo/);
});

test('editor mostra o aviso de segredo e a chave da conversa; salvar guarda a chave sem apagar as falas',async()=>{
  const updates=[];
  const actor={id:'a',uuid:'Actor.a',name:'Zé',type:'character',img:'',items:[],ownership:{default:0},system:{level:{value:2}},flags:{quedaco:{npc:{role:'extra',regionId:'',placeId:'',shop:{stock:[]},forge:{enabled:false,markup:1},dialogue:{enabled:false,lines:['oi']}}}},async update(d){updates.push(d);}};
  const lib=new CampaignLibrary({user:{isGM:true},actors:[actor],users:[],packs:[],folders:[],scenes:[],world:{id:'w'},settings:{get:()=>''}},{items:[]});
  lib.state.npcActor='a';
  const html=lib.render('npcs');
  assert.match(html,/name="npcDialogueEnabled"/);assert.match(html,/qualquer pessoa com login pode ler/);
  assert.match(html,/chegam ao navegador de todos os jogadores/);
  const prev=globalThis.ui;globalThis.ui={notifications:{info(){},warn(){}}};
  try{await lib.saveNpc('a',{role:'extra',dialogueEnabled:true,markup:1});}finally{globalThis.ui=prev;}
  assert.deepEqual(updates[0]['flags.quedaco.npc'].dialogue,{enabled:true,lines:['oi']});
});
