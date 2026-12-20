import test from 'node:test';
import {expandDotted} from './fake-expand.mjs';
import assert from 'node:assert/strict';
import {ENRICH_FLAG,hashValue,PILOT_SIZE} from '../src/monster-enrich.mjs';
import {parseDamageModifiers,planStage,summarizeStage,applyRow,applyStageBatch,undoRow,stagePilotDone,stageRowsToCsv,runStage} from '../src/monster-enrich-stages.mjs';

function actor(id,{name=id,flags={},system={}}={}){
  const a={id,_id:id,name,type:'npc',hasPlayerOwner:false,flags:{quedaco:{convertedFrom:'dnd5e',sourceName:name,...flags}},items:[],
    system:{hierarchy:'complex',resources:{hp:{max:50}},dr:3,modifiers:{damage:{taken:{fire:'normal',cold:'normal',mundane:'normal',poison:'normal'}},condition:{imune:[]}},skills:{perc:{value:0},stea:{value:0},fitn:{value:0}},languages:[],...system}};
  a.update=async patch=>{for(const [p,v] of Object.entries(patch)){const k=p.split('.');let o=a;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=expandDotted(structuredClone(v));}};
  return a;
}
const game=(actors,gm=true)=>{const l=actors.slice();l.get=id=>actors.find(a=>a.id===id);return {user:{isGM:gm},actors:l,settings:{get:()=>null}};};
const SRD=[{name:'Wolf',damage_resistances:'cold; bludgeoning, piercing, and slashing from nonmagical attacks',damage_immunities:'poison',damage_vulnerabilities:'fire',condition_immunities:'poisoned, charmed',skills:{perception:13,stealth:4},languages:'Common, Giant',strength:10,dexterity:10,constitution:10,intelligence:3,wisdom:12,charisma:6,challenge_rating:'1'},{name:'Rock',damage_resistances:'damage from spells'}];

test('resistência não vira o tipo físico quando é só "não mágico"; o que não cabe vai para as notas',()=>{
  const r=parseDamageModifiers('cold; bludgeoning, piercing, and slashing from nonmagical attacks');
  assert.deepEqual(r.types,['cold','mundane']);
  assert.deepEqual(parseDamageModifiers('damage from spells').notes.length,1);
  assert.deepEqual(parseDamageModifiers('piercing from magic weapons wielded by good creatures').types,[]);
  assert.match(parseDamageModifiers('cold; bludgeoning from nonmagical attacks not made with silvered weapons').notes[0],/aproximado/);
});

test('ensaio de resistências: preenche vazio/padrão, respeita editado, não grava nada',()=>{
  const a=actor('Wolf'),b=actor('Wolf2',{name:'Wolf'});b.system.modifiers.damage.taken.fire='imunity'; // você editou
  b.id='w2';
  const g=game([a,b,actor('Rock'),actor('Nada')]);
  const rows=planStage(g,'resist',SRD);
  const wolf=rows.find(r=>r.actorId==='Wolf');
  assert.equal(wolf.status,'ajustar');
  assert.deepEqual(wolf.changes.map(c=>c.path).sort(),['system.languages','system.modifiers.condition.imune','system.modifiers.damage.taken.cold','system.modifiers.damage.taken.fire','system.modifiers.damage.taken.mundane','system.modifiers.damage.taken.poison','system.skills.perc.value','system.skills.stea.value'].sort());
  assert.equal(wolf.changes.find(c=>c.path==='system.languages').to.join(),'common');
  const edited=rows.find(r=>r.actorId==='w2');
  assert.ok(edited.skipped.some(s=>s.path==='system.modifiers.damage.taken.fire'));
  assert.ok(!edited.changes.some(c=>c.path==='system.modifiers.damage.taken.fire'));
  assert.equal(rows.find(r=>r.actorId==='Nada').status,'sem-fonte');
  assert.deepEqual(a.system.languages,[]); // ensaio não escreve
  assert.equal(summarizeStage(rows).faltando,2);
});

