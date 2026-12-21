import test from 'node:test';
import assert from 'node:assert/strict';
import {fromLegacySheet,mergeSources,resolveSources} from '../src/monster-sources.mjs';
import {planStage} from '../src/monster-enrich-stages.mjs';
import {planSize} from '../src/monster-enrich.mjs';

// Formato que o QUEDAÇO - GERADOR guarda no mundo (planilha "meta / Armor Class / ...").
const YETI={name:'Yeti',meta:'Large monstrosity, chaotic evil','Armor Class':'12','Damage Immunities':'Cold','Condition Immunities':'Frightened',Skills:'Perception +3, Stealth +3',Languages:'Yeti',Challenge:'3 (700 XP)'};
const npc=(id,name)=>({id,name,type:'npc',system:{hierarchy:'simple',size:'med',modifiers:{damage:{taken:{}},condition:{imune:[]}},skills:{},languages:[]},prototypeToken:{width:1,height:1},items:[],flags:{quedaco:{convertedFrom:'dnd5e',sourceName:name}}});
const gameWith=(cache,actors)=>({user:{isGM:true},actors,settings:{get:()=>cache}});

test('ficha no formato guardado pelo GERADOR vira fonte com tamanho e defesas',()=>{
  const out=fromLegacySheet(YETI);
  assert.equal(out.size,'Large');assert.equal(out.type,'monstrosity');assert.equal(out.alignment,'chaotic evil');
  assert.equal(out.damage_immunities,'Cold');assert.equal(out.condition_immunities,'Frightened');
  assert.equal(out.skills,'Perception +3, Stealth +3');assert.equal(out.languages,'Yeti');assert.equal(out.challenge_rating,'3');
});
test('fonte que já está no formato Open5e passa intacta',()=>{const s={name:'Wolf',size:'Medium'};assert.equal(fromLegacySheet(s),s);});
test('o SRD embutido ganha do cache e o cache só acrescenta quem falta',()=>{
  const merged=mergeSources([{name:'Wolf',size:'Medium'}],[{name:'Wolf',meta:'Huge beast, unaligned'},YETI]);
  assert.deepEqual(merged.map(m=>[m.name,m.size]),[['Wolf','Medium'],['Yeti','Large']]);
});
test('sem arquivo, tamanho e resistências saem mesmo com o cache antigo ou sem cache',async()=>{
  for(const cache of [[YETI,{name:'Adult Black Dragon',meta:'Huge dragon, chaotic evil'}],null]){
    const game=gameWith(cache,[npc('a','Adult Black Dragon')]);
    const sources=await resolveSources(game);
    assert.ok(sources.length>=322);
    const [size]=planSize(game,sources);assert.equal(size.status,'ajustar');assert.equal(size.targetSize,'huge');
    const [resist]=planStage(game,'resist',sources);assert.equal(resist.status,'ajustar');assert.match(resist.note,/ácido|acid/i);
  }
});
test('arquivo escolhido pela Mestra continua valendo, nos dois formatos',async()=>{
  const sources=await resolveSources(gameWith(null,[]),{text:JSON.stringify([YETI])});
  assert.equal(sources.length,1);assert.equal(sources[0].size,'Large');
});
