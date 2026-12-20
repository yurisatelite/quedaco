import test from 'node:test';
import assert from 'node:assert/strict';
import {basicBiography,planCompletion,planNpcCompletion} from '../src/npc-complete.mjs';
import {buildUndo,parseUndo,undoUpdates} from '../src/npc-batch-guard.mjs';
import {CampaignLibrary} from '../src/library.mjs';

const ctx={placeName:id=>id==='alberich'?'Alberich':'',regionOf:id=>id==='alberich'?'thurthur':''};
const ficha=(id,extra={})=>({id,uuid:`Actor.${id}`,name:`NPC ${id}`,type:'character',hasPlayerOwner:false,img:'retrato.webp',prototypeToken:{texture:{src:'icons/svg/mystery-man.svg'}},items:[],system:{level:{value:2},biography:''},
  flags:{quedaco:{npc:{role:'extra',regionId:'',placeId:'',shop:{stock:[]},forge:{enabled:false,markup:1}}}},...extra});

test('biografia curta usa só fatos da ficha e escapa texto',()=>{
  assert.equal(basicBiography({name:'Zé',roleLabel:'Mercador',placeName:'Alberich'}),'<p>Zé atua como mercador em Alberich. A Mestra ainda não escreveu mais sobre esta pessoa.</p>');
  assert.equal(basicBiography({name:'Zé'}),'','sem papel nem local não escreve nada');
  assert.match(basicBiography({name:'<b>X</b>',roleLabel:'Guarda'}),/&lt;b&gt;/);
});

test('só preenche o que está vazio: token, papel, local, biografia e falas',()=>{
  const a=ficha('a',{name:'Zé, o mercador de Alberich',system:{level:{value:2},biography:''}});
  const row=planNpcCompletion(a,ctx);
  assert.deepEqual(Object.keys(row.after).sort(),['biografia','falas','local','papel','token']);
  assert.equal(row.update['flags.quedaco.npc'].role,'merchant');
  assert.equal(row.update['flags.quedaco.npc'].placeId,'alberich');assert.equal(row.update['flags.quedaco.npc'].regionId,'thurthur');
  assert.equal(row.update['prototypeToken.texture.src'],'retrato.webp');
  assert.match(row.update['system.biography'],/mercador em Alberich/);
  assert.equal(row.update['flags.quedaco.npc'].dialogue.lines.length,3);
});

test('o que já está preenchido nunca é tocado; ficha completa vira null',()=>{
  const a=ficha('b',{prototypeToken:{texture:{src:'token.webp'}},system:{level:{value:2},biography:'<p>Texto da Mestra.</p>'},
    flags:{quedaco:{npc:{role:'guard',regionId:'thurthur',placeId:'alberich',dialogue:{lines:['Oi']}}}}});
  assert.equal(planNpcCompletion(a,ctx),null);
  const parcial=ficha('c',{flags:{quedaco:{npc:{role:'smith',regionId:'x',placeId:'y',dialogue:{lines:['Oi']}}}},system:{level:{value:1},biography:'<p>Mestra.</p>'}});
  const row=planNpcCompletion(parcial,ctx);
  assert.deepEqual(Object.keys(row.after),['token'],'só o token, que estava vazio');
  assert.equal(row.update['flags.quedaco.npc'],undefined);
});

test('ficha sem retrato real não copia imagem padrão para o token',()=>{
  const a=ficha('d',{img:'icons/svg/mystery-man.svg'});
  assert.equal(planNpcCompletion(a,ctx)?.update['prototypeToken.texture.src'],undefined);
});

test('piloto limita a 3 fichas e pula as que estão completas',()=>{
  const completa=ficha('z',{prototypeToken:{texture:{src:'t.webp'}},system:{level:{value:2},biography:'<p>x</p>'},flags:{quedaco:{npc:{role:'guard',regionId:'r',placeId:'p',dialogue:{lines:['a']}}}}});
  const lista=[completa,...['1','2','3','4','5'].map(id=>ficha(id,{name:`Guarda ${id} de Alberich`}))];
  assert.equal(planCompletion(lista,ctx,{limit:3}).length,3);
  assert.equal(planCompletion(lista,ctx).length,5);
});

test('desfazer devolve cada campo; ficha sem marca volta a ficar sem marca',()=>{
  const marcada=ficha('m',{name:'Guarda de Alberich'});
  const solta=ficha('s',{name:'Guarda de Alberich'});delete solta.flags;
  const rows=[planNpcCompletion(marcada,ctx),planNpcCompletion(solta,ctx)];
  const undo=parseUndo(JSON.stringify(buildUndo('complete',rows)));
  const {updates}=undoUpdates(undo);
  const m=updates.find(u=>u._id==='m'),s=updates.find(u=>u._id==='s');
  assert.equal(m['flags.quedaco.npc.role'],'extra');assert.equal(m['prototypeToken.texture.src'],'icons/svg/mystery-man.svg');assert.equal(m['system.biography'],'');
  assert.equal(s['flags.quedaco.-=npc'],null);assert.ok(!Object.keys(s).some(k=>k.startsWith('flags.quedaco.npc')));assert.equal(s['system.biography'],'');
});

test('no painel: piloto grava só 3 fichas, baixa o desfazer antes, e cancelar não grava',async()=>{
  const updates=[],downloads=[];let sim=true;
  const prev={foundry:globalThis.foundry,Actor:globalThis.Actor,ui:globalThis.ui};
  globalThis.foundry={applications:{api:{DialogV2:{confirm:async()=>sim}}},utils:{saveDataToFile:(d,t,n)=>downloads.push(n)}};
  globalThis.Actor={updateDocuments:async d=>{updates.push(...d);}};globalThis.ui={notifications:{info(){},warn(){}}};
  try{
    const actors=['1','2','3','4','5'].map(id=>ficha(id,{name:`Guarda ${id} de Alberich`}));
    const lib=new CampaignLibrary({user:{isGM:true},actors,users:[],packs:[],folders:[],scenes:[],world:{id:'w'},settings:{get:()=>''}},{items:[]});
    sim=false;assert.equal(await lib.runGuardedBatch('complete',{pilot:true}),0);assert.deepEqual([updates.length,downloads.length],[0,0]);
    sim=true;assert.equal(await lib.runGuardedBatch('complete',{pilot:true}),3);
    assert.equal(updates.length,3);assert.match(downloads[0],/desfazer-complete/);
    await assert.rejects(new CampaignLibrary({user:{isGM:false},actors:[]},{items:[]}).runGuardedBatch('complete',{}),/somente para o mestre/);
  }finally{Object.assign(globalThis,prev);for(const k of Object.keys(prev))if(prev[k]===undefined)delete globalThis[k];}
});

test('sem retrato real, usa a foto da pasta de imagens e copia para o token', () => {
  const actor={id:'a',name:'Mara',img:'icons/svg/mystery-man.svg',prototypeToken:{texture:{src:'icons/svg/mystery-man.svg'}},system:{biography:'<p>x</p>'},flags:{}};
  const row=planNpcCompletion(actor,{portraitFor:()=>'m/npcs/mara.webp'});
  assert.equal(row.update.img,'m/npcs/mara.webp');
  assert.equal(row.update['prototypeToken.texture.src'],'m/npcs/mara.webp');
  assert.equal(row.undoBefore.img,'icons/svg/mystery-man.svg');
  const sem=planNpcCompletion(actor,{portraitFor:()=>''});
  assert.equal(sem?.update?.img,undefined);
});
