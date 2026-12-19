import test from 'node:test';
import {expandDotted} from './fake-expand.mjs';
import assert from 'node:assert/strict';
import {ENRICH_FLAG} from '../src/monster-enrich.mjs';
import {STAGES,planStage,applyRow,undoRow,runStage} from '../src/monster-enrich-stages.mjs';
import {lootData,planLoot,applyLoot,applyLootBatch,undoLoot,lootPilotDone,LOOT_FOLDER,lootCsv} from '../src/monster-loot.mjs';

const {default:campo}=await import('../src/dados/campo-monstros.mjs');
const norm=(l,m)=>({user:{isGM:true},actors:l,...m});
function actor(id,bio,sourceName=id){
  const a={id,_id:id,name:id,type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e',sourceName}},system:{hierarchy:'complex',biography:bio},items:[]};
  a.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=a;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=expandDotted(structuredClone(v));}};
  return a;
}
const mk=l=>{l.get=id=>l.find(a=>a.id===id);return l;};

test('dados: todo monstro tem texto próprio completo e sem cenário, link ou preço',()=>{
  const keys=Object.keys(campo);assert.ok(keys.length>=320);
  for(const [k,o] of Object.entries(campo)){
    assert.ok(o.comportamento.length>=20&&o.quer.length>=10&&o.origem.length>=20,k);
    assert.equal(o.ganchos.length,2,k);assert.equal(o.espolio.length,6,k);
    assert.ok(!/https?:|Opath|Forgotten|Faerûn|(?<![\p{L}])PO(?![\p{L}])|\d+\s*(po|pp|moedas? de ouro)(?![\p{L}])/iu.test(JSON.stringify(o)),k);
  }
});
test('história: só troca os "—" e "Não informado"; exige a ficha de campo; guarda a biografia antiga; desfaz',async()=>{
  await STAGES.story.load();
  const bio='<section class="quedaco-ficha-campo"><p><strong>Comportamento:</strong> —</p><p><strong>O que quer:</strong> —</p><p><strong>Ganchos:</strong> —</p><p><strong>Táticas:</strong> escrevi eu</p></section><ul><li><strong>Comportamento:</strong> Não informado — preencher durante a preparação.</li></ul>';
  const a=actor('Wolf',bio),sem=actor('Wolf2','<p>sem ficha</p>','Wolf'),g=norm(mk([a,sem]));
  const rows=planStage(g,'story',null);
  assert.equal(rows.find(r=>r.actorId==='Wolf2').status,'ok');
  assert.match(rows.find(r=>r.actorId==='Wolf2').note,/Ficha de campo/);
  await applyRow(g,'story',rows.find(r=>r.actorId==='Wolf'));
  assert.match(a.system.biography,/<strong>Origem:<\/strong>/);
  assert.match(a.system.biography,/Táticas:<\/strong> escrevi eu/);
  assert.ok(!a.system.biography.includes('Comportamento:</strong> —'));
  assert.equal(planStage(g,'story',null).find(r=>r.actorId==='Wolf').status,'ok');
  await undoRow(g,'story',a);
  assert.equal(a.system.biography,bio);
});

function lootGame(actors){
  const tables=[];tables.get=id=>tables.find(t=>t.id===id);
  const folders=[];
  globalThis.Folder={create:async d=>{const f={id:`f${folders.length+1}`,...d};folders.push(f);return f;}};
  globalThis.RollTable={create:async d=>{const t={id:`t${tables.length+1}`,...structuredClone(d),delete:async()=>{tables.splice(tables.indexOf(t),1);}};t.results=d.results.map(r=>({...r}));tables.push(t);return t;}};
  return {game:{user:{isGM:true},actors:mk(actors),tables,folders},tables,folders};
}
test('espólio: ensaio não cria; piloto de 3; "todas" só depois; cria tabela de 6 resultados na pasta própria; desfaz só as não editadas',async()=>{
  lootData.set(campo);
  const names=Object.keys(campo).slice(0,6),actors=names.map(n=>actor(n,'',n));
  const {game,tables,folders}=lootGame(actors);
  const rows=planLoot(game);
  assert.equal(tables.length,0);assert.equal(rows.filter(r=>r.status==='criar').length,6);
  await assert.rejects(()=>applyLootBatch(game,rows),/piloto/i);
  const pilot=await applyLootBatch(game,rows,{limit:3});
  assert.equal(pilot.filter(r=>r.status==='aplicado').length,3);
  assert.equal(tables.length,3);assert.equal(folders[0].name,LOOT_FOLDER);assert.equal(folders[0].type,'RollTable');
  assert.equal(tables[0].results.length,6);assert.equal(tables[0].formula,'1d6');
  assert.deepEqual(tables[0].results.map(r=>r.range[0]),[1,2,3,4,5,6]);
  assert.equal(lootPilotDone(game),true);
  const rest=await applyLootBatch(game,planLoot(game));
  assert.equal(rest.length,3);assert.equal(tables.length,6);
  assert.equal(planLoot(game).filter(r=>r.status==='ok').length,6);
  // você editou uma tabela: desfazer a mantém
  tables[0].results[0].text='editado por mim';
  const out=await undoLoot(game);
  assert.deepEqual(out,{removed:5,kept:1});
  assert.equal(tables.length,1);
  assert.match(lootCsv(planLoot(game)),/"ficha";"situacao"/);
});
test('espólio pelo painel: runStage("loot:...") passa pelo mesmo caminho',async()=>{
  const names=Object.keys(campo).slice(0,2),actors=names.map(n=>actor(n,'',n));
  const {game,tables}=lootGame(actors);const state={};
  await runStage(state,game,'loot:plan',{},{notify:()=>{}});
  assert.equal(state.stages.loot.summary.criar,2);
  await runStage(state,game,`loot:one:${names[0]}`,{},{notify:()=>{}});
  assert.equal(tables.length,1);
});
