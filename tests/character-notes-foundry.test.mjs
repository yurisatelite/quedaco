import test from 'node:test';
import assert from 'node:assert/strict';
import {createFakeFoundry} from './helpers/fake-foundry.mjs';
import {createNotesMaster,createRequester,registerCharacterNotes,notesBarHtml,shareDialogHtml,appendDialogHtml,pageLangSelectHtml,pageLangNoteHtml,folderDialogHtml,folderLabel,languageOptionsFor,hasPath,QUERY,NO_GM,SETTING_FOLDER} from '../src/character-notes-foundry.mjs';
import {noteData,copyData,archiveOf,NEED_ACTOR} from '../src/character-notes.mjs';

const SECRET='Segredo do dragao';
// Mundo: Mestre (gm), jogador p1 com Ana e Bia, p2 com Caio. Ana e Bia sabem draconic; Caio não. Pasta da sessão contém Bia e Caio.
function world({folder=true,extraActors=[]}={}){
  const session={id:'FS',name:'Sessão 3',folder:null};
  const env=createFakeFoundry({
    users:[{id:'gm',isGM:true},{id:'p1',character:'A1'},{id:'p2',character:'A3'}],
    actors:[
      {id:'A1',name:'Ana',system:{languages:['draconic']},perm:{p1:3}},
      {id:'A2',name:'Bia',system:{languages:['draconic']},perm:{p1:3},folder:session},
      {id:'A3',name:'Caio',system:{languages:[]},perm:{p2:3},folder:session},
      {id:'A4',name:'Dani',system:{languages:[]},perm:{}},
      ...extraActors
    ],
    settings:folder?{[SETTING_FOLDER]:'FS'}:{}
  });
  env.game.user=env.game.users.get('gm');
  const master=createNotesMaster(env);
  const user=id=>env.game.users.get(id);
  const ask=(name,data,userId)=>master.handle(name,data,user(userId));
  return {...env,master,user,ask};
}
const journal=w=>w.game.journal.contents;
const dump=entry=>JSON.stringify({name:entry.name,ownership:entry.ownership,pages:entry.pages.contents.map(page=>({name:page.name,flags:page.flags,text:page.text.content}))});
const folderPathOf=entry=>{const names=[];for(let f=entry.folder;f;f=f.folder)names.unshift(f.name);return names;};

