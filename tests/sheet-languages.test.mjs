import test from 'node:test';
import assert from 'node:assert/strict';
import {languageListHtml,renderLanguageBlocks,escapeHtml} from '../src/sheet-languages.mjs';

const actor=(languages,skills,update)=>({system:{languages},flags:skills?{quedaco:{languageSkills:skills}}:{},update});
const labelOf=id=>({common:'Comum',draconic:'Dracônico'})[id]??id;

test('Comum aparece sem marcas e idioma comum tem as duas',()=>{
  const html=languageListHtml(actor(['draconic']),{editable:true,labelOf});
  const [common,draconic]=html.split('</li>');
  assert.match(common,/Comum/);assert.doesNotMatch(common,/data-qd-skill/);
  assert.match(draconic,/data-qd-skill="interpretar" aria-checked="true"/);
  assert.match(draconic,/data-qd-skill="dialogar" aria-checked="true"/);
});
test('marcas refletem a ficha e ficam desativadas para quem só observa',()=>{
  const a=actor(['draconic'],{draconic:{interpretar:true,dialogar:false}});
  const view=languageListHtml(a,{editable:false,labelOf});
  assert.match(view,/data-qd-skill="dialogar" aria-checked="false"/);
  assert.equal((view.match(/ disabled>/g)||[]).length,2);
  assert.doesNotMatch(languageListHtml(a,{editable:true,labelOf}),/ disabled>/);
});
test('nomes de idioma são escapados',()=>{
  const html=languageListHtml(actor(['x']),{labelOf:id=>id==='x'?'<img src=x onerror=1>"':'Comum'});
  assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
  assert.equal(escapeHtml(`<&"'>`),'&lt;&amp;&quot;&#39;&gt;');
});
test('sem bloco .languages não faz nada',()=>{
  assert.equal(renderLanguageBlocks({querySelectorAll:()=>[]},actor([]),{}),0);
  assert.equal(renderLanguageBlocks(null,actor([]),{}),0);
});
