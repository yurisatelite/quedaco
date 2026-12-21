import test from 'node:test';
import assert from 'node:assert/strict';
import {COMMON,CANNOT_WRITE_REASON,languageSkills,canInterpret,canDialogue,writableLanguagesFor,skillsUpdate,languageRegistry,languageLabel,scrambleText,scrambleHTML,normalizeLanguageId} from '../src/language-skills.mjs';

const actor=(languages,skills)=>({system:{languages},flags:skills?{quedaco:{languageSkills:skills}}:{}});
const CONFIG={SKYFALL:{languages:{common:{label:'L.common'},draconic:{label:'L.draconic'},elvish:{label:'L.elvish'},vampy:{label:'L.vampy'}}}};
const game={i18n:{localize:key=>({'L.draconic':'Dracônico','L.elvish':'Élfico','L.common':'Comum'})[key]??key}};

test('ficha antiga sem marcas: tudo true e Comum sempre presente',()=>{
  assert.deepEqual(languageSkills(actor(['draconic'])),{common:{interpretar:true,dialogar:true},draconic:{interpretar:true,dialogar:true}});
  assert.deepEqual(languageSkills(actor([])),{common:{interpretar:true,dialogar:true}});
});
test('só interpretar: lê mas não dialoga; marcas gravadas respeitadas',()=>{
  const a=actor(['draconic','elvish'],{draconic:{interpretar:true,dialogar:false},elvish:{interpretar:false}});
  assert.equal(canInterpret(a,'draconic'),true);
  assert.equal(canDialogue(a,'draconic'),false);
  assert.equal(canInterpret(a,'elvish'),false);
  assert.equal(canDialogue(a,'elvish'),true);
});
test('Comum é sempre dominado, mesmo com flag contrária; idioma que não tem = false',()=>{
  const a=actor(['draconic'],{common:{interpretar:false,dialogar:false}});
  assert.equal(canInterpret(a,'COMMON'),true);
  assert.equal(canDialogue(a,COMMON),true);
  assert.equal(canInterpret(a,'elvish'),false);
  assert.equal(canDialogue(a,'elvish'),false);
});
test('ator nulo domina só o Comum',()=>{
  assert.equal(canInterpret(null,'common'),true);
  assert.equal(canDialogue(undefined,'common'),true);
  assert.equal(canInterpret(null,'draconic'),false);
  assert.deepEqual(Object.keys(languageSkills(null)),['common']);
});
test('Set e Array dão o mesmo resultado',()=>{
  assert.deepEqual(languageSkills(actor(new Set(['Draconic','elvish']))),languageSkills(actor(['draconic','elvish'])));
});
test('seletor: só idiomas que o ator tem; sem Dialogar fica desativado com o motivo',()=>{
  const a=actor(['draconic','elvish'],{draconic:{dialogar:false}});
  const list=writableLanguagesFor(a,languageRegistry(game,CONFIG));
  assert.deepEqual(list.map(x=>x.id),['common','draconic','elvish']);
  assert.deepEqual(list[1],{id:'draconic',label:'Dracônico',enabled:false,reason:CANNOT_WRITE_REASON});
  assert.equal(CANNOT_WRITE_REASON,'Conhece, mas não sabe dialogar neste idioma');
  assert.equal(list[2].enabled,true);assert.equal(list[2].reason,'');
  assert.equal(list.some(x=>x.id==='vampy'),false);
  assert.deepEqual(writableLanguagesFor(null,languageRegistry(game,CONFIG)).map(x=>x.id),['common']);
});
test('registro e rótulos usam CONFIG.SKYFALL.languages',()=>{
  const registry=languageRegistry(game,CONFIG);
  assert.deepEqual(registry.map(x=>x.id),['common','draconic','elvish','vampy']);
  assert.equal(languageLabel('draconic',game,CONFIG),'Dracônico');
  assert.equal(languageLabel('vampy',game,CONFIG),'Vampy');
  assert.equal(languageLabel('common',{},{}),'Comum');
  assert.equal(normalizeLanguageId(' Elvish '),'elvish');
});
test('skillsUpdate monta o update e recusa entradas inválidas',()=>{
  assert.deepEqual(skillsUpdate(null,'Draconic','dialogar',false),{'flags.quedaco.languageSkills.draconic.dialogar':false});
  assert.deepEqual(skillsUpdate(null,'elvish','interpretar',1),{'flags.quedaco.languageSkills.elvish.interpretar':true});
  assert.throws(()=>skillsUpdate(null,'draconic','falar',true),/Marca inválida/);
  assert.throws(()=>skillsUpdate(null,'a.b','dialogar',true),/Idioma inválido/);
  assert.throws(()=>skillsUpdate(null,'','dialogar',true),/Idioma inválido/);
  assert.throws(()=>skillsUpdate(null,'x'.repeat(33),'dialogar',true),/Idioma inválido/);
  assert.throws(()=>skillsUpdate(null,'common','dialogar',false),/Comum/);
});
test('embaralhar é determinístico, preserva pontuação e muda por idioma',()=>{
  const a=scrambleText('Olá, mundo! 42','draconic');
  assert.equal(a,scrambleText('Olá, mundo! 42','draconic'));
  assert.notEqual(a,scrambleText('Olá, mundo! 42','elvish'));
  assert.match(a,/^\S+, \S+! \S+$/u);
  assert.equal(scrambleText('mundo','draconic'),scrambleText('MUNDO','draconic'));
  assert.doesNotMatch(a,/[a-zA-Z0-9]/);
});
test('scrambleHTML mantém tags e não deixa nenhuma palavra do original',()=>{
  const html='<p class="nota" title="segredo escondido" data-x="tesouro">O <b>dragão</b> dorme &amp; sonha em @UUID[JournalEntry.abc123]{Caverna Profunda} ao norte.</p><img src="x.png" alt="mapa secreto"><!-- comentário oculto --><script>alert("perigo")</script>';
  const out=scrambleHTML(html,'draconic');
  assert.match(out,/^<p class="nota">/);
  assert.match(out,/<b>\S+<\/b>/u);
  assert.match(out,/&amp;/);
  assert.doesNotMatch(out,/<img|<script|title=|alt=|data-|comentário/);
  const words=['dragão','dorme','sonha','Caverna','Profunda','norte','segredo','escondido','tesouro','mapa','secreto','perigo','UUID','JournalEntry','abc123','oculto'];
  for(const word of words)assert.equal(out.toLowerCase().includes(word.toLowerCase()),false,word);
  assert.doesNotMatch(out.replace(/<[^>]*>/g,'').replace(/&amp;/g,''),/[a-zA-Z0-9]/);
  assert.equal(out,scrambleHTML(html,'draconic'));
});
test('scrambleHTML trata entidades e enrichers sem rótulo',()=>{
  const out=scrambleHTML('<p>caf&eacute; &#233; &lt;ok&gt; @UUID[Actor.x] &Reference[abc]{teste} [[/r 1d20]]</p>','elvish');
  assert.doesNotMatch(out,/Actor|Reference|1d20|teste|ok/);
  assert.match(out,/&lt;\S+&gt;/u);
});