test('aplicar grava só os campos do ensaio, guarda o antes e desfaz campo a campo',async()=>{
  const a=actor('Wolf');a.system.modifiers.condition.imune=['prone'];
  const g=game([a]);
  const [row]=planStage(g,'resist',SRD);
  await applyRow(g,'resist',row);
  assert.equal(a.system.modifiers.damage.taken.poison,'imunity');
  assert.equal(a.system.modifiers.damage.taken.fire,'vulnerability');
  assert.deepEqual(a.system.modifiers.condition.imune,['charmed','poisoned','prone']);
  assert.equal(a.system.skills.perc.value,1);
  assert.equal(a.system.resources.hp.max,50);assert.equal(a.system.dr,3);
  const step=a.flags.quedaco[ENRICH_FLAG].steps.resist;
  assert.equal(step.status,'feito');assert.equal(step.before['system|skills|perc|value'],0);
  // você muda o fogo depois; desfazer devolve o resto e preserva a sua mudança
  a.system.modifiers.damage.taken.fire='resistance';
  const out=await undoRow(g,'resist',a);
  assert.equal(out.kept,1);
  assert.equal(a.system.modifiers.damage.taken.fire,'resistance');
  assert.equal(a.system.modifiers.damage.taken.poison,'normal');
  assert.deepEqual(a.system.modifiers.condition.imune,['prone']);
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.resist.status,'parcial');
});

test('ficha mudou entre ensaio e aplicação: recusa; jogador não pode',async()=>{
  const a=actor('Wolf'),g=game([a]);
  const [row]=planStage(g,'resist',SRD);
  a.system.skills.perc.value=2;
  await assert.rejects(()=>applyRow(g,'resist',row),/mudou depois do ensaio/);
  assert.throws(()=>planStage(game([a],false),'resist',SRD),/Mestra/);
  assert.throws(()=>planStage(g,'resist',[]),/fonte/i);
});

test('piloto: 3 fichas; "todas" só depois; erro numa não para as outras; CSV e painel (runStage)',async()=>{
  const actors=['A','B','C','D','E'].map(n=>actor(n,{name:'Wolf'}));
  actors.forEach((x,i)=>{x.id=`id${i}`;});
  const g=game(actors);
  const state={},notes=[];let csv='';
  await runStage(state,g,'resist:plan',{text:JSON.stringify(SRD)},{notify:t=>notes.push(t)});
  assert.equal(state.stages.resist.summary.faltando,5);
  await assert.rejects(()=>runStage(state,g,'resist:apply',{}),/piloto/i);
  await runStage(state,g,'resist:pilot',{},{notify:t=>notes.push(t)});
  assert.equal(stagePilotDone(g,'resist'),true);
  assert.equal(state.stages.resist.summary.faltando,5-PILOT_SIZE);
  actors.find(x=>x.system.languages.length===0).update=async()=>{throw Error('falhou de propósito');};
  await runStage(state,g,'resist:apply',{},{notify:t=>notes.push(t)});
  assert.match(state.stages.resist.message,/com erro: /);
  await runStage(state,g,'resist:list',{},{baixar:(c)=>{csv=c;}});
  assert.ok(csv.split('\n').length>=6);
  await runStage(state,g,'resist:undo',{},{notify:t=>notes.push(t)});
  assert.ok(actors.filter(x=>x.system.languages.length).length===0);
});

