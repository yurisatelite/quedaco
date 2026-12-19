import test from 'node:test';
import assert from 'node:assert/strict';
import {ENRICH_FLAG,hashValue,PILOT_SIZE} from '../src/monster-enrich.mjs';
import {parseDamageModifiers,planStage,summarizeStage,applyRow,applyStageBatch,undoRow,stagePilotDone,stageRowsToCsv,runStage} from '../src/monster-enrich-stages.mjs';

function actor(id,{name=id,flags={},system={}}={}){
  const a={id,_id:id,name,type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e',sourceName:name,...flags}},items:[],
    system:{hierarchy:'complex',resources:{hp:{max:50}},dr:3,modifiers:{damage:{taken:{fire:'normal',cold:'normal',mundane:'normal',poison:'normal'}},condition:{imune:[]}},skills:{perc:{value:0},stea:{value:0},fitn:{value:0}},languages:[],...system}};
  a.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=a;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=structuredClone(v);}};
  return a;
}
const game=(actors,gm=true)=>{const l=actors.slice();l.get=id=>actors.find(a=>a.id===id);return {user:{isGM:gm},actors:l,settings:{get:()=>null}};};
const SRD=[{name:'Wolf',damage_resistances:'cold; bludgeoning, piercing, and slashing from nonmagical attacks',damage_immunities:'poison',damage_vulnerabilities:'fire',condition_immunities:'poisoned, charmed',skills:{perception:13,stealth:4},languages:'Common, Giant',strength:10,dexterity:10,constitution:10,intelligence:3,wisdom:12,charisma:6,challenge_rating:'1'},{name:'Rock',damage_resistances:'damage from spells'}];

test('resistência não vira o tipo físico quando é só "não mágico"; o que não cabe vai para as notas',()=>{
  const r=parseDamageModifiers('cold; bludgeoning, piercing, and slashing from nonmagical attacks');
  assert.deepEqual(r.types,['cold','mundane']);
  assert.deepEqual(parseDamageModifiers('damage from spells').notes.length,1);
  assert.deepEqual(parseDamageModifiers('piercing from magic weapons wielded by good creatures').types,[]);
  assert.match(parseDamageModifiers('cold; bludgeoning from nonmagical attacks not made with silvered weapons').notes[0],/aproximado/);
});

test('ensaio de resistências: preenche vazio/padrão, respeita editado, não grava nada',()=>{
  const a=actor('Wolf'),b=actor('Wolf2',{name:'Wolf'});b.system.modifiers.damage.taken.fire='imunity'; // você editou
  b.id='w2';
  const g=game([a,b,actor('Rock'),actor('Nada')]);
  const rows=planStage(g,'resist',SRD);
  const wolf=rows.find(r=>r.actorId==='Wolf');
  assert.equal(wolf.status,'ajustar');
  assert.deepEqual(wolf.changes.map(c=>c.path).sort(),['system.languages','system.modifiers.condition.imune','system.modifiers.damage.taken.cold','system.modifiers.damage.taken.fire','system.modifiers.damage.taken.mundane','system.modifiers.damage.taken.poison','system.skills.perc.value','system.skills.stea.value'].sort());
  assert.equal(wolf.changes.find(c=>c.path==='system.languages').to.join(),'common');
  const edited=rows.find(r=>r.actorId==='w2');
  assert.ok(edited.skipped.some(s=>s.path==='system.modifiers.damage.taken.fire'));
  assert.ok(!edited.changes.some(c=>c.path==='system.modifiers.damage.taken.fire'));
  assert.equal(rows.find(r=>r.actorId==='Nada').status,'sem-fonte');
  assert.deepEqual(a.system.languages,[]); // ensaio não escreve
  assert.equal(summarizeStage(rows).faltando,2);
});

test('aplicar grava só os campos do ensaio, guarda o antes e desfaz campo a campo',async()=>{
  const a=actor('Wolf');a.system.modifiers.condition.imune=['prone'];
  const g=game([a]);
  const [row]=planStage(g,'resist',SRD);
  await applyRow(g,'resist',row);
  assert.equal(a.system.modifiers.damage.taken.poison,'imunity');
  assert.equal(a.system.modifiers.damage.taken.fire,'vulnerability');
  assert.deepEqual(a.system.modifiers.condition.imune,['prone','charmed','poisoned']);
  assert.equal(a.system.skills.perc.value,1);
  assert.equal(a.system.resources.hp.max,50);assert.equal(a.system.dr,3);
  const step=a.flags.quedaco[ENRICH_FLAG].steps.resist;
  assert.equal(step.status,'feito');assert.equal(step.before['system.skills.perc.value'],0);
  // você muda o fogo depois; desfazer devolve o resto e preserva a sua mudança
  a.system.modifiers.damage.taken.fire='resistance';
  const out=await undoRow(g,'resist',a);
  assert.equal(out.kept,1);
  assert.equal(a.system.modifiers.damage.taken.fire,'resistance');
  assert.equal(a.system.modifiers.damage.taken.poison,'normal');
  assert.deepEqual(a.system.modifiers.condition.imune,['prone']);
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.resist.status,'parcial');
});

test('ficha mudou entre ensaio e aplicação: recusa; jogador não pode',async()=>{
  const a=actor('Wolf'),g=game([a]);
  const [row]=planStage(g,'resist',SRD);
  a.system.skills.perc.value=2;
  await assert.rejects(()=>applyRow(g,'resist',row),/mudou depois do ensaio/);
  assert.throws(()=>planStage(game([a],false),'resist',SRD),/Mestra/);
  assert.throws(()=>planStage(g,'resist',[]),/fonte/i);
});

test('piloto: 3 fichas; "todas" só depois; erro numa não para as outras; CSV e painel (runStage)',async()=>{
  const actors=['A','B','C','D','E'].map(n=>actor(n,{name:'Wolf'}));
  actors.forEach((x,i)=>{x.id=`id${i}`;});
  const g=game(actors);
  const state={},notes=[];let csv='';
  await runStage(state,g,'resist:plan',{text:JSON.stringify(SRD)},{notify:t=>notes.push(t)});
  assert.equal(state.stages.resist.summary.faltando,5);
  await assert.rejects(()=>runStage(state,g,'resist:apply',{}),/piloto/i);
  await runStage(state,g,'resist:pilot',{},{notify:t=>notes.push(t)});
  assert.equal(stagePilotDone(g,'resist'),true);
  assert.equal(state.stages.resist.summary.faltando,5-PILOT_SIZE);
  actors.find(x=>x.system.languages.length===0).update=async()=>{throw Error('falhou de propósito');};
  await runStage(state,g,'resist:apply',{},{notify:t=>notes.push(t)});
  assert.match(state.stages.resist.message,/com erro: /);
  await runStage(state,g,'resist:list',{},{baixar:(c)=>{csv=c;}});
  assert.ok(csv.split('\n').length>=6);
  await runStage(state,g,'resist:undo',{},{notify:t=>notes.push(t)});
  assert.ok(actors.filter(x=>x.system.languages.length).length===0);
});
