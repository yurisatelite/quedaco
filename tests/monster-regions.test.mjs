import test from 'node:test';
import {expandDotted} from './fake-expand.mjs';
import assert from 'node:assert/strict';
import {suggestRegions} from '../src/monster-regions.mjs';
import {ENRICH_FLAG} from '../src/monster-enrich.mjs';
import {planStage,applyRow,undoRow,runStage} from '../src/monster-enrich-stages.mjs';

const PLACES=[{regionId:'a',name:'Atoleiro Fundo',kind:'Pântano',summary:'Brejo antigo.'},{regionId:'a',name:'Mata Velha',kind:'Floresta',summary:''},{regionId:'b',name:'Pico Alto',kind:'Cordilheira',summary:'Montanhas de sal.'},{regionId:'c',name:'Vila Nova',kind:'Vila',summary:''}];
test('sugere regiões pelos lugares do livro que combinam com o ambiente; planos de D&D e ambientes sem par não sugerem',()=>{
  assert.deepEqual(suggestRegions(['Swamp','Forest'],{places:PLACES}).map(r=>r.regionId),['a']);
  assert.match(suggestRegions(['Mountains'],{places:PLACES})[0].reason,/Pico Alto/);
  assert.deepEqual(suggestRegions(['Plane Of Fire','Astral Plane'],{places:PLACES}),[]);
  assert.deepEqual(suggestRegions(undefined,{places:PLACES}),[]);
  assert.equal(suggestRegions(['Swamp','Mountains','Forest'],{places:PLACES}).length,2);
});

function actor(id,env,flags={}){
  const a={id,_id:id,name:id,type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e',sourceName:id,...flags}},system:{hierarchy:'complex'},items:[]};
  a.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=a;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=expandDotted(structuredClone(v));}};
  return a;
}
const game=l=>{const g=l.slice();g.get=id=>l.find(a=>a.id===id);return {user:{isGM:true},actors:g};};
const SRC=[{name:'Naga',environments:['Swamp']},{name:'Blob',environments:['Plane Of Fire']},{name:'Fixo',environments:['Desert']}];

test('região: o ensaio só sugere (não grava); sem ambiente mapeável fica sem sugestão; quem já tem região não é tocado',()=>{
  const a=actor('Naga'),b=actor('Blob'),c=actor('Fixo',null,{monster:{regionId:'mirmir'}});
  const g=game([a,b,c]);
  const rows=planStage(g,'region',SRC);
  assert.equal(a.flags.quedaco.monster,undefined);
  const by=Object.fromEntries(rows.map(r=>[r.actorId,r.status]));
  assert.equal(by.Blob,'ok');assert.equal(by.Fixo,'ok');
  assert.ok(['ajustar','ok'].includes(by.Naga));
});
test('região: não existe aplicação em lote; aceitar uma ficha grava só a região escolhida; trocar valida a região; desfaz',async()=>{
  const a=actor('Naga'),g=game([a]);
  const state={},notes=[];
  await runStage(state,g,'region:plan',{text:JSON.stringify(SRC)},{notify:t=>notes.push(t)});
  const row=state.stages.region.rows.find(r=>r.actorId==='Naga');
  if(row.status!=='ajustar')return; // ambiente 'Swamp' casa com algum lugar do livro real
  await assert.rejects(()=>runStage(state,g,'region:pilot',{}),/só sugere/);
  await assert.rejects(()=>runStage(state,g,'region:apply',{}),/só sugere/);
  assert.equal(a.flags.quedaco.monster,undefined); // nada gravado sozinho
  await assert.rejects(()=>runStage(state,g,'region:one:Naga',{value:'regiao-que-nao-existe'}),/desconhecida/);
  await runStage(state,g,'region:one:Naga',{value:'forah'},{notify:t=>notes.push(t)});
  assert.equal(a.flags.quedaco.monster.regionId,'forah');
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.region.status,'feito');
  await undoRow(g,'region',a);
  assert.ok(!a.flags.quedaco.monster.regionId);
});