// ── Etapa 5: curas com rolagem (campos de Item) ──
import {translateAbility,healFormula,STAGES} from '../src/monster-enrich-stages.mjs';
function withItems(id,items){
  const a=actor(id,{name:id});a.items=items.map((i,n)=>({id:`${id}-i${n}`,type:'ability',system:{activation:{type:'action'},rolls:{},description:{value:''}},...i}));
  a.updateEmbeddedDocuments=async(k,list)=>{for(const u of list){const item=a.items.find(i=>i.id===u._id);for(const [p,v] of Object.entries(u)){if(p==='_id')continue;const keys=p.split('.');let o=item;for(const x of keys.slice(0,-1))o=o[x]??={};const last=keys.at(-1);if(last.startsWith('-='))delete o[last.slice(2)];else o[last]=structuredClone(v);}}};
  return a;
}
test('healFormula lê "regains N (dados) hit points" e ignora o resto',()=>{
  assert.equal(healFormula('<p>The solar touches another creature. The target magically regains 40 (8d8 + 4) hit points and is freed</p>'),'8d8+4');
  assert.equal(healFormula('regains 11 (2d8 + 2) hit points'),'2d8+2');
  assert.equal(healFormula('The creature regains 30 hit points'),null);
  assert.equal(healFormula('deals 10 (3d6) fire damage'),null);
});
test('etapa de cura: só ficha de D&D, só ativa sem rolagem; aplica, mexe só no Item e desfaz apagando a chave',async()=>{
  const a=withItems('Solar',[
    {name:'Healing Touch',system:{activation:{type:'action'},rolls:{},description:{value:'<p>regains 40 (8d8 + 4) hit points</p>'}}},
    {name:'Mordida',system:{activation:{type:'action'},rolls:{atk:{label:'Ataque'}},description:{value:'<p>regains 5 (1d6) hit points</p>'}}},
    {name:'Passiva',system:{activation:{type:'passive'},rolls:{},description:{value:'<p>regains 5 (1d6) hit points</p>'}}}]);
  const homebrew=withItems('Fauna',[{name:'Cura',system:{activation:{type:'action'},rolls:{},description:{value:'regains 3 (1d6) hit points'}}}]);homebrew.flags.quedaco.convertedFrom='homebrew';
  const g=game([a,homebrew]);
  const rows=planStage(g,'heal',null);
  assert.deepEqual(rows.map(r=>r.actorId),['Solar']);
  assert.deepEqual(rows[0].changes.map(c=>c.label),['Healing Touch: cura 8d8+4']);
  await applyRow(g,'heal',rows[0]);
  const roll=a.items[0].system.rolls.healRoll000001;
  assert.equal(roll.terms[0].expression,'8d8+4');assert.equal(roll.terms[0].flavor,'heal');
  assert.deepEqual(Object.keys(a.items[1].system.rolls),['atk']);
  assert.equal(planStage(g,'heal',null)[0].status,'ok');
  await undoRow(g,'heal',a);
  assert.deepEqual(a.items[0].system.rolls,{});
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.heal.status,'desfeito');
});
test('item mudou entre o ensaio e a aplicação: recusa',async()=>{
  const a=withItems('Solar',[{name:'Healing Touch',system:{activation:{type:'action'},rolls:{},description:{value:'regains 40 (8d8 + 4) hit points'}}}]);
  const g=game([a]);const [row]=planStage(g,'heal',null);
  a.items[0].system.rolls={mine:{label:'meu'}};
  await assert.rejects(()=>applyRow(g,'heal',row),/mudou depois do ensaio/);
});

