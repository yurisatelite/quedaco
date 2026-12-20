import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_GROUPS,itemGroup,itemGroupOptions,itemKindLabel,sortByItemGroup} from '../src/item-groups.mjs';
import {BOOK_ITEMS} from '../src/library.mjs';
import {showImport} from '../src/show-import.mjs';
test('todo item do livro cai numa das 7 categorias simples',()=>{
  for(const item of BOOK_ITEMS)assert.notEqual(itemGroup(item).id,'outros',item.name);
  assert.equal(ITEM_GROUPS.length,7);
  assert.equal(itemGroupOptions(BOOK_ITEMS).length,7);
});
test('corda é utilitário, roupa e escudo são equipamento',()=>{
  const by=name=>BOOK_ITEMS.find(item=>item.name===name);
  assert.equal(itemGroup(by('Mochila')).id,'utilitarios');assert.equal(itemKindLabel(by('Mochila')),'Utilitários');
  assert.equal(itemGroup(by('Roupas (viagem)')).id,'equipamentos');assert.equal(itemGroup(by('Escudo leve')).id,'equipamentos');
  assert.equal(itemGroup(by('Flechas (20)')).id,'armas');
});
test('a lista sai agrupada sem perder item',()=>{
  const sorted=sortByItemGroup(BOOK_ITEMS);assert.equal(sorted.length,BOOK_ITEMS.length);
  assert.equal(new Set(sorted.map(item=>itemGroup(item).id).filter((id,i,all)=>id!==all[i-1])).size,7);
});
test('importar fica escondido até alguém ligar',()=>{
  assert.equal(showImport({get:()=>false}),false);assert.equal(showImport(undefined),false);assert.equal(showImport({get:()=>true}),true);
});
