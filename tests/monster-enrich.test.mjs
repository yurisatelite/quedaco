import test from 'node:test';
import assert from 'node:assert/strict';
import {ENRICH_FLAG,HIERARCHY_IDENTIFIER,hierarchyIdentifier,hashValue,canWriteField,isMonsterActor,planHierarchy,applyHierarchy,applyHierarchyBatch,undoHierarchy,tagAllMonsters,exportSnapshots,summarize,newActorTag,isTaggedItem} from '../src/monster-enrich.mjs';
import {attachCreatureRoleItems,NPC_CREATION_PACK} from '../src/adapter.mjs';
import {toSkyfallNpc} from '../src/monster-convert.mjs';

const doc=data=>({...data,toObject:()=>structuredClone(data)});
function fakePack(){
  const entries=[
    {_id:'h-min',type:'hierarchy',name:'Simples',system:{identifier:'minion',benefits:[{type:'ability',uuid:'U.simples'}]}},
    {_id:'h-cx',type:'hierarchy',name:'Complexo',system:{identifier:'complex',benefits:[]}},
    {_id:'h-boss',type:'hierarchy',name:'Chefão',system:{identifier:'boss',benefits:[{type:'ability',uuid:'U.chefao'}]}}];
  return {getIndex:async()=>entries.map(({_id,type,system})=>({_id,type,system:{identifier:system.identifier}})),getDocument:async id=>doc(entries.find(e=>e._id===id))};
}
const resolve=async uuid=>({'U.simples':doc({type:'ability',name:'Simples',system:{}}),'U.chefao':doc({type:'ability',name:'Chefão',system:{}})})[uuid]??null;

function fakeActor(id,{name=id,tier='simple',items=[],flags={},type='npc',hasPlayerOwner=false}={}){
  const a={id,_id:id,name,type,hasPlayerOwner,flags:structuredClone(flags),system:{hierarchy:tier,archetype:['brute'],resources:{hp:{max:5}},dr:1,level:{value:1},size:'med'},
    items:items.map((i,n)=>({id:`${id}-i${n}`,...i}))};
  let seq=0;
  a.toObject=()=>structuredClone({_id:id,name,flags:a.flags,system:a.system});
  a.update=async patch=>{for(const [path,value] of Object.entries(patch)){const keys=path.split('.');let o=a;for(const k of keys.slice(0,-1))o=o[k]??={};o[keys.at(-1)]=structuredClone(value);}};
  a.createEmbeddedDocuments=async(kind,data)=>data.map(d=>{const item={...structuredClone(d),id:`${id}-n${++seq}`};a.items.push(item);return item;});
  a.deleteEmbeddedDocuments=async(kind,ids)=>{a.items=a.items.filter(i=>!ids.includes(i.id));};
  return a;
}
function fakeGame(actors,{gm=true,pack=true}={}){
  const list=actors.slice();list.get=id=>actors.find(a=>a.id===id);
  return {user:{isGM:gm},world:{id:'w'},actors:list,packs:{get:id=>pack&&id===NPC_CREATION_PACK?fakePack():null}};
}

test('o Simples do sistema se chama minion no compêndio',()=>{
  assert.deepEqual(HIERARCHY_IDENTIFIER,{simple:'minion',complex:'complex',boss:'boss'});
  assert.equal(hierarchyIdentifier('simple'),'minion');
  assert.equal(hierarchyIdentifier('weird'),'weird');
});

test('importador (attachCreatureRoleItems) agora acha o item Simples',async()=>{
  const game={packs:{get:id=>id===NPC_CREATION_PACK?fakePack():null}};
  const source={system:{hierarchy:'simple',archetype:[]},items:[{name:'Mordida',type:'ability'}]};
  const result=await attachCreatureRoleItems(game,source,resolve);
  assert.deepEqual(result.items.map(i=>`${i.type}:${i.name}`),['hierarchy:Simples','ability:Simples','ability:Mordida']);
});

