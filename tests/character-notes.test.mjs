import test from 'node:test';
import assert from 'node:assert/strict';
import {noteOwnership,copyOwnership,planSharedCopies,buildCopyPages,validatePageWrite,validateShare,validateNoteCreate,notesToRefresh,canSeeNote,folderPath,ROOT_FOLDER,SHARED_FOLDER,OWNERSHIP,NEED_ACTOR} from '../src/character-notes.mjs';

const actor=(id,name,languages=[],skills)=>({id,name,system:{languages},flags:skills?{quedaco:{languageSkills:skills}}:{}});
const ana=actor('A1','Ana',['draconic']),bia=actor('A2','Bia'),caio=actor('A3','Caio',['draconic'],{draconic:{interpretar:true,dialogar:false}});
const user=(id,character,isGM=false)=>({id,isGM,character});
const gm=user('gm',null,true),p1=user('p1','A1'),p2=user('p2','A3'),p3=user('p3','A2');
const note=(author,sharedWith=[],pages=[])=>({id:'N1',flags:{quedaco:{note:{author,sharedWith}}},pages});
const copyDoc=(id,recipient)=>({id,flags:{quedaco:{sharedCopy:{source:'JournalEntry.N1',recipient}}}});
const SECRET='Segredo do dragao';
const pageDrac={id:'P1',name:'Carta',flags:{quedaco:{lang:'draconic'}},text:{content:`<p>${SECRET}</p>`}};

