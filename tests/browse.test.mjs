import test from 'node:test';
import assert from 'node:assert/strict';
import {filterRows,newBrowseState,pageOf,renderResults} from '../src/panels/browse.mjs';

const rows=Array.from({length:65},(_,i)=>({id:`r${i}`,name:`Bicho ${String(i).padStart(2,'0')}`,sort:{name:`Bicho ${String(i).padStart(2,'0')}`,nd:i%10},facets:{nd:i%10,tipo:i%2?'Fera':'Monstro'},cells:['x']}));

test('filtra por faixa, tipo e busca sem acento',()=>{
  const state=newBrowseState();
  state.filters={ndMin:'3',ndMax:'4',tipo:'Fera'};
  assert.ok(filterRows(rows,state).every(row=>row.facets.nd===3&&row.facets.tipo==='Fera'));
  state.filters={};state.query='bicho07';
  assert.deepEqual(filterRows(rows,state).map(row=>row.id),['r7']);
});

test('só uma página vai para a tela e só a linha aberta monta detalhe',()=>{
  const state=newBrowseState();state.page=99;state.open='r64';
  assert.equal(pageOf(rows.length,state).page,2);
  let builds=0;
  const html=renderResults({key:'k',rows,columns:[{label:'Nome',sort:'name'}],grid:'1fr',detail:()=>{builds++;return 'detalhe';}},state);
  assert.equal((html.match(/class="sy-brow-main"/g)??[]).length,5);
  assert.equal(builds,1);
});

test('região junta livro, ficha, local e marcas da Mestra',async()=>{
  const {monsterRegions,bookMonster}=await import('../src/monster-region.mjs');
  const {filterCreatures}=await import('../src/battle-generator.mjs');
  const places=[{id:'alberich',regionId:'thurthur'}];
  assert.deepEqual(monsterRegions({id:'x',monster:{placeId:'alberich'}},{habitats:{x:['huma']}},places),['thurthur','huma']);
  assert.ok(bookMonster('kraken'));
  const creatures=[{name:'A',regions:['huma'],nd:1,archetypes:[]},{name:'B',regions:[],nd:1,archetypes:[]}];
  assert.deepEqual(filterCreatures(creatures,{region:'huma'}).map(c=>c.name),['A']);
  assert.deepEqual(filterCreatures(creatures,{region:'none'}).map(c=>c.name),['B']);
});
