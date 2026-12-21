import test from 'node:test';
import assert from 'node:assert/strict';
import {BOARD_SIZE,boardEdges,clampPosition,connect,disconnect,freeSpot,renderBoard} from '../src/relations.mjs';

test('marcar outra relação entre as mesmas pessoas troca a linha, sem apagar parentesco direto',()=>{
  let links=connect([{from:'Actor.a',to:'Actor.b',type:'pai'}],'Actor.a','Actor.b','aliado');
  links=connect(links,'Actor.b','Actor.a','inimigo');
  assert.deepEqual(links.map(link=>link.type).sort(),['inimigo','pai']);
  assert.equal(connect(links,'Actor.a','Actor.a','aliado').length,2);
  assert.deepEqual(disconnect(links,links.find(link=>link.type==='inimigo')).map(link=>link.type),['pai']);
});

test('o quadro só desenha linha quando os dois cartões estão nele',()=>{
  const links=[{from:'Actor.a',to:'Actor.b',type:'aliado'},{from:'Actor.a',to:'Actor.c',type:'família'}];
  assert.equal(boardEdges(links,{'Actor.a':{x:0,y:0},'Actor.b':{x:200,y:0}}).length,1);
});

test('cartão novo não cobre o outro e não sai do quadro',()=>{
  const first=freeSpot({}),second=freeSpot({a:first});
  assert.notDeepEqual(first,second);
  const far=clampPosition(99999,-5);
  assert.ok(far.x<BOARD_SIZE.width&&far.y===0);
});

test('nomes entram escapados no desenho',()=>{
  const html=renderBoard({positions:{'txt:<b>':{x:0,y:0}},links:[],nodeFor:()=>({name:'<b>',img:''})});
  assert.ok(!html.includes('<b>'));
});
