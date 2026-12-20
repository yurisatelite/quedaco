import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUndo,confirmHtml,describeRow,parseUndo,previewSummary,undoUpdates} from '../src/npc-batch-guard.mjs';
import {CampaignLibrary} from '../src/library.mjs';

// Etapa 2 do plano de NPCs: lotes com prévia, confirmação e arquivo de desfazer.

const npc=(id,name,role,placeId,level=1,extra={})=>({id,uuid:`Actor.${id}`,name,type:'character',hasPlayerOwner:false,items:[],system:{level:{value:level},biography:''},folder:null,
  flags:{quedaco:{npc:{role,regionId:'',placeId}}},...extra});

function setup({confirmar=true,actors}){
  const updates=[],downloads=[],confirmacoes=[];
  const previous={foundry:globalThis.foundry,Actor:globalThis.Actor,saveDataToFile:globalThis.saveDataToFile,ui:globalThis.ui};
  globalThis.foundry={applications:{api:{DialogV2:{confirm:async options=>{confirmacoes.push(options);return confirmar;},prompt:async()=>null}}},utils:{saveDataToFile:(data,type,name)=>downloads.push({data,type,name})}};
  globalThis.Actor={updateDocuments:async docs=>{updates.push(...docs);return docs;}};
  globalThis.ui={notifications:{info(){},warn(){}}};
  const game={user:{isGM:true},actors,users:[],packs:[],folders:[],scenes:[],world:{id:'w'},settings:{get:(_m,key)=>key==='sharedContent'?{}:key==='campaignFocus'?null:''}};
  return {library:new CampaignLibrary(game,{items:[]}),updates,downloads,confirmacoes,restore:()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}};
}

test('descrição e prévia mostram "de → para" e escondem o excedente',()=>{
  const row={name:'Zé',before:{role:'extra',placeId:''},after:{role:'guard',placeId:'alberich'}};
  assert.match(describeRow(row),/Zé: role: extra → guard; placeId: — → alberich/);
  const rows=Array.from({length:20},(_,i)=>({name:`N${i}`,before:{level:1},after:{level:3}}));
  const prev=previewSummary('levels',rows,{max:5});
  assert.deepEqual([prev.total,prev.lines.length,prev.hidden],[20,5,15]);
  assert.match(confirmHtml({...prev,title:'<x>'},v=>String(v).replace(/</g,'&lt;')),/&lt;x>/);
});

test('arquivo de desfazer: valida o formato e só devolve o valor antigo de fichas que ainda existem',()=>{
  const rows=[{actorId:'a',name:'A',marked:true,before:{role:'extra',regionId:'',placeId:''}},{actorId:'b',name:'B',marked:false,before:{role:'extra',regionId:'',placeId:''}},{actorId:'z',name:'Z',marked:true,before:{role:'extra',regionId:'',placeId:''}}];
  const undo=parseUndo(JSON.stringify(buildUndo('autotag',rows)));
  const {updates,skipped}=undoUpdates(undo,id=>id!=='z');
  assert.deepEqual(updates.find(u=>u._id==='a'),{_id:'a','flags.quedaco.npc.role':'extra','flags.quedaco.npc.regionId':'','flags.quedaco.npc.placeId':''});
  assert.deepEqual(updates.find(u=>u._id==='b'),{_id:'b','flags.quedaco.-=npc':null},'ficha sem marca volta a ficar sem marca');
  assert.deepEqual(skipped,['Z']);
  assert.throws(()=>parseUndo('{nao json'),/JSON/);
  assert.throws(()=>parseUndo('{"kind":"outro"}'),/desfazer do QUEDAÇO/);
  const lv=undoUpdates(parseUndo(buildUndo('levels',[{actorId:'a',name:'A',before:{level:1}}])));
  assert.deepEqual(lv.updates,[{_id:'a','system.level.value':1}]);
  const fo=undoUpdates(parseUndo(buildUndo('folders',[{actorId:'a',name:'A',before:{folder:null}}])));
  assert.deepEqual(fo.updates,[{_id:'a',folder:null}]);
});

