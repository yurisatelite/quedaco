import test from 'node:test';
import assert from 'node:assert/strict';
import {actorChangeAffectsPanel,actorIsPanelRelevant,createRefreshScheduler,flatKeys} from '../src/panel-refresh.mjs';

const npc={id:'a',type:'character',name:'N',flags:{quedaco:{npc:{role:'guard'}}}};
const jogador={id:'p',type:'character',name:'P',flags:{}};
const monstro={id:'m',type:'npc',name:'M',flags:{}};
const guilda={id:'g',type:'guild',name:'G',flags:{}};

test('flatKeys achata o diff do Foundry',()=>{
  assert.deepEqual(flatKeys({system:{resources:{hp:{value:3}}},name:'x'}).sort(),['name','system.resources.hp.value']);
  assert.deepEqual(flatKeys({'flags.quedaco.-=npc':null}),['flags.quedaco.-=npc']);
  assert.deepEqual(flatKeys({flags:{quedaco:{npc:{}}}}),['flags.quedaco.npc']);
});

test('dano e recursos de qualquer ator não refazem o painel',()=>{
  for(const actor of [npc,monstro,guilda])assert.equal(actorChangeAffectsPanel(actor,{system:{resources:{hp:{value:1}}}}),false);
  assert.equal(actorChangeAffectsPanel(npc,{system:{currency:{t:5}}}),false);
  assert.equal(actorChangeAffectsPanel(npc,{_stats:{modifiedTime:1}}),false);
});

test('o que o painel mostra refaz: nome, pasta, permissão, marca do QUEDAÇO, nível, loja',()=>{
  for(const changed of [{name:'Novo'},{folder:'f1'},{ownership:{default:1}},{flags:{quedaco:{npc:{role:'smith'}}}},{system:{level:{value:4}}},{flags:{'quedaco-npcs-de-venda':{shop:{enabled:true}}}},{flags:{quedaco:{'-=npc':null}}},{img:'x.webp'}])
    assert.equal(actorChangeAffectsPanel(npc,changed),true,JSON.stringify(changed));
  assert.equal(actorChangeAffectsPanel(guilda,{system:{members:[1]}}),true);
});

test('ficha de jogador e áreas sem atores nunca refazem; criar/apagar vale pelo tipo',()=>{
  assert.equal(actorIsPanelRelevant(jogador),false);
  assert.equal(actorChangeAffectsPanel(jogador,{name:'x'}),false);
  assert.equal(actorChangeAffectsPanel(npc,{name:'x'},{area:'quests'}),false);
  assert.equal(actorChangeAffectsPanel(npc,undefined),true);
  assert.equal(actorChangeAffectsPanel(jogador,undefined),false);
  assert.equal(actorChangeAffectsPanel(monstro,undefined),true);
});

test('o agendador junta chamadas seguidas em uma só',()=>{
  const timers=[];let runs=0;
  const s=createRefreshScheduler(()=>runs++,{setTimer:fn=>{timers.push(fn);return timers.length;},clearTimer:id=>{timers[id-1]=null;}});
  s.schedule();s.schedule();s.schedule();
  assert.equal(s.pending,true);
  for(const fn of timers)fn?.();
  assert.equal(runs,1);assert.equal(s.pending,false);
  s.schedule();s.cancel();assert.equal(s.pending,false);
});