test('escopo: só monstro; pessoa, vendedor e jogador ficam de fora',()=>{
  assert.equal(isMonsterActor(fakeActor('a')),true);
  assert.equal(isMonsterActor(fakeActor('b',{type:'character'})),false);
  assert.equal(isMonsterActor(fakeActor('c',{hasPlayerOwner:true})),false);
  assert.equal(isMonsterActor(fakeActor('d',{flags:{'quedaco-npcs-de-venda':{x:1}}})),false);
  assert.equal(isMonsterActor(fakeActor('e',{flags:{quedaco:{npc:{role:'merchant'}}}})),false);
});

test('regra só-preenche-vazio: valor editado não é tocado, valor do módulo sim',()=>{
  const isDefault=v=>v==='med'||v==null;
  const a=fakeActor('x');
  assert.equal(canWriteField(a,'size','med',isDefault).ok,true);
  assert.equal(canWriteField(a,'size','lg',isDefault).ok,false);
  a.flags.quedaco={[ENRICH_FLAG]:{written:{size:hashValue('lg')}}};
  assert.equal(canWriteField(a,'size','lg',isDefault).ok,true);
  assert.equal(hashValue({a:1,b:2}),hashValue({b:2,a:1}));
});

test('ensaio não escreve nada e separa faltando de ok',async()=>{
  const sem=fakeActor('s1',{tier:'simple'}),com=fakeActor('c1',{tier:'complex',items:[{type:'hierarchy',name:'Complexo'}]});
  const game=fakeGame([sem,com,fakeActor('p',{type:'character'})]);
  const rows=await planHierarchy(game,{resolve});
  assert.deepEqual(summarize(rows),{total:2,faltando:1,ok:1,erro:0,semMarca:2});
  assert.deepEqual(rows[0].add.map(i=>i.name),['Simples','Simples']);
  assert.equal(sem.items.length,0);
  assert.equal(sem.flags.quedaco,undefined);
});

test('ensaio sem o compêndio informa erro em vez de travar; jogador não pode',async()=>{
  const rows=await planHierarchy(fakeGame([fakeActor('s')],{pack:false}),{resolve});
  assert.equal(rows[0].status,'erro');
  await assert.rejects(()=>planHierarchy(fakeGame([],{gm:false})),/Mestra/);
});

test('aplicar adiciona só o que falta, marca ficha e itens, e guarda backup',async()=>{
  const a=fakeActor('s1',{tier:'boss',items:[{type:'ability',name:'Chefão'},{type:'ability',name:'Ataque'}]});
  const game=fakeGame([a]);
  const [row]=await planHierarchy(game,{resolve});
  assert.deepEqual(row.add.map(i=>`${i.type}:${i.name}`),['hierarchy:Chefão']); // passiva Chefão já existe
  assert.equal(await applyHierarchy(game,row),1);
  const created=a.items.filter(i=>i.type==='hierarchy');
  assert.equal(created.length,1);
  assert.ok(isTaggedItem(created[0],'hierarchy'));
  const tag=a.flags.quedaco[ENRICH_FLAG];
  assert.equal(tag.tagged,true);
  assert.equal(tag.steps.hierarchy.status,'feito');
  assert.deepEqual(tag.steps.hierarchy.created,[created[0].id]);
  assert.equal(tag.steps.hierarchy.before.items.length,2);
  assert.equal(a.items.length,3);
});

test('segunda aplicação é recusada (ficha já tem hierarquia) e desfazer apaga só o item do módulo',async()=>{
  const a=fakeActor('s1',{tier:'simple',items:[{type:'ability',name:'Mordida'}]});
  const game=fakeGame([a]);
  const [row]=await planHierarchy(game,{resolve});
  await applyHierarchy(game,row);
  await assert.rejects(()=>applyHierarchy(game,row),/já tem item/);
  a.items.push({id:'meu',type:'ability',name:'Item que eu criei',flags:{}});
  assert.equal(await undoHierarchy(game,a),2); // hierarchy + passiva Simples
  assert.deepEqual(a.items.map(i=>i.name).sort(),['Item que eu criei','Mordida']);
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.hierarchy.status,'desfeito');
  await assert.rejects(()=>undoHierarchy(game,a),/Nada para desfazer/);
});

