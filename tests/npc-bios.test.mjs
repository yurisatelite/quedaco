import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBios,planBios} from '../src/npc-bios.mjs';
import {buildUndo,parseUndo,undoUpdates} from '../src/npc-batch-guard.mjs';

const actors={a:{id:'a',name:'Ana',system:{biography:''}},b:{id:'b',name:'Bia',system:{biography:'<p>já tem</p>'}},c:{id:'c',name:'Outro',system:{biography:'<p></p>'}}};
const data={kind:'quedaco-bios',rows:[{id:'a',name:'Ana',html:'<p>x</p>'},{id:'b',name:'Bia',html:'<p>y</p>'},{id:'c',name:'Cora',html:'<p>z</p>'},{id:'z',name:'Sumiu',html:'<p>w</p>'}]};

test('só preenche biografia vazia de ficha que confere', () => {
  const plan=planBios(data,id=>actors[id]);
  assert.deepEqual(plan.rows.map(r=>r.actorId),['a']);
  assert.deepEqual(plan.skipped,['Bia','Cora','Sumiu']);
});

test('desfazer devolve a biografia antiga', () => {
  const {rows}=planBios(data,id=>actors[id]);
  const undo=parseUndo(JSON.stringify(buildUndo('bios',rows)));
  assert.deepEqual(undoUpdates(undo).updates,[{_id:'a','system.biography':''}]);
});

test('recusa arquivo estranho', () => {
  assert.throws(()=>parseBios('{}'),/biografias/);
  assert.throws(()=>parseBios('x'),/JSON/);
});

test('o menu de ações em lote tem o botão de importar biografias',async()=>{
  const source=await (await import('node:fs/promises')).readFile(new URL('../src/library.mjs',import.meta.url),'utf8');
  assert.match(source,/button\('npc-bios',/);
});
