import test from 'node:test';
import assert from 'node:assert/strict';
import {assessMonster,assessAll,assessCsv} from '../src/monster-completeness.mjs';
import {runStage} from '../src/monster-enrich-stages.mjs';

const mk=(over={})=>({id:'a',name:'Lobo',img:'modules/x/lobo.webp',type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e',sourceName:'Wolf',monster:{regionId:'r1'}}},prototypeToken:{width:1},
  system:{hierarchy:'complex',archetype:['brute'],size:'lg',resources:{hp:{max:40}},biography:'<section class="quedaco-ficha-campo">x</section>'},
  items:[{type:'hierarchy',name:'Complexo'},{type:'archetype',name:'Bruto'},{type:'ability',name:'Mordida',system:{activation:{type:'action'},rolls:{a:{}}}}],...over});
test('nível Completo e nível Extra (com espólio)',()=>{
  assert.equal(assessMonster(mk()).level,'completo');
  const extra=mk();extra.items.push({type:'loot',name:'Couro'});
  assert.equal(assessMonster(extra).level,'extra');
});
test('Incompleto lista o que falta; Básico quando só falta o extra de Completo',()=>{
  const a=mk({img:'icons/svg/mystery-man.svg',items:[{type:'ability',name:'x',system:{activation:{type:'action'},rolls:{}}}]});a.system.size='med';
  const r=assessMonster(a);
  assert.equal(r.level,'incompleto');
  for(const t of ['imagem própria','item de hierarquia','item de arquétipo','ataque com rolagem'])assert.ok(r.missing.some(m=>m.startsWith(t)),t);
  assert.ok(r.warnings.some(w=>w.startsWith('tamanho')));
  const b=mk();b.flags.quedaco.monster=undefined;b.system.biography='sem ficha';
  const rb=assessMonster(b);assert.equal(rb.level,'basico');assert.deepEqual(rb.missing,['ficha de campo na biografia','região']);
});
test('Simples com PV alto é aviso (decisão sua), não falha; nome ainda em inglês impede Completo',()=>{
  const a=mk();a.system.hierarchy='simple';a.system.resources.hp.max=30;
  assert.ok(assessMonster(a).warnings.some(w=>/Simples/.test(w)));
  const b=mk({name:'Wolf'});assert.ok(assessMonster(b).missing.includes('nome em português'));
});
test('conferir pelo painel não grava nada e exporta CSV',async()=>{
  const actors=[mk(),mk({id:'b',name:'Wolf'})];
  const g={user:{isGM:true},actors:actors};let csv='';const state={};
  await runStage(state,g,'completeness:plan',{},{notify:()=>{}});
  assert.equal(state.completeness.total,2);
  await runStage(state,g,'completeness:list',{},{baixar:c=>{csv=c;}});
  assert.equal(csv.split('\n').length,3);
  assert.equal(assessAll(g).counts.completo,1);
  assert.match(assessCsv(state.completeness.rows),/Lobo/);
});