test('pastas e constantes',()=>{
  assert.deepEqual(folderPath(ana),[ROOT_FOLDER,'Ana']);
  assert.deepEqual(folderPath(ana,true),[ROOT_FOLDER,'Ana',SHARED_FOLDER]);
});
test('ownership da original: autor 3, Mestre 3, outros 0; trocar de personagem do jogador muda o resultado',()=>{
  const n=note('A1');
  assert.deepEqual(noteOwnership(n,[gm,p1,p2]),{default:0,gm:3,p1:3,p2:0});
  const trocou={...p1,character:'A2'};
  assert.equal(noteOwnership(n,[gm,trocou,p2]).p1,0);
  assert.equal(noteOwnership(note('A2'),[trocou]).p1,3);
});
test('jogador com 2 personagens: só o ativo é dono; user.character pode ser o ator',()=>{
  const u=user('u',ana);
  assert.equal(noteOwnership(note('A1'),[u]).u,3);
  assert.equal(noteOwnership(note('A2'),[u]).u,0);
  assert.equal(noteOwnership(note('A1'),[user('semAtivo',null)]).semAtivo,0);
});
test('ownership da cópia: recebedor observador, Mestre 3, outros 0',()=>{
  assert.deepEqual(copyOwnership('A3',[gm,p1,p2]),{default:0,gm:3,p1:0,p2:2});
});
test('canSeeNote: original só do autor, cópia só do recebedor, Mestre tudo, sem marca = livre',()=>{
  assert.equal(canSeeNote({user:p1,note:note('A1')}),true);
  assert.equal(canSeeNote({user:p2,note:note('A1')}),false);
  assert.equal(canSeeNote({user:gm,note:note('A1')}),true);
  assert.equal(canSeeNote({user:p2,note:copyDoc('C1','A3')}),true);
  assert.equal(canSeeNote({user:p1,note:copyDoc('C1','A3')}),false);
  assert.equal(canSeeNote({user:p1,note:{flags:{}}}),true);
});
test('planSharedCopies: cria, mantém, apaga quem saiu e duplicatas; nunca o autor',()=>{
  const n=note('A1',['A2','A3','A1']);
  assert.deepEqual(planSharedCopies(n,[]),{create:['A2','A3'],keep:[],remove:[]});
  const plan=planSharedCopies(note('A1',['A3']),[copyDoc('C2','A2'),copyDoc('C3','A3'),copyDoc('C4','A3')]);
  assert.deepEqual(plan,{create:[],keep:[{copyId:'C3',recipient:'A3'}],remove:['C2','C4']});
  assert.deepEqual(planSharedCopies(note('A1',[]),[copyDoc('C2','A2')]).remove,['C2']);
});
test('cópia com idioma que o recebedor não interpreta: aviso, embaralhado e original ausente em toda a cópia',()=>{
  const pages=buildCopyPages(note('A1',['A2'],[pageDrac]),{...bia,name:'<Bia>'},{label:id=>id==='draconic'?'Dracônico':id});
  assert.equal(pages.length,1);
  const all=JSON.stringify(pages);
  assert.ok(!all.includes('Segredo')&&!all.includes('dragao'));
  assert.match(pages[0].text.content,/Escrito em Dracônico — &lt;Bia&gt; não entende/);
  assert.ok(!pages[0].text.content.includes('<Bia>'));
  assert.equal(pages[0].flags.quedaco.lang,'draconic');
  assert.equal(pages[0].flags.quedaco.pageAuthor,'A1');
  assert.equal(pages[0].flags.quedaco.sourcePage,'P1');
});
test('cópia com idioma interpretado mantém o conteúdo; página sem idioma = comum',()=>{
  const comum={id:'P2',name:'Nota',text:{content:'<p>Oi</p>'}};
  const pages=buildCopyPages(note('A1',['A3'],[pageDrac,comum]),caio);
  assert.equal(pages[0].text.content,`<p>${SECRET}</p>`);
  assert.equal(pages[1].text.content,'<p>Oi</p>');
  assert.equal(pages[1].flags.quedaco.lang,'common');
  assert.equal(buildCopyPages(note('A1',['A2'],[comum]),bia)[0].text.content,'<p>Oi</p>');
});
test('validateNoteCreate',()=>{
  assert.equal(validateNoteCreate({user:p1,activeActor:null}),NEED_ACTOR);
  assert.equal(validateNoteCreate({user:p1,activeActor:ana}),'');
  assert.equal(validateNoteCreate({user:gm,activeActor:null}),'');
});
test('validatePageWrite: autor com Dialogar ok; sem Dialogar bloqueia; Mestre isento; sem personagem bloqueia',()=>{
  const n=note('A1',['A3'],[pageDrac]);
  assert.equal(validatePageWrite({user:p1,activeActor:ana,note:n,lang:'draconic',isNewPage:true}),'');
  assert.equal(validatePageWrite({user:p1,activeActor:ana,note:n,lang:'elvish',isNewPage:true}).length>0,true);
  assert.equal(validatePageWrite({user:gm,activeActor:null,note:n,lang:'elvish',isNewPage:true}),'');
  assert.equal(validatePageWrite({user:p1,activeActor:null,note:n,lang:'common',isNewPage:true}),NEED_ACTOR);
  assert.equal(validatePageWrite({user:p1,activeActor:ana,note:n,lang:'common',page:{id:'P2'},isNewPage:false}),'');
});
test('recebedor acrescenta página: ok em idioma que dialoga, bloqueado em idioma que só interpreta, bloqueado se não está no compartilhamento',()=>{
  const n=note('A1',['A3']);
  assert.equal(validatePageWrite({user:p2,activeActor:caio,note:n,lang:'common',isNewPage:true}),'');
  assert.match(validatePageWrite({user:p2,activeActor:caio,note:n,lang:'draconic',isNewPage:true}),/não sabe dialogar/);
  assert.match(validatePageWrite({user:p3,activeActor:bia,note:n,lang:'common',isNewPage:true}),/não tem acesso/);
});
test('editar página de outro autor é bloqueado; a própria página do recebedor pode',()=>{
  const n=note('A1',['A3']);
  const doCaio={id:'P9',flags:{quedaco:{lang:'common',pageAuthor:'A3'}}};
  assert.ok(validatePageWrite({user:p1,activeActor:ana,note:n,lang:'common',page:doCaio,isNewPage:false}));
  assert.ok(validatePageWrite({user:p2,activeActor:caio,note:n,lang:'common',page:{id:'P1'},isNewPage:false}));
  assert.equal(validatePageWrite({user:p2,activeActor:caio,note:n,lang:'common',page:doCaio,isNewPage:false}),'');
});
test('validateShare: só o autor, alvos dentro da pasta, nunca o autor; compartilhar fora da pasta é bloqueado',()=>{
  const n=note('A1');
  const base={user:p1,note:n,activeActor:ana,allowedActorIds:['A2','A3']};
  assert.equal(validateShare({...base,targets:['A2']}),'');
  assert.match(validateShare({...base,targets:['A9']}),/pasta escolhida/);
  assert.match(validateShare({...base,targets:['A1']}),/próprio autor/);
  assert.match(validateShare({...base,user:p3,activeActor:bia,targets:['A3']}),/Só o autor/);
  assert.equal(validateShare({...base,user:gm,activeActor:null,targets:['A9']}),'');
});
test('notesToRefresh: troca de personagem, marcas, compartilhamento e página',()=>{
  const n1=note('A1',['A3']),n2={...note('A2',['A3']),id:'N2'},notes=[n1,n2];
  const troca=notesToRefresh({type:'character-changed',previousActorId:'A1',actorId:'A2'},notes);
  assert.deepEqual(troca.ownership.sort(),['N1','N2']);
  assert.deepEqual(notesToRefresh({type:'character-changed',previousActorId:'A1',actorId:'A9'},notes).ownership,['N1']);
  const marcas=notesToRefresh({type:'skills-changed',actorId:'A3'},notes);
  assert.deepEqual(marcas.copies,[{noteId:'N1',recipients:['A3']},{noteId:'N2',recipients:['A3']}]);
  assert.deepEqual(marcas.ownership,[]);
  assert.deepEqual(notesToRefresh({type:'share-changed',noteId:'N1'},notes).copies,[{noteId:'N1',recipients:null}]);
  assert.deepEqual(notesToRefresh({type:'page-changed',noteId:'NX'},notes).copies,[]);
  assert.deepEqual(notesToRefresh({type:'?'},notes),{ownership:[],copies:[]});
});
