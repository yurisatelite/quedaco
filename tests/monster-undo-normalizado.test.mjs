import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGES,planStage,applyRow,undoRow} from '../src/monster-enrich-stages.mjs';

// O Foundry reescreve o HTML ao salvar (& vira &amp;) e completa objetos com campos padrão.
const normalize=v=>typeof v==='string'&&v.startsWith('<')?v.replace(/&(?!amp;|lt;|gt;|quot;|nbsp;|#)/g,'&amp;'):v&&typeof v==='object'&&'terms' in v?{...v,consumeResource:false}:v;
const put=(target,path,value)=>{const keys=path.split('.'),last=keys.pop();const at=keys.reduce((o,k)=>o[k]??={},target);if(last.startsWith('-='))delete at[last.slice(2)];else at[last]=value&&typeof value==='object'&&!Array.isArray(value)&&!('terms' in value)?{...value}:normalize(value);};
function fakeActor(items){
  const actor={id:'a1',name:'Ghast',type:'npc',system:{hierarchy:'simple',biography:''},items,flags:{quedaco:{convertedFrom:'dnd5e',sourceName:'Ghast'}},
    async update(patch){for(const [p,v] of Object.entries(patch))put(actor,p,v);},
    async updateEmbeddedDocuments(_type,list){for(const {_id,...patch} of list)for(const [p,v] of Object.entries(patch))put(items.find(i=>i.id===_id),p,v);}};
  return actor;
}
const gameOf=actor=>({user:{isGM:true},actors:Object.assign([actor],{get:()=>actor})});

test('desfazer devolve o texto original mesmo quando o Foundry reescreve o HTML ao salvar',async()=>{
  const en='The ghast bites for piercing damage.',old=STAGES.texts.data;STAGES.texts.data=null;await STAGES.texts.load();
  const {textUnit}=await import('../src/monster-enrich.mjs');
  STAGES.texts.data={[textUnit(en).key]:'O lívido morde. A & B.'};
  try{
    const item={id:'i1',type:'ability',name:'Mordida',system:{description:{value:`<p>${en}</p>`},effect:{descriptive:''},rolls:{}},flags:{}},actor=fakeActor([item]),game=gameOf(actor);
    const [row]=planStage(game,'texts');assert.equal(row.status,'ajustar');
    await applyRow(game,'texts',row);assert.match(item.system.description.value,/lívido.*&amp;/);
    const result=await undoRow(game,'texts',actor);
    assert.deepEqual(result,{restored:1,kept:0});assert.equal(item.system.description.value,`<p>${en}</p>`);
  }finally{STAGES.texts.data=old;}
});
test('desfazer das curas apaga a rolagem mesmo quando o Foundry completa o objeto',async()=>{
  const item={id:'i1',type:'ability',name:'Toque',system:{activation:{type:'action'},description:{value:'<p>The target regains 12 (2d8 + 3) hit points.</p>'},effect:{},rolls:{}},flags:{}},actor=fakeActor([item]),game=gameOf(actor);
  const [row]=planStage(game,'heal');assert.equal(row.status,'ajustar');
  await applyRow(game,'heal',row);assert.ok(item.system.rolls.healRoll000001);
  assert.equal((await undoRow(game,'heal',actor)).restored,1);assert.deepEqual(item.system.rolls,{});
});
test('o que a Mestra editou depois continua protegido do desfazer',async()=>{
  const item={id:'i1',type:'ability',name:'Toque',system:{activation:{type:'action'},description:{value:'<p>The target regains 12 (2d8 + 3) hit points.</p>'},effect:{},rolls:{}},flags:{}},actor=fakeActor([item]),game=gameOf(actor);
  await applyRow(game,'heal',planStage(game,'heal')[0]);item.system.rolls.healRoll000001={...item.system.rolls.healRoll000001,label:'Minha cura'};
  await assert.rejects(undoRow(game,'heal',actor),/mudou/);
});