test('lote: uma ficha com erro não para as outras',async()=>{
  const ok=fakeActor('ok'),ruim=fakeActor('ruim');
  ruim.createEmbeddedDocuments=async()=>{throw Error('falhou de propósito');};
  const game=fakeGame([ok,ruim]);
  const rows=await planHierarchy(game,{resolve});
  const result=await applyHierarchyBatch(game,rows,{limit:5}); // piloto: a regra "todas" exige piloto feito
  assert.deepEqual(result.map(r=>r.status).sort(),['aplicado','falhou']);
  assert.equal(ruim.items.length,0);
  assert.equal(ruim.flags.quedaco[ENRICH_FLAG].steps.hierarchy.status,'falhou');
  assert.equal(ok.items.some(i=>i.type==='hierarchy'),true);
});

test('marcar todas escreve só a marca, em toda ficha de monstro',async()=>{
  const a=fakeActor('a'),b=fakeActor('b'),p=fakeActor('p',{type:'character'});
  const game=fakeGame([a,b,p]);
  const calls=[];
  globalThis.Actor={updateDocuments:async batch=>{calls.push(batch);for(const u of batch){const t=game.actors.get(u._id);t.flags.quedaco={...(t.flags.quedaco??{}),[ENRICH_FLAG]:u[`flags.quedaco.${ENRICH_FLAG}`]};}}};
  assert.equal(await tagAllMonsters(game),2);
  assert.equal(await tagAllMonsters(game),0); // idempotente
  assert.equal(a.flags.quedaco[ENRICH_FLAG].tagged,true);
  assert.equal(p.flags.quedaco,undefined);
  delete globalThis.Actor;
});

test('snapshot resume a ficha sem texto de campo e fichas novas já nascem marcadas',()=>{
  const snap=exportSnapshots(fakeGame([fakeActor('a',{items:[{type:'ability',name:'X'}]})]));
  assert.equal(snap.count,1);
  assert.deepEqual(snap.actors[0].items,[{id:'a-i0',type:'ability',name:'X'}]);
  assert.equal(snap.actors[0].system.hierarchy,'simple');
  assert.equal(newActorTag().tagged,true);
  assert.equal(toSkyfallNpc({name:'Lobo',cr:1,abilities:{str:10}}).flags.quedaco.convertedFrom,'dnd5e');
});

import {PILOT_SIZE,pilotDone,rowsToCsv} from '../src/monster-enrich.mjs';

test('piloto aplica só 3 fichas; "todas" é recusado até existir piloto feito; depois libera',async()=>{
  const actors=['a','b','c','d','e'].map(id=>fakeActor(id));
  const game=fakeGame(actors);
  let rows=await planHierarchy(game,{resolve});
  await assert.rejects(()=>applyHierarchyBatch(game,rows),/piloto/i);
  assert.equal(pilotDone(game),false);
  const pilot=await applyHierarchyBatch(game,rows,{limit:PILOT_SIZE});
  assert.equal(pilot.length,3);
  assert.equal(actors.filter(a=>a.items.some(i=>i.type==='hierarchy')).length,3);
  assert.equal(pilotDone(game),true);
  rows=await planHierarchy(game,{resolve});
  assert.equal(summarize(rows).faltando,2);
  const rest=await applyHierarchyBatch(game,rows);
  assert.equal(rest.length,2);
  assert.equal(actors.every(a=>a.items.some(i=>i.type==='hierarchy')),true);
});

test('aplicar só em fichas escolhidas (ids) não toca as outras',async()=>{
  const a=fakeActor('a'),b=fakeActor('b');
  const game=fakeGame([a,b]);
  const rows=await planHierarchy(game,{resolve});
  const result=await applyHierarchyBatch(game,rows,{only:['b']});
  assert.deepEqual(result.map(r=>r.actorId),['b']);
  assert.equal(a.items.length,0);
});

test('a lista inteira do ensaio sai em CSV, sem corte',async()=>{
  const actors=Array.from({length:60},(_,n)=>fakeActor(`m${n}`,{name:`Monstro ${n}`}));
  const rows=await planHierarchy(fakeGame(actors),{resolve});
  const lines=rowsToCsv(rows).split('\n');
  assert.equal(lines.length,61); // cabeçalho + 60
  assert.match(lines[1],/Monstro 0/);
});

