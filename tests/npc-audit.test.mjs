import test from 'node:test';
import assert from 'node:assert/strict';
import {AUDIT_CHECKS,auditExport,auditNpc,auditNpcs} from '../src/npc-audit.mjs';
import {renderNpcAudit} from '../src/panels/npc-audit.mjs';
import {CampaignLibrary} from '../src/library.mjs';

// Etapa 1 do plano de NPCs: auditoria só de leitura. Nenhum teste aqui pode gravar em ficha.

const item=type=>({type});
const full=(id,extra={})=>({id,uuid:`Actor.${id}`,name:`NPC ${id}`,type:'character',img:'tokens/a.webp',prototypeToken:{texture:{src:'tokens/a.webp'}},
  items:['legacy','heritage','class','weapon','loot'].map(item),ownership:{default:0},system:{level:{value:3},biography:'<p>'+'texto de historia '.repeat(5)+'</p>'},
  flags:{quedaco:{npc:{role:'guard',regionId:'thurthur',placeId:'alberich',shop:{stock:[]}}}},...extra});

test('um NPC completo tira nota máxima e sem avisos',()=>{
  const row=auditNpc(full('a'));
  assert.equal(row.score,row.max);assert.deepEqual(row.failed,[]);assert.deepEqual(row.activeWarnings,[]);
});

test('cada falta aparece em `failed` e a nota cai um ponto por item',()=>{
  const actor=full('b',{img:'icons/svg/mystery-man.svg',prototypeToken:{texture:{src:'icons/svg/mystery-man.svg'}},items:[],system:{level:{value:1},biography:'curta'}});
  actor.flags.quedaco.npc={role:'extra',regionId:'',placeId:''};
  const row=auditNpc(actor);
  assert.deepEqual(row.failed.sort(),Object.keys(AUDIT_CHECKS).sort());
  assert.equal(row.score,0);assert.ok(row.activeWarnings.includes('level1'));
});

test('sem marca do QUEDAÇO é aviso, e o local deduzido aparece só como sugestão',()=>{
  const actor=full('c');delete actor.flags;actor.system.biography='<p>Mora em Alberich desde criança e conhece todo mundo por lá, de verdade.</p>';
  const row=auditNpc(actor);
  assert.ok(row.activeWarnings.includes('unmarked'));
  assert.equal(row.checks.place,false,'local deduzido não conta como gravado');
  assert.equal(row.suggestedPlaceId,'alberich');
});

test('mercador sem estoque, duas lojas e abertura aos jogadores',()=>{
  const sem=full('d');sem.flags.quedaco.npc.role='merchant';
  assert.ok(auditNpc(sem).activeWarnings.includes('shopEmpty'));
  const nova=full('e',{flags:{...full('e').flags,'quedaco-npcs-de-venda':{shop:{enabled:true,public:true,stock:[{id:'x'}]}}}});nova.flags.quedaco.npc.role='merchant';
  assert.ok(!auditNpc(nova).activeWarnings.includes('shopEmpty'),'estoque do módulo vendedor conta');
  const dupla=full('f',{flags:{...full('f').flags,'quedaco-npcs-de-venda':{shop:{enabled:true,public:false,stock:[]}}}});dupla.flags.quedaco.npc.shop={stock:[{uuid:'Compendium.x.Item.y'}]};
  assert.ok(auditNpc(dupla).activeWarnings.includes('shopDouble'));
  const aberto=full('g');aberto.ownership.default=1;
  assert.ok(auditNpc(aberto).activeWarnings.includes('openToPlayers'));
});

test('vínculo órfão só quando o outro lado não existe e não é texto livre',()=>{
  const a=full('a'),b=full('b');
  const links=[{from:a.uuid,to:'Actor.sumiu',type:'aliado'},{from:b.uuid,to:'txt:Alguém de fora',type:'conhecido'}];
  const r=auditNpcs([a,b],{links});
  assert.ok(r.rows.find(x=>x.id==='a').warnings.brokenLink);
  assert.ok(!r.rows.find(x=>x.id==='b').warnings.brokenLink);
});

test('auditNpcs ordena do mais incompleto, soma contagens e não quebra com lista vazia',()=>{
  const ruim=full('z',{img:''});
  const r=auditNpcs([full('a'),ruim]);
  assert.equal(r.rows[0].id,'z');assert.equal(r.failCounts.portrait,1);assert.equal(r.complete,1);assert.equal(r.total,2);
  const vazio=auditNpcs([]);assert.deepEqual([vazio.total,vazio.average],[0,0]);
});

test('o relatório exportado não leva biografia, nota nem loja',()=>{
  const actor=full('a');actor.flags.quedaco.npc.note='SEGREDO-DA-MESTRA';
  const json=JSON.stringify(auditExport(auditNpcs([actor]),{world:'w'}));
  assert.doesNotMatch(json,/SEGREDO|texto de historia/);
  assert.match(json,/quedaco-npc-audit/);
});

test('a tela escapa nomes, mostra o filtro escolhido e lista quem falha',()=>{
  const a=full('a',{name:'<b>Mau</b>',img:''});
  const html=renderNpcAudit(auditNpcs([a,full('b')]),{filter:'fail:portrait'});
  assert.match(html,/&lt;b&gt;Mau/);assert.doesNotMatch(html,/<b>Mau/);
  assert.match(html,/data-op="lib-npc-edit" data-id="a"/);assert.doesNotMatch(html,/data-op="lib-npc-edit" data-id="b"/);
  assert.match(html,/Só leitura/);
  assert.match(renderNpcAudit(auditNpcs([]),{}),/Nenhum NPC cadastrado/);
});

test('no painel: o botão abre a auditoria, só a Mestra usa e nada é gravado',async()=>{
  const writes=[];
  const actor={...full('a'),update:async d=>writes.push(d),getFlag(){return undefined;}};
  const actors=[actor];
  const game={user:{isGM:true},actors,settings:{get:()=>[]},world:{id:'w'},folders:[],packs:[],scenes:[]};
  const lib=new CampaignLibrary(game,{items:[]});
  assert.match(lib.render('npcs'),/data-op="lib-npc-audit"/);
  assert.doesNotMatch(lib.render('npcs'),/sy-npc-audit"/);
  await lib.action('lib-npc-audit','');
  assert.match(lib.render('npcs'),/class="sy-npc-audit"/);
  await lib.action('lib-npc-audit-filter','fail:portrait');assert.equal(lib.state.npcAuditFilter,'fail:portrait');
  await lib.action('lib-npc-audit-filter','fail:portrait');assert.equal(lib.state.npcAuditFilter,'all','clicar de novo desfaz');
  assert.deepEqual(writes,[],'auditar não grava em ficha');
  const jogador=new CampaignLibrary({...game,user:{isGM:false}},{items:[]});
  await assert.rejects(jogador.action('lib-npc-audit',''),/somente para o mestre/);
});