import {languageSkillChange} from '../src/language-skills.mjs';
test('Dialogar marca Interpretar junto; desmarcar Interpretar desmarca Dialogar',()=>{
  const off={draconic:{interpretar:false,dialogar:false}},on={draconic:{interpretar:true,dialogar:true}};
  assert.deepEqual(languageSkillChange(off,'draconic','dialogar',true),{'flags.quedaco.languageSkills.draconic.dialogar':true,'flags.quedaco.languageSkills.draconic.interpretar':true});
  assert.deepEqual(languageSkillChange(on,'draconic','dialogar',true),{'flags.quedaco.languageSkills.draconic.dialogar':true});
  assert.deepEqual(languageSkillChange(on,'draconic','interpretar',false),{'flags.quedaco.languageSkills.draconic.interpretar':false,'flags.quedaco.languageSkills.draconic.dialogar':false});
  assert.deepEqual(languageSkillChange(on,'draconic','dialogar',false),{'flags.quedaco.languageSkills.draconic.dialogar':false});
  assert.deepEqual(languageSkillChange(on,'draconic','interpretar',true),{'flags.quedaco.languageSkills.draconic.interpretar':true});
  assert.throws(()=>languageSkillChange(on,'common','dialogar',true),RangeError);
});
test('rótulo já em português (sem chave de tradução) é usado como está',()=>{
  const cfg={SKYFALL:{languages:{draconic:{id:'draconic',label:'Dracônico'},elvish:{id:'elvish',label:'Élfico'}}}};
  const identity={i18n:{localize:k=>k}};
  assert.equal(languageLabel('draconic',identity,cfg),'Dracônico');
  assert.equal(languageLabel('Elvish',identity,cfg),'Élfico');
  assert.equal(languageLabel('kishi',identity,cfg),'Kishi');
});
