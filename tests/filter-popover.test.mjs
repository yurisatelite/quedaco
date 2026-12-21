import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterPopover} from '../src/filter-popover.mjs';
import {renderNpcAudit} from '../src/panels/npc-audit.mjs';

test('o painel de filtros começa fechado, é acessível e só mostra o contador quando há filtro ativo',()=>{
  const vazio=filterPopover({id:'x',count:0,body:'<p>corpo</p>'});
  assert.match(vazio,/aria-haspopup="dialog" aria-expanded="false" aria-controls="fpop-x"/);
  assert.match(vazio,/role="dialog"[^>]*hidden/);
  assert.doesNotMatch(vazio,/sy-fpop-count/);
  const dois=filterPopover({id:'x',count:2,body:'<p>corpo</p>',clear:'<button data-fpop-clear>Limpar</button>'});
  assert.match(dois,/sy-fpop-count" aria-label="2 ativos">2</);
  assert.match(dois,/data-fpop-clear/);
});

test('a calculadora e as telas do painel não têm mais fileira de chips de filtro',()=>{
  const battle=readFileSync(new URL('../src/panels/battle.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(battle,/class="bt-chip/);
  assert.match(battle,/filterPopover\(\{ id: 'battle'/);
  const library=readFileSync(new URL('../src/library.mjs',import.meta.url),'utf8');
  assert.match(library,/filterPopover\(\{id:'monsters'/);
  assert.match(library,/filterPopover\(\{id:'guilds'/);
  assert.doesNotMatch(library,/class="sy-monster-facets"|class="sy-guild-facets"/);
  const vendedores=readFileSync(new URL('../src/panels/vendedores.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(vendedores,/sy-vendor-place/);
});

test('a auditoria de NPCs filtra por um menu, não por uma fileira de botões',()=>{
  const report={total:3,average:5,max:8,complete:1,failCounts:{},warnCounts:{},rows:[]};
  const html=renderNpcAudit(report,{filter:'all'});
  assert.match(html,/<select name="npcAuditPick">/);
  assert.doesNotMatch(html,/sy-npc-audit-chip/);
});