test('item de hierarquia (como no pacote real: sem efeitos, sem rolagens) não muda PV, RD, tamanho nem nível; desfazer devolve tudo',async()=>{
  const a=fakeActor('s1',{tier:'simple',items:[{type:'ability',name:'Mordida'}]});
  const antes=JSON.stringify({system:a.system,items:a.items.map(i=>i.name)});
  const game=fakeGame([a]);
  const [row]=await planHierarchy(game,{resolve});
  assert.ok(row.data.every(i=>!(i.effects?.length)&&!Object.keys(i.system?.rolls??{}).length)); // nada que automatize números
  await applyHierarchy(game,row);
  assert.deepEqual(a.system,JSON.parse(antes).system);
  await undoHierarchy(game,a);
  assert.equal(JSON.stringify({system:a.system,items:a.items.map(i=>i.name)}),antes);
});

// ── Etapa 2: tamanho e token ──
import {planSize,summarizeSize,applySize,applySizeBatch,undoSize,sizePilotDone,validateSizeSources,cachedSources,sizeRowsToCsv,SIZE_SCALE} from '../src/monster-enrich.mjs';

function sizedActor(id,{name=id,size='med',width=1,sourceName=name,from='dnd5e',flags={}}={}){
  const a=fakeActor(id,{name,tier:'complex',flags:{quedaco:{convertedFrom:from,sourceName,...flags}}});
  a.system.size=size;a.prototypeToken={width,height:width};
  const base=a.update;
  // simula o Actor._preUpdate do Skyfall: mudar o tamanho ajusta o token pelo gridScale
  a.update=async patch=>{
    await base(patch);
    if(patch['system.size'])a.prototypeToken={width:SIZE_SCALE[patch['system.size']],height:SIZE_SCALE[patch['system.size']]};
    if(patch['prototypeToken.width']!=null)a.prototypeToken={width:patch['prototypeToken.width'],height:patch['prototypeToken.height']};
  };
  return a;
}
const SRD=[{name:'Ancient Red Dragon',size:'Gargantuan dragon'},{name:'Wolf',size:'Medium beast'},{name:'Cloud Giant',size:'Huge giant'},{name:'Giant Rat',size:'Small beast'},{name:'Aboleth',size:'Large aberration'},{name:'Blob'},{name:'Twin',size:'Small'},{name:'Twin',size:'Large'}];

test('ensaio de tamanho: ajusta "médio" pelo SRD; não toca em editado, em fonte ausente ou ambígua',()=>{
  const dragon=sizedActor('d',{name:'Ancient Red Dragon',width:38});
  const lobo=sizedActor('l',{name:'Wolf'});
  const editado=sizedActor('e',{name:'Cloud Giant',size:'lg'});
  const semFonte=sizedActor('s',{name:'Nada'});
  const ambigua=sizedActor('a',{name:'Twin'});
  const semTam=sizedActor('t',{name:'Blob'});
  const fauna=sizedActor('f',{name:'Wolf',from:'homebrew'});
  const game=fakeGame([dragon,lobo,editado,semFonte,ambigua,semTam,fauna]);
  const rows=planSize(game,SRD);
  const by=Object.fromEntries(rows.map(r=>[r.actorId,r.status]));
  assert.deepEqual(by,{d:'ajustar',l:'ok',e:'editado',s:'sem-fonte',a:'ambigua',t:'sem-tamanho'}); // homebrew fora do escopo
  assert.equal(rows.find(r=>r.actorId==='d').targetSize,'grg');
  assert.equal(summarizeSize(rows).faltando,1);
  assert.equal(dragon.system.size,'med'); // ensaio não escreve
  assert.throws(()=>planSize(game,[]),/fonte/i);
});

test('token absurdo com tamanho já certo vira só correção de token',()=>{
  const hidra=sizedActor('h',{name:'Aboleth',size:'lg',width:7});
  const rows=planSize(fakeGame([hidra]),SRD);
  assert.equal(rows[0].status,'token');
  assert.equal(rows[0].targetScale,2);
});