// ── Etapa 4: nomes em português ──
test('nomes: traduz ficha e habilidades, guarda o original, respeita nome editado e desfaz',async()=>{
  STAGES.names.glossary={monsters:{Wolf:'Lobo'},abilities:{Bite:'Mordida','Keen Smell':'Faro Aguçado'}};
  const a=withItems('Wolf',[{name:'Bite'},{name:'Keen Smell'},{name:'Bruto'}]);
  const editado=withItems('Wolf',[{name:'Minha mordida'}]);editado.id='w2';editado.name='Lobo do Yuri';editado.flags.quedaco.sourceName='Wolf';
  const g=game([a,editado]);
  const rows=planStage(g,'names',null);
  const wolf=rows.find(r=>r.actorId==='Wolf');
  assert.deepEqual(wolf.changes.filter(c=>!c.itemId).map(c=>c.to),['Lobo']);
  assert.equal(wolf.changes.filter(c=>c.path==='flags.quedaco.originalName').length,2);
  const ed=rows.find(r=>r.actorId==='w2');
  assert.ok(!ed.changes.some(c=>c.path==='name'&&!c.itemId)); // nome editado por você
  assert.ok(ed.skipped.length>=1);
  await applyRow(g,'names',wolf);
  assert.equal(a.name,'Lobo');
  assert.deepEqual(a.items.map(i=>i.name),['Mordida','Faro Aguçado','Bruto']);
  assert.equal(a.items[0].flags.quedaco.originalName,'Bite');
  assert.equal(a.flags.quedaco.sourceName,'Wolf');
  assert.equal(planStage(g,'names',null).find(r=>r.actorId==='Wolf').status,'ok'); // idempotente
  await undoRow(g,'names',a);
  assert.equal(a.name,'Wolf');assert.deepEqual(a.items.map(i=>i.name),['Bite','Keen Smell','Bruto']);
  assert.equal(a.items[0].flags?.quedaco?.originalName,undefined);
});

// ── Etapa 7: ficha de campo ──
import {environmentsPt} from '../src/monster-enrich-stages.mjs';
test('ambientes do SRD viram português e planos de D&D ficam de fora',()=>{
  assert.equal(environmentsPt(['Forest','Hills','Plane Of Fire','Underdark']),'florestas, colinas, subterrâneo profundo');
  assert.equal(environmentsPt(undefined),'');
});
test('ficha de campo: entra no começo da biografia, preenche só placeholders, compacta o after, desfaz',async()=>{
  const placeholder=l=>`<li><strong>${l}:</strong> Não informado — preencher durante a preparação.</li>`;
  const bio=`<p>Texto antigo meu.</p><section data-quedaco-hunt-profile="1"><ul>${placeholder('Aparência')}${placeholder('Temperamento')}${placeholder('Táticas')}${placeholder('Comportamento')}</ul></section>`;
  const a=actor('Wolf',{system:{biography:bio,size:'med',creatureType:'beast'}});a.items=[{id:'1',name:'Mordida (Ataque Corpo a Corpo)',type:'ability'}];
  const done=actor('Done',{name:'Wolf2',system:{biography:'<section class="quedaco-ficha-campo">já tem</section>'}});done.flags.quedaco.sourceName='Wolf';
  const g=game([a,done]);
  const src=[{name:'Wolf',alignment:'unaligned',environments:['Forest','Hills']}];
  const rows=planStage(g,'field',src);
  assert.equal(rows.find(r=>r.actorId==='Done').status,'ok');
  const [row]=rows.filter(r=>r.actorId==='Wolf');
  assert.equal(row.status,'ajustar');
  assert.match(row.changes[0].to,/^<section class="quedaco-ficha-campo">/);
  assert.match(row.changes[0].to,/Ambientes de origem:<\/strong> florestas, colinas/);
  assert.match(row.changes[0].to,/Porte médio, tipo fera\./);
  assert.match(row.changes[0].to,/<li><strong>Temperamento:<\/strong> Age por instinto/);
  assert.match(row.changes[0].to,/<li><strong>Comportamento:<\/strong> Não informado/); // o que não é derivável fica para você
  assert.match(row.changes[0].to,/Texto antigo meu\./);
  await applyRow(g,'field',row);
  assert.match(a.system.biography,/quedaco-ficha-campo/);
  const step=a.flags.quedaco[ENRICH_FLAG].steps.field;
  assert.deepEqual(Object.keys(step.after['system|biography']),['__hash']); // não duplica a biografia
  assert.equal(step.before['system|biography'],bio);
  assert.equal(planStage(g,'field',src).find(r=>r.actorId==='Wolf').status,'ok');
  await undoRow(g,'field',a);
  assert.equal(a.system.biography,bio);
});