test('criar anotação: pastas do personagem, dono só o usuário ativo e primeira página em Comum',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'  Diário  '},'p1');
  const note=await w.fromUuid(uuid);
  assert.equal(note.name,'Diário');
  assert.deepEqual(folderPathOf(note),['Anotações dos personagens','Ana']);
  assert.deepEqual(noteData(note),{author:'A1',sharedWith:[]});
  assert.deepEqual(note.ownership,{default:0,gm:3,p1:3,p2:0});
  assert.equal(note.pages.contents[0].flags.quedaco.pageAuthor,'A1');
  const again=await w.ask(QUERY.create,{title:'Outra'},'p1');
  assert.equal(journal(w).length,2);
  assert.deepEqual(folderPathOf(await w.fromUuid(again.uuid)),['Anotações dos personagens','Ana']);
  assert.equal(w.game.folders.size,2,'as pastas são reaproveitadas');
});
test('criar anotação: sem personagem ou com personagem de outro não vale',async()=>{
  const w=world();
  w.user('p1').character=null;
  await assert.rejects(w.ask(QUERY.create,{title:'x'},'p1'),{message:NEED_ACTOR});
  w.user('p2').character=w.game.actors.get('A1');// pelo console, personagem que não é dele
  await assert.rejects(w.ask(QUERY.create,{title:'x'},'p2'),{message:NEED_ACTOR});
  assert.equal(journal(w).length,0);
});
test('compartilhar: revalida a pasta da sessão no Mestre e cria a cópia só para quem entende ou embaralhada',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'Carta'},'p1');
  const note=await w.fromUuid(uuid);
  note.pages.contents[0].update({'flags.quedaco.lang':'draconic','text.content':`<p>${SECRET}</p>`});
  await assert.rejects(w.ask(QUERY.share,{noteUuid:uuid,targets:['A4']},'p1'),/pasta escolhida/);
  await assert.rejects(w.ask(QUERY.share,{noteUuid:uuid,targets:['A2']},'p2'),/Só o autor|NEED|Escolha/);
  const result=await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2','A3','A3']},'p1');
  assert.equal(result.count,2);
  assert.deepEqual(noteData(note).sharedWith,['A2','A3']);
  const copies=journal(w).filter(copyData);
  assert.equal(copies.length,2);
  const bia=copies.find(c=>copyData(c).recipient==='A2'),caio=copies.find(c=>copyData(c).recipient==='A3');
  assert.deepEqual(folderPathOf(caio),['Anotações dos personagens','Caio','Compartilhadas comigo']);
  assert.match(bia.pages.contents[0].text.content,new RegExp(SECRET));
  assert.doesNotMatch(dump(caio),new RegExp(SECRET));
  assert.match(caio.pages.contents[0].text.content,/Caio não entende/);
  assert.deepEqual(caio.ownership,{default:0,gm:3,p1:0,p2:2});
  assert.deepEqual(bia.ownership,{default:0,gm:3,p1:0,p2:0},'Bia: ninguém a joga agora (p1 está de Ana)');
});
test('compartilhar sem pasta da sessão escolhida avisa o jogador',async()=>{
  const w=world({folder:false});
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  await assert.rejects(w.ask(QUERY.share,{noteUuid:uuid,targets:['A2']},'p1'),/ainda não escolheu a pasta/);
  const vazio=await w.ask(QUERY.share,{noteUuid:uuid,targets:[]},'p1');
  assert.equal(vazio.count,0);
});
test('tirar alguém do compartilhamento apaga só a cópia dele; a original fica',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2','A3']},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A3']},'p1');
  const copies=journal(w).filter(copyData);
  assert.deepEqual(copies.map(c=>copyData(c).recipient),['A3']);
  assert.ok(await w.fromUuid(uuid));
});
test('acrescentar página (regra 7): o texto verdadeiro só fica no arquivo do Mestre; o autor que não entende recebe aviso + embaralhado',async()=>{
  const w=world();
  // autor Caio (não sabe draconic), p2; compartilha com Bia (sabe draconic), jogada por p1 depois de trocar.
  const {uuid}=await w.ask(QUERY.create,{title:'Conversa'},'p2');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2']},'p2');
  w.user('p1').character=w.game.actors.get('A2');
  const copy=journal(w).find(copyData);
  await w.ask(QUERY.append,{noteUuid:copy.uuid,title:'Resposta',lang:'draconic',text:SECRET},'p1');
  const original=await w.fromUuid(uuid);
  const added=original.pages.contents.at(-1);
  assert.equal(added.flags.quedaco.pageAuthor,'A2');
  assert.doesNotMatch(dump(original),new RegExp(SECRET),'o documento do autor não tem o texto verdadeiro');
  assert.match(added.text.content,/Caio não entende/);
  const archive=journal(w).find(archiveOf);
  assert.equal(archiveOf(archive),original.id);
  assert.deepEqual(archive.ownership,{default:0,gm:3,p1:0,p2:0});
  assert.deepEqual(folderPathOf(archive),['Anotações dos personagens','_Arquivo do Mestre']);
  assert.match(archive.pages.contents[0].text.content,new RegExp(SECRET));
  const bia=journal(w).find(copyData);
  assert.match(dump(bia),new RegExp(SECRET),'Bia (que escreveu e entende) lê na cópia dela');
});
test('acrescentar página: idioma sem Dialogar, sem acesso e cópia de outro personagem são recusados',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A3']},'p1');
  const copy=journal(w).find(copyData);
  await assert.rejects(w.ask(QUERY.append,{noteUuid:copy.uuid,title:'t',lang:'draconic',text:'oi'},'p2'),/não sabe dialogar|não tem acesso/);
  await assert.rejects(w.ask(QUERY.append,{noteUuid:copy.uuid,title:'t',lang:'common',text:'  '},'p2'),/Escreva o texto/);
  await assert.rejects(w.ask(QUERY.append,{noteUuid:copy.uuid,title:'t',lang:'common',text:'oi'},'p1'),/não é do seu personagem/);
  const ok=await w.ask(QUERY.append,{noteUuid:copy.uuid,title:'Oi',lang:'common',text:'<b>oi</b>'},'p2');
  assert.equal(ok.ok,true);
  const original=await w.fromUuid(uuid);
  assert.equal(original.pages.contents.at(-1).text.content,'<p>&lt;b&gt;oi&lt;/b&gt;</p>','texto simples é escapado');
  assert.match(dump(journal(w).find(copyData)),/oi/);
});
test('ganchos do Mestre: trocar de personagem refaz permissões; personagem de outro é desfeito',async()=>{
  const w=world();
  const note=await w.fromUuid((await w.ask(QUERY.create,{title:'da Ana'},'p1')).uuid);
  w.master.start();await w.master.idle();
  const p1=w.user('p1');
  p1.character=w.game.actors.get('A2');
  w.master.hooks.updateUser(p1,{character:'A2'});
  await w.master.idle();
  assert.equal(note.ownership.p1,0);
  p1.character=w.game.actors.get('A1');
  w.master.hooks.updateUser(p1,{character:'A1'});
  await w.master.idle();
  assert.equal(note.ownership.p1,3);
  // pelo console: personagem que o jogador não possui
  p1.character=w.game.actors.get('A3');
  w.master.hooks.updateUser(p1,{character:'A3'});
  await w.master.idle();
  assert.deepEqual(w.log.filter(entry=>entry[0]==='updateUser').at(-1).slice(1),['p1',{character:'A1'}],'volta ao último personagem válido');
});
test('ganchos do Mestre: marcas do ator refazem a cópia dele; sair da lista de idiomas embaralha',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'Carta'},'p1');
  const note=await w.fromUuid(uuid);
  note.pages.contents[0].update({'flags.quedaco.lang':'draconic','text.content':`<p>${SECRET}</p>`});
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2']},'p1');
  const copy=journal(w).find(copyData);
  assert.match(copy.pages.contents[0].text.content,new RegExp(SECRET));
  const bia=w.game.actors.get('A2');
  bia.flags={quedaco:{languageSkills:{draconic:{interpretar:false,dialogar:false}}}};
  w.master.hooks.updateActor(bia,{flags:{quedaco:{languageSkills:{draconic:{interpretar:false}}}}});
  await w.master.idle();
  assert.doesNotMatch(dump(copy),new RegExp(SECRET));
  assert.match(copy.pages.contents[0].text.content,/Bia não entende/);
  bia.flags={};
  w.master.hooks.updateActor(bia,{'flags.quedaco.languageSkills':{'-=draconic':null}});
  await w.master.idle();
  assert.match(copy.pages.contents[0].text.content,new RegExp(SECRET));
});
test('ganchos do Mestre: página nova ou editada na original refaz as cópias; apagar a anotação apaga cópias e arquivo',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'Carta'},'p1');
  const note=await w.fromUuid(uuid);
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A3']},'p1');
  const [page]=await note.createEmbeddedDocuments('JournalEntryPage',[{name:'Nova',text:{content:'<p>novo</p>'},flags:{quedaco:{lang:'common',pageAuthor:'A1'}}}]);
  w.master.hooks.createJournalEntryPage(page);await w.master.idle();
  const copy=journal(w).find(copyData);
  assert.equal(copy.pages.size,2);
  page.update({'text.content':'<p>editado</p>'});
  w.master.hooks.updateJournalEntryPage(page);await w.master.idle();
  assert.ok(copy.pages.contents.some(p=>p.text.content==='<p>editado</p>'));
  await note.deleteEmbeddedDocuments('JournalEntryPage',[page.id]);
  w.master.hooks.deleteJournalEntryPage(page);await w.master.idle();
  assert.equal(copy.pages.size,1);
  await w.ask(QUERY.append,{noteUuid:copy.uuid,title:'r',lang:'common',text:'x'},'p2');
  note.pages.contents[0].update({'flags.quedaco.pageAuthor':'A1'});
  w.master.hooks.deleteJournalEntry(note);await w.master.idle();
  assert.equal(journal(w).filter(e=>copyData(e)||archiveOf(e)).length,0,'cópias e arquivo somem; nada do jogo some sem querer');
});
test('jogador mexendo direto em sharedWith: o Mestre limpa o que não é da pasta da sessão',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  const note=await w.fromUuid(uuid);
  await note.update({'flags.quedaco.note.sharedWith':['A3','A4','A1']});
  const changed={flags:{quedaco:{note:{sharedWith:['A3','A4','A1']}}}};
  await w.master.hooks.updateJournalEntry(note,changed,{},'p1');
  await w.master.idle();
  await w.master.hooks.updateJournalEntry(note,{flags:{quedaco:{note:{sharedWith:['A3']}}}},{},'gm');// o Foundry dispara de novo depois da limpeza
  await w.master.idle();
  assert.deepEqual(noteData(note).sharedWith,['A3']);
  assert.deepEqual(journal(w).filter(copyData).map(c=>copyData(c).recipient),['A3']);
});
test('passar uma anotação antiga para um personagem (só Mestre)',async()=>{
  const w=world();
  const {JournalEntry}=w;
  const old=await JournalEntry.create({name:'Velha',ownership:{default:2},pages:[{name:'p',text:{content:'x'}}]});
  await assert.rejects(w.ask(QUERY.assign,{noteUuid:old.uuid,actorId:'A1'},'p1'),/Só o Mestre/);
  assert.equal(noteData(old),null);
  await w.ask(QUERY.assign,{noteUuid:old.uuid,actorId:'A1'},'gm');
  assert.deepEqual(noteData(old),{author:'A1',sharedWith:[]});
  assert.deepEqual(folderPathOf(old),['Anotações dos personagens','Ana']);
  assert.deepEqual(old.ownership,{default:0,gm:3,p1:3,p2:0});
  await assert.rejects(w.ask(QUERY.assign,{noteUuid:old.uuid,actorId:'ZZ'},'gm'),/Escolha um personagem/);
});
test('fullSync: apaga cópia sem original e refaz permissões ao Mestre entrar',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A3']},'p1');
  const note=await w.fromUuid(uuid);
  note.ownership={default:2};
  w.game.journal.delete(note.id);
  await w.master.fullSync();
  assert.equal(journal(w).filter(copyData).length,0);
  w.game.journal.set(note.id,note);
  await w.master.fullSync();
  assert.deepEqual(note.ownership,{default:0,gm:3,p1:3,p2:0});
  assert.equal(journal(w).filter(copyData).length,1);
});
test('pedido ao Mestre: sem Mestre ativo avisa; Mestre ativo executa direto; outro cliente usa query',async()=>{
  const w=world();
  const calls=[];
  const request=createRequester({game:w.game,master:{handle:(name,data,user)=>{calls.push(['direto',name,user.id]);return 'ok';}}});
  assert.equal(await request('x',{}),'ok');
  assert.deepEqual(calls,[['direto','x','gm']]);
  w.game.user=w.user('p1');
  w.user('gm').query=async(name,data,options)=>{calls.push(['query',name,options.timeout]);return 'q';};
  assert.equal(await request('y'),'q');
  assert.deepEqual(calls.at(-1),['query','y',20000]);
  w.user('gm').active=false;
  await assert.rejects(request('z'),{message:NO_GM});
});
test('registerCharacterNotes: registra pedidos, ganchos e configuração sem erro, e as travas de escrita funcionam',async()=>{
  const w=world();
  const hooks=new Map(),warnings=[];
  const Hooks={on:(name,fn)=>hooks.set(name,fn),once:(name,fn)=>hooks.set(`once:${name}`,fn)};
  const CONFIG={queries:{},SKYFALL:{languages:{draconic:{label:'draconic'}}}};
  const registered=[];
  w.game.settings.register=(scope,key,data)=>registered.push([scope,key,data.config,data.scope]);
  w.game.user=w.user('p1');
  const ui={notifications:{warn:message=>warnings.push(message),info(){}},journal:{render(){}}};
  const api=registerCharacterNotes({...w,CONFIG,Hooks,ui});
  assert.deepEqual(registered,[['quedaco',SETTING_FOLDER,false,'world']]);
  assert.deepEqual(Object.keys(CONFIG.queries).sort(),Object.values(QUERY).sort());
  for(const name of ['renderJournalDirectory','renderJournalEntryPageTextSheet','getHeaderControlsJournalEntrySheet','getJournalEntryContextOptions','preCreateJournalEntryPage','preUpdateJournalEntryPage','updateUser','updateJournalEntryPage','once:ready'])assert.ok(hooks.has(name),name);
  const note=await w.fromUuid((await w.ask(QUERY.create,{title:'x'},'p1')).uuid);
  note.pages.contents[0].update({'flags.quedaco.lang':'common'});
  // criar página em idioma que a Ana domina: ok e grava idioma e autor da página
  const pageData={flags:{quedaco:{lang:'draconic'}}},page={parent:note,updateSource(data){this.data=data;}};
  assert.equal(api.preCreatePage(page,pageData),undefined);
  assert.deepEqual(page.data.flags.quedaco,{lang:'draconic',pageAuthor:'A1'});
  // Ana tem draconic só para Interpretar: bloqueia
  const ana=w.game.actors.get('A1');ana.flags={quedaco:{languageSkills:{draconic:{interpretar:true,dialogar:false}}}};
  assert.equal(api.preCreatePage(page,pageData),false);
  assert.match(warnings.at(-1),/não sabe dialogar/);
  // editar a página própria: só texto/nome/idioma são conferidos
  const own=note.pages.contents[0];own.parent=note;
  assert.equal(api.preUpdatePage(own,{sort:5}),undefined);
  assert.equal(api.preUpdatePage(own,{flags:{quedaco:{lang:'draconic'}}}),false);
  assert.equal(api.preUpdatePage(own,{text:{content:'oi'}}),undefined);
  // página de outro personagem não pode ser editada pelo autor
  const foreign={id:'PF',parent:note,flags:{quedaco:{lang:'common',pageAuthor:'A2'}}};
  assert.equal(api.preUpdatePage(foreign,{text:{content:'x'}}),false);
  // cópia é só leitura
  const copyDoc={flags:{quedaco:{sharedCopy:{source:'JournalEntry.x',recipient:'A1'}}}};
  assert.equal(api.preCreatePage({parent:copyDoc,updateSource(){}},{}),false);
  // botões: só o autor compartilha; só o recebedor acrescenta
  assert.equal(api.canShare(note),true);
  assert.equal(api.canAppend(note),false);
  w.game.user=w.user('p2');
  assert.equal(api.canShare(note),false);
});
test('registerCharacterNotes: barra do Mestre e do jogador, seletor de idioma da página e rótulo',async()=>{
  const w=world();
  const hooks=new Map(),inserted=[];
  const Hooks={on:(name,fn)=>hooks.set(name,fn),once(){}};
  const ui={notifications:{warn(){}, info(){}},journal:{render(){}}};
  const box=()=>{const e={removed:0,html:[],querySelectorAll:()=>[],querySelector:selector=>selector==='.directory-header'?header:null};return e;};
  const header={classList:{toggle(){}},querySelector:selector=>selector==='.header-actions'?{insertAdjacentHTML:(where,html)=>inserted.push([where,html])}:null,insertAdjacentHTML:(where,html)=>inserted.push([where,html])};
  w.game.user=w.user('p1');
  const api=registerCharacterNotes({...w,CONFIG:{queries:{},SKYFALL:{languages:{draconic:{label:'draconic'}}}},Hooks,ui});
  const note=await w.fromUuid((await w.ask(QUERY.create,{title:'x'},'p1')).uuid);
  const element={querySelectorAll:()=>[],querySelector:selector=>selector==='.directory-header'?header:null};
  api.renderBar({},element);
  assert.match(inserted.at(-1)[1],/Escrevendo como/);
  assert.match(inserted.at(-1)[1],/Ana/);
  assert.match(inserted.at(-1)[1],/Bia/);
  assert.doesNotMatch(inserted.at(-1)[1],/Caio/,'só os personagens de que o usuário é dono');
});
test('HTML: seletor, diálogos e rótulos escapam nomes e mostram o motivo do idioma bloqueado',()=>{
  assert.match(notesBarHtml({isGM:false,characters:[{id:'A1',name:'<Ana>'}],activeId:'A1'}),/&lt;Ana&gt;/);
  assert.match(notesBarHtml({isGM:false,characters:[{id:'A1',name:'Ana'}],activeId:''}),/Escolha um personagem[\s\S]*disabled/);
  assert.match(notesBarHtml({isGM:false,characters:[]}),/não é dono/);
  assert.match(notesBarHtml({isGM:true,folderName:'<b>S</b>'}),/Pasta da sessão: <strong>&lt;b&gt;S&lt;\/b&gt;<\/strong>/);
  assert.match(notesBarHtml({isGM:true}),/nenhuma/);
  const share=shareDialogHtml([{id:'A2',name:'Bia & Cia'},{id:'A3',name:'Caio'}],['A3']);
  assert.match(share,/value="A3" checked/);
  assert.match(share,/Bia &amp; Cia/);
  assert.doesNotMatch(share,/value="A2" checked/);
  assert.match(shareDialogHtml([]),/pasta da sessão/);
  const options=[{id:'common',label:'Comum',enabled:true,reason:''},{id:'draconic',label:'Dracônico',enabled:false,reason:'Conhece, mas não sabe dialogar neste idioma'}];
  const append=appendDialogHtml(options);
  assert.match(append,/<option value="draconic" disabled title="Conhece, mas não sabe dialogar neste idioma">Dracônico — Conhece/);
  assert.match(append,/<option value="common" selected>/);
  const select=pageLangSelectHtml(options,'draconic',{disabled:true,reason:'Só quem escreveu'});
  assert.match(select,/name="flags\.quedaco\.lang" disabled title="Só quem escreveu"/);
  assert.match(pageLangNoteHtml('Dracônico <x>'),/Escrito em Dracônico &lt;x&gt;/);
  assert.match(folderDialogHtml([{id:'F1',label:'A › B'}],'F1'),/value="F1" selected>A › B/);
  assert.match(folderDialogHtml([]),/Não há pastas/);
  assert.equal(folderLabel({name:'B',folder:{name:'A',folder:null}}),'A › B');
  const registry=[{id:'common',label:'Comum'},{id:'draconic',label:'Dracônico'}];
  assert.equal(languageOptionsFor({isGM:true,actor:null,registry}).every(o=>o.enabled),true);
  const caio={system:{languages:['draconic']},flags:{quedaco:{languageSkills:{draconic:{interpretar:true,dialogar:false}}}}};
  assert.equal(languageOptionsFor({isGM:false,actor:caio,registry}).find(o=>o.id==='draconic').enabled,false);
  assert.equal(hasPath({a:{b:1}},'a.b'),true);
  assert.equal(hasPath({'a.b':1},'a.b'),true);
  assert.equal(hasPath({a:{}},'a.b'),false);
  assert.equal(hasPath(null,'a'),false);
});