test('aplicar tamanho ajusta tamanho e token, marca a ficha e guarda o antes; desfazer devolve',async()=>{
  const a=sizedActor('d',{name:'Ancient Red Dragon',width:38});
  const game=fakeGame([a]);
  const [row]=planSize(game,SRD);
  await applySize(game,row);
  assert.equal(a.system.size,'grg');
  assert.deepEqual([a.prototypeToken.width,a.prototypeToken.height],[4,4]);
  const step=a.flags.quedaco[ENRICH_FLAG].steps.size;
  assert.equal(step.status,'feito');
  assert.deepEqual(step.before,{size:'med',width:38,height:38});
  assert.equal(a.flags.quedaco[ENRICH_FLAG].written.size,hashValue('grg'));
  // HP, RD, nível e itens não mudam
  assert.equal(a.system.resources.hp.max,5);assert.equal(a.items.length,0);
  assert.equal(await undoSize(game,a),1);
  assert.equal(a.system.size,'med');
  assert.deepEqual([a.prototypeToken.width,a.prototypeToken.height],[38,38]);
  assert.equal(a.flags.quedaco[ENRICH_FLAG].steps.size.status,'desfeito');
});

test('depois de aplicar, o valor do próprio módulo continua reajustável; editar depois bloqueia o desfazer',async()=>{
  const a=sizedActor('d',{name:'Ancient Red Dragon'});
  const game=fakeGame([a]);
  await applySize(game,planSize(game,SRD)[0]);
  a.system.size='huge'; // você editou depois
  await assert.rejects(()=>undoSize(game,a),/mudou depois/);
  assert.equal(a.system.size,'huge');
});

test('ficha mudou entre o ensaio e a aplicação: recusa; tamanho editado: recusa',async()=>{
  const a=sizedActor('d',{name:'Ancient Red Dragon'});
  const game=fakeGame([a]);
  const [row]=planSize(game,SRD);
  a.system.size='lg';
  await assert.rejects(()=>applySize(game,row),/mudou depois do ensaio/);
});

test('piloto de tamanho: 3 fichas; "todas" só depois do piloto; erro numa ficha não para as outras',async()=>{
  const actors=['a','b','c','d','e'].map(id=>sizedActor(id,{name:'Cloud Giant'}));
  const game=fakeGame(actors);
  let rows=planSize(game,SRD);
  await assert.rejects(()=>applySizeBatch(game,rows),/piloto/i);
  const pilot=await applySizeBatch(game,rows,{limit:3});
  assert.equal(pilot.filter(r=>r.status==='aplicado').length,3);
  assert.equal(sizePilotDone(game),true);
  rows=planSize(game,SRD);
  actors.find(a=>a.system.size==='med').update=async()=>{throw Error('falhou de propósito');};
  const rest=await applySizeBatch(game,rows);
  assert.deepEqual(rest.map(r=>r.status).sort(),['aplicado','falhou']);
});

test('fonte: valida JSON, usa cache do QUEDAÇO - GERADOR e a lista sai em CSV',()=>{
  assert.throws(()=>validateSizeSources({}),/inválido/);
  assert.equal(validateSizeSources({results:SRD}).length,SRD.length);
  assert.equal(cachedSources({settings:{get:()=>SRD}}).length,SRD.length);
  assert.equal(cachedSources({settings:{get:()=>{throw Error('x');}}}),null);
  const rows=planSize(fakeGame([sizedActor('d',{name:'Ancient Red Dragon'})]),SRD);
  assert.equal(sizeRowsToCsv(rows).split('\n').length,2);
});

import {importedTokenTexture} from '../src/monster-enrich.mjs';
test('token do monstro importado usa o retrato da ficha; sem retrato, a silhueta',()=>{
  assert.equal(importedTokenTexture({img:'modules/x/lobo.webp'}).src,'modules/x/lobo.webp');
  assert.equal(importedTokenTexture({img:'icons/svg/mystery-man.svg'}).src,'icons/svg/mystery-man.svg');
  assert.equal(importedTokenTexture({}).src,'icons/svg/mystery-man.svg');
});