test('campos de lista que no Foundry são Set (idiomas, imunidade a condição) comparam, gravam na marca e voltam como lista',async()=>{
  const a=actor('Wolf');a.system.languages=new Set();a.system.modifiers.condition.imune=new Set(['prone']);
  const realUpdate=a.update;a.update=async patch=>{await realUpdate(patch);for(const k of ['languages']){}if(Array.isArray(a.system.languages))a.system.languages=new Set(a.system.languages);if(Array.isArray(a.system.modifiers.condition.imune))a.system.modifiers.condition.imune=new Set(a.system.modifiers.condition.imune);};
  const g=game([a]);
  const [row]=planStage(g,'resist',SRD);
  assert.ok(row.changes.every(c=>!(c.from instanceof Set)));
  await applyRow(g,'resist',row);
  assert.deepEqual([...a.system.modifiers.condition.imune].sort(),['charmed','poisoned','prone']);
  assert.equal(planStage(g,'resist',SRD)[0].status,'ok'); // idempotente com Set
  const out=await undoRow(g,'resist',a);
  assert.equal(out.kept,0,JSON.stringify(a.flags.quedaco[ENRICH_FLAG].steps.resist.kept));
  assert.deepEqual([...a.system.modifiers.condition.imune],['prone']);
  assert.equal(a.system.languages.size,0);
});

test('nome de ataque sem entrada própria traduz o nome-base e mantém o sufixo do Skyfall',()=>{
  const gl={Greatsword:'Montante',Bite:'Mordida','Bite (Ataque Corpo a Corpo)':'Mordida (Ataque Corpo a Corpo)'};
  assert.equal(translateAbility(gl,'Greatsword (Ataque Corpo a Corpo)'),'Montante (Ataque Corpo a Corpo)');
  assert.equal(translateAbility(gl,'Bite (Ataque Corpo a Corpo)'),'Mordida (Ataque Corpo a Corpo)');
  assert.equal(translateAbility(gl,'Slaying Longbow (Ataque à Distância)'),null);
});

test('acabamento: tipo de dano e nome do token em português, com desfazer; token que você renomeou fica',async()=>{
  const a=actor('lobo',{name:'Lobo',flags:{sourceName:'Wolf'}}),b=actor('meu',{name:'Lobo',flags:{sourceName:'Wolf'}});
  a.prototypeToken={name:'Wolf'};b.prototypeToken={name:'Caolho'};
  const old='<p>2d6+5 de dano piercing.</p><p>1d8 de dano force.</p>';
  const item={id:'i1',type:'ability',name:'Mordida',flags:{},system:{description:{value:old},attack:{hit:old},rolls:{}}};
  a.items=[item];a.items.get=id=>a.items.find(i=>i.id===id);
  a.updateEmbeddedDocuments=async(_type,rows)=>{for(const row of rows)for(const [path,value] of Object.entries(row)){if(path==='_id')continue;const k=path.split('.');let o=item;for(const x of k.slice(0,-1))o=o[x]??={};o[k.at(-1)]=value;}};
  const g=game([a,b]),rows=planStage(g,'finish');
  assert.equal(rows.find(r=>r.actorId==='meu').changes.length,0);
  await applyRow(g,'finish',rows.find(r=>r.actorId==='lobo'));
  assert.equal(a.prototypeToken.name,'Lobo');
  assert.equal(item.system.attack.hit,'<p>2d6+5 pontos de dano &Reference[piercing].</p><p>1d8 pontos de dano &Reference[energy].</p>');
  assert.equal(planStage(g,'finish').find(r=>r.actorId==='lobo').status,'ok','repetir não muda nada');
  await undoRow(g,'finish',a);assert.equal(item.system.attack.hit,old);assert.equal(a.prototypeToken.name,'Wolf');
});
