import test from 'node:test';
import {expandDotted} from './fake-expand.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {hashValue,decodeEntities,textUnit,ENRICH_FLAG} from '../src/monster-enrich.mjs';
import {STAGES,planStage,applyRow,undoRow,runStage} from '../src/monster-enrich-stages.mjs';
import {adaptToSkyfall} from '../src/skyfall-text.mjs';

const en=JSON.parse(fs.readFileSync(new URL('./fixtures/srd-textos-en.json',import.meta.url),'utf8'));
const {default:pt}=await import('../src/dados/textos-habilidades.mjs');
const nums=t=>(t.replace(/<[^>]*>/g,' ').replace(/&#?\w+;/g,' ').match(/\d+/g)||[]).sort().join(',');
const tags=t=>(t.match(/<[^>]*>/g)||[]).join('');

test('cada tradução existe para um original e a chave é o hash do original',()=>{
  assert.deepEqual(Object.keys(pt).sort(),Object.keys(en).sort());
  for(const [h,text] of Object.entries(en))assert.equal(hashValue(decodeEntities(text)),h);
  assert.ok(Object.keys(pt).length>900);
});
test('números, dados, CD e bônus são IGUAIS aos do original em todas as traduções; tags HTML também',()=>{
  const bad=[];
  for(const [h,text] of Object.entries(en)){
    if(nums(text)!==nums(pt[h]))bad.push(`${h}: ${nums(text)} ≠ ${nums(pt[h])}`);
    if(tags(text)!==tags(pt[h]))bad.push(`${h}: tags`);
    if(!pt[h].trim())bad.push(`${h}: vazio`);
  }
  assert.deepEqual(bad,[]);
});
test('traduções não são cópia do inglês e não carregam cenário nem links',()=>{
  const same=Object.keys(en).filter(h=>en[h]===pt[h]);
  assert.ok(same.length<30,`muitos iguais ao original: ${same.length}`);
  assert.ok(!Object.values(pt).some(t=>/https?:|Opath/.test(t)));
});

function actor(id,items){
  const a={id,_id:id,name:id,type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e'}},system:{hierarchy:'complex'},
    items:items.map((i,n)=>({id:`${id}-${n}`,type:'ability',...i}))};
  a.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=a;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=expandDotted(structuredClone(v));}};
  a.updateEmbeddedDocuments=async(kind,list)=>{for(const u of list){const item=a.items.find(i=>i.id===u._id);for(const [p,v] of Object.entries(u)){if(p==='_id')continue;const k=p.split('.');let o=item;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=structuredClone(v);}}};
  return a;
}
const game=l=>{const g=l.slice();g.get=id=>l.find(a=>a.id===id);return {user:{isGM:true},actors:g};};

test('etapa de textos: troca só parágrafos idênticos ao original, mantém o resto e desfaz',async()=>{
  const [h,text]=Object.entries(en)[0];
  const desc=`<p>2d10+8 de dano piercing.</p><p>${text}</p><p>Nota que eu escrevi.</p>`;
  const a=actor('Dragão',[{name:'Sopro',system:{description:{value:desc},effect:{descriptive:`<p>${text}</p>`}}},{name:'Editada',system:{description:{value:`<p>${text} (editei isto)</p>`},effect:{descriptive:''}}}]);
  await STAGES.texts.load();
  const g=game([a]);
  const [row]=planStage(g,'texts',null);
  assert.equal(row.status,'ajustar');
  assert.deepEqual(row.changes.map(c=>c.itemId),['Dragão-0','Dragão-0']); // a ficha editada não entra
  await applyRow(g,'texts',row);
  assert.ok(a.items[0].system.description.value.includes(`<p>${adaptToSkyfall(pt[h]).text}</p>`));
  assert.ok(a.items[0].system.description.value.includes('<p>Nota que eu escrevi.</p>'));
  assert.ok(a.items[0].system.description.value.startsWith('<p>2d10+8'));
  assert.equal(a.items[1].system.description.value,`<p>${text} (editei isto)</p>`);
  assert.equal(planStage(g,'texts',null)[0].status,'ok');
  await undoRow(g,'texts',a);
  assert.equal(a.items[0].system.description.value,desc);
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.texts.status,'desfeito');
});
test('a etapa reconhece o texto com rótulo "Efeito:" e com entidades HTML (como os importadores atuais gravam) e mantém o rótulo',async()=>{
  const [h,text]=Object.entries(en)[3];
  const stored='<p><b>Efeito:</b> '+text.replace(/'/g,'&#39;')+'</p>';
  const a=actor('Dragão',[{name:'Presença',system:{description:{value:stored},effect:{descriptive:stored}}}]);
  await STAGES.texts.load();
  const g=game([a]);
  const [row]=planStage(g,'texts',null);
  assert.equal(row.status,'ajustar');
  await applyRow(g,'texts',row);
  assert.ok(a.items[0].system.description.value.startsWith('<p><b>Efeito:</b> '+adaptToSkyfall(pt[h]).text));
  assert.equal(textUnit('<p>x</p>').prefix,'');
});
test('o painel carrega o arquivo de traduções só ao conferir (import dinâmico)',async()=>{
  const state={},g=game([actor('X',[{name:'a',system:{description:{value:'<p>x</p>'}}}])]);
  await runStage(state,g,'texts:plan',{},{notify:()=>{}});
  assert.equal(state.stages.texts.summary.total,1);
});