// ── Correções da etapa 5 ──
test('título de página em idioma que o recebedor não entende vai embaralhado, e o nome da cópia não o revela',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'Mapa do tesouro'},'p1');
  const note=await w.fromUuid(uuid);
  note.pages.contents[0].update({'flags.quedaco.lang':'draconic','text.content':`<p>${SECRET}</p>`});
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2','A3']},'p1');
  const copies=journal(w).filter(copyData);
  const bia=copies.find(c=>copyData(c).recipient==='A2'),caio=copies.find(c=>copyData(c).recipient==='A3');
  assert.equal(bia.pages.contents[0].name,'Mapa do tesouro');
  assert.doesNotMatch(dump(caio),/Mapa do tesouro|tesouro/);
  assert.doesNotMatch(caio.name,/tesouro/);
  assert.match(caio.name,/\(de Ana\)$/);
});
test('página de outro personagem: o autor que não entende o idioma vê título embaralhado; o arquivo guarda o verdadeiro',async()=>{
  const w=world({extraActors:[{id:'A5',name:'Eva',system:{languages:[]},perm:{p2:3},folder:{id:'FS',name:'Sessão 3',folder:null}}]});
  const {uuid}=await w.ask(QUERY.create,{title:'Carta'},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2','A3']},'p1');
  w.user('p2').character=w.game.actors.get('A3');
  w.game.actors.get('A3').system.languages=['draconic'];
  await w.ask(QUERY.append,{noteUuid:uuid,title:'Titulo secreto do Caio',lang:'draconic',text:'Texto secreto'},'p2');
  const note=await w.fromUuid(uuid);
  w.game.actors.get('A1').system.languages=[];
  await w.master.syncAuthorView(note);
  const added=note.pages.contents.at(-1);
  assert.doesNotMatch(JSON.stringify({n:added.name,t:added.text.content}),/secreto/);
  const archive=journal(w).find(e=>archiveOf(e));
  assert.equal(archive.pages.contents[0].name,'Titulo secreto do Caio');
});
test('pastas são achadas pelo id do ator: renomear o ator renomeia a pasta, sem criar outra',async()=>{
  const w=world();
  const {uuid}=await w.ask(QUERY.create,{title:'x'},'p1');
  await w.ask(QUERY.share,{noteUuid:uuid,targets:['A2']},'p1');
  const before=w.game.folders.size;
  const ana=w.game.actors.get('A1');
  assert.equal(w.game.folders.contents.find(f=>f.name==='Ana').flags.quedaco.notesActor,'A1');
  ana.name='Ana Maria';
  w.master.hooks.updateActor(ana,{name:'Ana Maria'});
  await w.master.idle();
  assert.ok(w.game.folders.contents.some(f=>f.name==='Ana Maria'&&f.flags.quedaco.notesActor==='A1'));
  assert.ok(!w.game.folders.contents.some(f=>f.name==='Ana'));
  const again=await w.ask(QUERY.create,{title:'y'},'p1');
  assert.deepEqual(folderPathOf(await w.fromUuid(again.uuid)),['Anotações dos personagens','Ana Maria']);
  assert.equal(w.game.folders.size,before);
  const shared=w.game.folders.contents.find(f=>f.flags.quedaco?.notesShared);
  assert.equal(shared.flags.quedaco.notesActor,'A2');
});
test('pasta antiga achada por nome ganha a marca do ator',async()=>{
  const w=world();
  const root=await w.Folder.create({name:'Anotações dos personagens',type:'JournalEntry',folder:null});
  const old=await w.Folder.create({name:'Ana',type:'JournalEntry',folder:root.id});
  await w.ask(QUERY.create,{title:'x'},'p1');
  assert.equal(old.flags.quedaco.notesActor,'A1');
  assert.equal(w.game.folders.contents.filter(f=>f.name==='Ana').length,1);
});
test('blankUnreadable: esvazia na memória do jogador o que ele não pode ler (casca fica), e só isso',async()=>{
  const w=world();
  const ui={notifications:{warn(){},info(){}},journal:{render(){}}};
  w.game.user=w.user('p1');
  const api=registerCharacterNotes({...w,CONFIG:{queries:{}},Hooks:{on(){},once(){}},ui});
  const note=await w.fromUuid((await w.ask(QUERY.create,{title:'Diário'},'p1')).uuid);
  note.pages.contents[0].update({'text.content':`<p>${SECRET}</p>`});
  const old=await w.JournalEntry.create({name:'Antiga',flags:{},pages:[{name:'p',text:{content:'<p>velha</p>'}}]});
  let closed=0;note.sheet={close(){closed++;}};
  note.testUserPermission=()=>true;old.testUserPermission=()=>false;
  assert.equal(api.blankUnreadable(note),false,'pode ler: fica como está');
  assert.equal(api.blankUnreadable(old),false,'sem marca do módulo: não é gerenciada aqui');
  assert.match(JSON.stringify(note.pages.contents[0].text),/Segredo/);
  note.testUserPermission=()=>false;
  assert.equal(api.blankUnreadable(note),true);
  assert.equal(closed,1);
  assert.ok(w.game.journal.has(note.id),'a casca continua para as próximas mensagens do servidor');
  assert.doesNotMatch(dump(note),/Segredo|Diário/);
  assert.equal(api.blankUnreadable(note),false,'já esvaziada');
  assert.match(old.pages.contents[0].text.content,/velha/);
  w.game.user=w.user('gm');
  const other=await w.fromUuid((await w.ask(QUERY.create,{title:'Outra'},'p1')).uuid);
  other.testUserPermission=()=>false;
  assert.equal(api.blankUnreadable(other),false,'Mestre nunca perde');
});
test('trocar de personagem recarrega o cliente depois de o Mestre refazer as permissões',async()=>{
  const w=world();
  const ui={notifications:{warn(){},info(){}},journal:{render(){}}};
  w.game.user=w.user('p1');
  let reloads=0;
  w.user('gm').query=(name,data)=>w.master.handle(name,data,w.user('p1'));
  const api=registerCharacterNotes({...w,CONFIG:{queries:{}},Hooks:{on(){},once(){}},ui,reload:()=>reloads++});
  await api.switchCharacter('A2');
  assert.equal(w.user('p1').character.id,'A2');
  assert.equal(reloads,1);
  w.user('gm').active=false;
  await api.switchCharacter('A1');
  assert.equal(reloads,1,'sem Mestre não recarrega');
});
