import test from 'node:test';
import assert from 'node:assert/strict';
import {MONSTER_ART,isDefaultImage,artFor,artAvailable,displayImage} from '../src/monster-images.mjs';
import {planStage,applyRow,undoRow} from '../src/monster-enrich-stages.mjs';

const game=(on=['too-many-tokens-dnd','skyfall-core'])=>({modules:{get:id=>on.includes(id)?{active:true}:undefined}});
const actor=(name,img='icons/svg/mystery-man.svg',token='icons/svg/mystery-man.svg')=>({id:name,name,type:'npc',hasPlayerOwner:false,img,prototypeToken:{texture:{src:token}},system:{hierarchy:'complex'},flags:{},items:[]});

test('ícone padrão é reconhecido; foto de verdade não',()=>{
  assert.ok(isDefaultImage('icons/svg/mystery-man.svg'));assert.ok(isDefaultImage('icons/svg/ice-aura.svg'));assert.ok(isDefaultImage(''));
  assert.ok(!isDefaultImage('modules/x/wolf.webp'));
});
test('arte mapeada só vale com o módulo dela ativo; acento e caixa não importam',()=>{
  assert.match(artFor('lobo',game()).path,/Wolf/);
  assert.match(artFor('AUTOMATO MENOR',game()).path,/AnimatedArmor/);
  assert.equal(artFor('Lobo',game([])),null);
  assert.equal(artFor('Capivara',game()),null); // sem arte no servidor: fica para a Mestra decidir
  assert.ok(artAvailable('assets/monstros/x.png',game([])));
});
test('mostrar: foto da ficha, senão arte, senão token, senão o próprio ícone',()=>{
  assert.equal(displayImage(actor('Lobo','minha.webp'),game()),'minha.webp');
  assert.match(displayImage(actor('Lobo'),game()),/Wolf/);
  assert.equal(displayImage(actor('Capivara','icons/svg/mystery-man.svg','tok.webp'),game()),'tok.webp');
  assert.equal(displayImage(actor('Capivara'),game()),'icons/svg/mystery-man.svg');
});
test('caminhos usam a codificação dos arquivos do servidor (espaço vira %20, parênteses ficam)',()=>{
  for(const {path} of MONSTER_ART.values()){assert.ok(!/ /.test(path),path);assert.ok(!/%28|%29/.test(path),path);}
});
test('etapa de imagens: só troca ícone padrão, preenche retrato e token, ignora foto sua e desfaz',async()=>{
  globalThis.game=game();
  const a=actor('Lobo'),b=actor('Cavalo','meu-cavalo.webp'),c=actor('Capivara');
  for(const x of [a,b,c])x.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=x;for(const y of k.slice(0,-1))o=o[y]??={};o[k.at(-1)]=structuredClone(v);}};
  const list=[a,b,c];list.get=id=>list.find(x=>x.id===id);
  const g={user:{isGM:true},actors:list,modules:globalThis.game.modules};
  const rows=planStage(g,'art',null);
  assert.equal(rows.find(r=>r.actorId==='Cavalo').status,'ok');
  assert.match(rows.find(r=>r.actorId==='Capivara').note,/precisa de imagem/);
  await applyRow(g,'art',rows.find(r=>r.actorId==='Lobo'));
  assert.match(a.img,/Wolf/);assert.match(a.prototypeToken.texture.src,/Wolf/);
  assert.equal(b.img,'meu-cavalo.webp');
  await undoRow(g,'art',a);
  assert.equal(a.img,'icons/svg/mystery-man.svg');
  delete globalThis.game;
});