test('taguear: cancelar não grava nem baixa; confirmar baixa o desfazer ANTES de gravar',async()=>{
  const sem=npc('a2','Zumbo, o Ferreiro','extra','');
  const ctx=setup({confirmar:false,actors:[sem,npc('a1','Zebedeu','merchant','alberich')]});
  try{
    assert.equal(await ctx.library.runGuardedBatch('autotag'),0);
    assert.deepEqual([ctx.updates.length,ctx.downloads.length],[0,0]);
    assert.equal(ctx.confirmacoes.length,1);
  }finally{ctx.restore();}
  const ok=setup({confirmar:true,actors:[sem,npc('a1','Zebedeu','merchant','alberich')]});
  try{
    const ordem=[];const baixar=globalThis.foundry.utils.saveDataToFile;
    globalThis.foundry.utils.saveDataToFile=(...a)=>{ordem.push('baixou');baixar(...a);};
    const gravar=globalThis.Actor.updateDocuments;globalThis.Actor.updateDocuments=async d=>{ordem.push('gravou');return gravar(d);};
    assert.equal(await ok.library.runGuardedBatch('autotag'),1);
    assert.deepEqual(ordem,['baixou','gravou']);
    const undo=JSON.parse(ok.downloads[0].data);assert.equal(undo.operation,'autotag');assert.equal(undo.entries[0].actorId,'a2');
    assert.equal(ok.updates.length,1);assert.equal(ok.updates[0]._id,'a2');
    // desfazer devolve o antigo
    ok.updates.length=0;
    await ok.library.undoBatch(ok.downloads[0].data);
    assert.equal(ok.updates[0]['flags.quedaco.npc.role'],'extra');
  }finally{ok.restore();}
});

test('sortear níveis: a prévia guarda o nível antigo e o desfazer o restaura',async()=>{
  const ctx=setup({confirmar:true,actors:[npc('a','A','guard','alberich',1),npc('b','B','guard','alberich',5)]});
  try{
    assert.equal(await ctx.library.runGuardedBatch('levels',{min:3,max:3,force:false}),1,'só o nível 1 entra sem "forçar"');
    assert.equal(ctx.updates[0]['system.level.value'],3);
    const undo=JSON.parse(ctx.downloads[0].data);assert.equal(undo.entries[0].before.level,1);
    ctx.updates.length=0;await ctx.library.undoBatch(ctx.downloads[0].data);
    assert.deepEqual(ctx.updates,[{_id:'a','system.level.value':1}]);
  }finally{ctx.restore();}
});

test('jogador não roda lote e lote vazio não pede confirmação',async()=>{
  const ctx=setup({actors:[npc('a','A','guard','alberich',4)]});
  try{
    assert.equal(await ctx.library.runGuardedBatch('autotag'),0);
    assert.equal(ctx.confirmacoes.length,0);
    const jogador=new CampaignLibrary({user:{isGM:false},actors:[]},{items:[]});
    await assert.rejects(jogador.runGuardedBatch('autotag'),/somente para o mestre/);
  }finally{ctx.restore();}
});

test('vínculos órfãos: acha só os com NPC inexistente, e a limpeza tem prévia, desfazer e devolve tudo',async()=>{
  const {findOrphanLinks,orphanRows,undoLinks}=await import('../src/npc-batch-guard.mjs');
  const links=[{from:'Actor.a',to:'Actor.b',type:'aliado',note:''},{from:'Actor.a',to:'Actor.sumiu',type:'inimigo',note:'x'},{from:'Actor.a',to:'txt:Alguém',type:'conhecido',note:''}];
  const exists=id=>['Actor.a','Actor.b'].includes(id);
  assert.deepEqual(findOrphanLinks(links,exists).map(o=>o.index),[1]);
  assert.deepEqual(findOrphanLinks(undefined,exists),[]);
  const a=npc('a','Ana','guard','alberich'),b=npc('b','Beto','guard','alberich');
  const saved=[];
  const ctx=setup({confirmar:true,actors:[a,b]});
  try{
    ctx.library.game.settings.get=(_m,key)=>key==='npcLinks'?links:key==='sharedContent'?{}:'';
    ctx.library.game.settings.set=async(_m,key,value)=>saved.push({key,value});
    assert.equal(ctx.library.orphanLinkRows().length,1);
    assert.equal(await ctx.library.runGuardedBatch('links'),1);
    assert.equal(saved.at(-1).value.length,2,'sobram os dois vínculos bons');
    assert.ok(!JSON.stringify(saved.at(-1).value).includes('sumiu'));
    const undo=JSON.parse(ctx.downloads[0].data);assert.equal(undo.operation,'links');
    assert.equal(undoLinks(undo)[0].to,'Actor.sumiu');
    assert.equal(ctx.updates.length,0,'não mexe em nenhuma ficha');
    ctx.library.game.settings.get=(_m,key)=>key==='npcLinks'?saved.at(-1).value:'';
    await ctx.library.undoBatch(ctx.downloads[0].data);
    assert.equal(saved.at(-1).value.length,3,'o vínculo volta');
  }finally{ctx.restore();}
  const rows=orphanRows(links,exists);assert.match(rows[0].name,/inimigo/);
});
