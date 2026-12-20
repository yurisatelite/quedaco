// Anotações por personagem (etapa 4): liga o modelo puro (character-notes.mjs) e as regras de idioma (language-skills.mjs) ao Foundry v14.
// Duas metades: (1) o MESTRE ATIVO executa tudo o que mexe em permissão e em cópias, numa fila serial, e responde a pedidos
// dos jogadores por CONFIG.queries; (2) o cliente mostra o seletor de personagem, a ficha com idioma por página e os diálogos.
// Plano: docs/PLANO-IDIOMAS-E-ANOTACOES.md. Tudo aqui recebe `env` (game, classes do Foundry) para poder ser testado sem o Foundry.
import {
  SCOPE,FLAG_NOTE,FLAG_COPY,FLAG_LANG,FLAG_PAGE_AUTHOR,FLAG_SOURCE_PAGE,FLAG_ARCHIVE,FLAG_FOLDER_ACTOR,FLAG_FOLDER_SHARED,NEED_ACTOR,SHARED_FOLDER,ROOT_FOLDER,copyDisplayName,languageVersionTitle,
  noteData,copyData,archiveOf,pageLang,activeActorId,archivePath,noteOwnership,copyOwnership,archiveOwnership,
  planSharedCopies,buildCopyPages,trueNote,authorViewUpdates,orphanArchivePages,languageVersionHTML,effectiveUsers,actorsInFolderTree,
  planAppendPage,validateNoteCreate,validatePageWrite,validateShare,notesToRefresh
} from './character-notes.mjs';
import {COMMON,canInterpret,languageLabel,languageRegistry,writableLanguagesFor,normalizeLanguageId} from './language-skills.mjs';

export const SETTING_FOLDER='notesShareFolder';
export const QUERY={create:`${SCOPE}.notesCreate`,share:`${SCOPE}.notesShare`,append:`${SCOPE}.notesAppend`,reapply:`${SCOPE}.notesReapply`,assign:`${SCOPE}.notesAssign`};
export const NO_GM='O Mestre precisa estar conectado para isso.';
const MAX_TITLE=120;

// ── Pequenas ajudas ──
export const esc=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
/** Existe a chave (aceita caminho com pontos, aninhado ou já "achatado")? */
export function hasPath(object,path){
  if(object&&typeof object==='object'&&path in object)return true;
  let current=object;
  for(const key of path.split('.')){if(current==null||typeof current!=='object'||!(key in current))return false;current=current[key];}
  return true;
}
const sameOwnership=(current,wanted)=>Object.entries(wanted).every(([key,value])=>(current?.[key]??current?.default??0)===value);
const textTitle=value=>String(value??'').trim().slice(0,MAX_TITLE);
const asList=collection=>Array.from(collection?.contents??collection??[]);
const textPages=entry=>asList(entry?.pages).filter(page=>(page.type??'text')==='text');
const pageSnapshot=page=>({id:page.id,name:page.name,sort:page.sort,flags:page.flags??{},text:{content:page.text?.content??''}});
const noteSnapshot=entry=>({id:entry.id,uuid:entry.uuid,name:entry.name,flags:entry.flags??{},pages:textPages(entry).map(pageSnapshot)});
const fail=message=>{throw new Error(message);};

// ══════════════════════════════════════════════════════════════
//  MESTRE: pastas, permissões, cópias, arquivo e pedidos dos jogadores
// ══════════════════════════════════════════════════════════════
export function createNotesMaster(env={}){
  const g=()=>env.game??globalThis.game;
  const cls=name=>env[name]??globalThis.foundry?.documents?.[name]??globalThis[name];
  const find=uuid=>(env.fromUuid??globalThis.fromUuid)(uuid);
  const label=id=>languageLabel(id,g(),env.CONFIG??globalThis.CONFIG);
  const log=(...args)=>(env.console??console).warn('quedaco',...args);

  // Fila serial: um trabalho por vez no Mestre. `schedule` junta pedidos iguais que ainda não começaram.
  let chain=Promise.resolve();const pending=new Set();
  const enqueue=job=>{const run=chain.then(job);chain=run.catch(()=>{});return run;};
  const schedule=(key,job)=>{
    if(pending.has(key))return Promise.resolve();
    pending.add(key);
    return enqueue(()=>{pending.delete(key);return job();}).catch(error=>log('anotações:',key,error));
  };
  const idle=()=>chain;

  const journal=()=>Array.from(g().journal??[]);
  const isOriginal=entry=>Boolean(entry)&&Boolean(noteData(entry))&&!copyData(entry);
  const originals=()=>journal().filter(isOriginal);
  const copiesOf=note=>journal().filter(entry=>copyData(entry)?.source===note.uuid);
  const archiveEntryFor=note=>journal().find(entry=>archiveOf(entry)===note.id);
  const archivePagesOf=archive=>archive?textPages(archive).map(pageSnapshot):[];

  // Usuários "efetivos": o personagem só vale se o usuário é dono do ator.
  const owns=(user,actorId)=>{const actor=g().actors.get(actorId);return Boolean(actor)&&actor.type==='character'&&Boolean(actor.testUserPermission?.(user,'OWNER'));};
  const users=()=>effectiveUsers(Array.from(g().users),owns);
  const effective=user=>users().find(entry=>entry.id===user?.id)??{id:user?.id,isGM:Boolean(user?.isGM),character:''};
  const actorOf=effectiveUser=>effectiveUser?.character?g().actors.get(effectiveUser.character)??null:null;

  // ── Pastas ──
  const parentIdOf=f=>f.folder?.id??f.folder??null;
  const journalFolders=()=>Array.from(g().folders??[]).filter(f=>f.type==='JournalEntry');
  /** Garante uma pasta por caminho de nomes (usado para a raiz e o arquivo do Mestre). */
  async function ensureFolder(names){
    let parent=null;
    for(const name of names){
      const parentId=parent?.id??null;
      let folder=journalFolders().find(f=>f.name===name&&parentIdOf(f)===parentId);
      if(!folder)folder=await cls('Folder').create({name,type:'JournalEntry',folder:parentId});
      parent=folder;
    }
    return parent;
  }
  /** Pasta do personagem (ou a "Compartilhadas comigo" dele), achada pelo id do ator. Pasta antiga achada por nome ganha a marca;
   *  se o ator foi renomeado, a pasta é renomeada. */
  async function ensureActorFolder(actor,shared=false){
    const root=await ensureFolder([ROOT_FOLDER]);
    let own=journalFolders().find(f=>f.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]===actor.id&&!f.flags?.[SCOPE]?.[FLAG_FOLDER_SHARED]);
    if(!own)own=journalFolders().find(f=>f.name===actor.name&&parentIdOf(f)===root.id&&!f.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]);
    if(!own)own=await cls('Folder').create({name:actor.name,type:'JournalEntry',folder:root.id,flags:{[SCOPE]:{[FLAG_FOLDER_ACTOR]:actor.id}}});
    else{
      const diff={};
      if(own.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]!==actor.id)diff[`flags.${SCOPE}.${FLAG_FOLDER_ACTOR}`]=actor.id;
      if(own.name!==actor.name)diff.name=actor.name;
      if(parentIdOf(own)!==root.id)diff.folder=root.id;
      if(Object.keys(diff).length)await own.update(diff);
    }
    if(!shared)return own;
    let sub=journalFolders().find(f=>f.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]===actor.id&&f.flags?.[SCOPE]?.[FLAG_FOLDER_SHARED]);
    if(!sub)sub=journalFolders().find(f=>f.name===SHARED_FOLDER&&parentIdOf(f)===own.id);
    if(!sub)return cls('Folder').create({name:SHARED_FOLDER,type:'JournalEntry',folder:own.id,flags:{[SCOPE]:{[FLAG_FOLDER_ACTOR]:actor.id,[FLAG_FOLDER_SHARED]:true}}});
    const diff={};
    if(!sub.flags?.[SCOPE]?.[FLAG_FOLDER_SHARED]||sub.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]!==actor.id){diff[`flags.${SCOPE}.${FLAG_FOLDER_ACTOR}`]=actor.id;diff[`flags.${SCOPE}.${FLAG_FOLDER_SHARED}`]=true;}
    if(parentIdOf(sub)!==own.id)diff.folder=own.id;
    if(Object.keys(diff).length)await sub.update(diff);
    return sub;
  }

  // ── Permissões ──
  async function applyOwnership(entry,wanted){if(!sameOwnership(entry.ownership,wanted))await entry.update({ownership:wanted});}
  const syncOwnership=note=>applyOwnership(note,noteOwnership(note,users()));

  // ── Arquivo do Mestre (texto verdadeiro das páginas de outros personagens) ──
  async function ensureArchive(note){
    const existing=archiveEntryFor(note);
    if(existing)return existing;
    const folder=await ensureFolder(archivePath());
    return cls('JournalEntry').create({name:`Arquivo — ${note.name}`,folder:folder.id,ownership:archiveOwnership(users()),flags:{[SCOPE]:{[FLAG_ARCHIVE]:note.id}}});
  }
  /** Mantém, na original, a versão do autor das páginas escritas por outros e limpa páginas do arquivo sem página na original. */
  async function syncAuthorView(note){
    const archive=archiveEntryFor(note);
    if(!archive)return;
    const author=g().actors.get(noteData(note)?.author);
    const snap=noteSnapshot(note),pages=archivePagesOf(archive);
    const orphans=orphanArchivePages(snap,pages);
    if(orphans.length)await archive.deleteEmbeddedDocuments('JournalEntryPage',orphans);
    if(!author)return;
    const updates=authorViewUpdates(snap,pages.filter(page=>!orphans.includes(page.id)),author,{label});
    if(updates.length)await note.updateEmbeddedDocuments('JournalEntryPage',updates.map(update=>({_id:update.pageId,name:update.name,'text.content':update.content})));
  }

  // ── Cópias compartilhadas ──
  const copyName=(note,authorActor,recipient)=>copyDisplayName(noteSnapshot(note),recipient,authorActor);
  async function syncCopyPages(copy,desired){
    const existing=textPages(copy),bySource=new Map(),extra=[];
    for(const page of existing){const source=page.flags?.[SCOPE]?.[FLAG_SOURCE_PAGE];if(source&&!bySource.has(source))bySource.set(source,page);else extra.push(page.id);}
    const create=[],update=[],keep=new Set();
    for(const wanted of desired){
      const current=bySource.get(wanted.flags[SCOPE][FLAG_SOURCE_PAGE]);
      if(!current){create.push(wanted);continue;}
      keep.add(current.id);
      const diff={_id:current.id};
      if(current.name!==wanted.name)diff.name=wanted.name;
      if(current.sort!==wanted.sort)diff.sort=wanted.sort;
      if((current.text?.content??'')!==wanted.text.content)diff['text.content']=wanted.text.content;
      if(pageLang(current)!==wanted.flags[SCOPE][FLAG_LANG])diff[`flags.${SCOPE}.${FLAG_LANG}`]=wanted.flags[SCOPE][FLAG_LANG];
      if((current.flags?.[SCOPE]?.[FLAG_PAGE_AUTHOR]??'')!==wanted.flags[SCOPE][FLAG_PAGE_AUTHOR])diff[`flags.${SCOPE}.${FLAG_PAGE_AUTHOR}`]=wanted.flags[SCOPE][FLAG_PAGE_AUTHOR];
      if(Object.keys(diff).length>1)update.push(diff);
    }
    const remove=[...extra,...existing.filter(page=>!keep.has(page.id)&&!extra.includes(page.id)).map(page=>page.id)];
    if(remove.length)await copy.deleteEmbeddedDocuments('JournalEntryPage',remove);
    if(update.length)await copy.updateEmbeddedDocuments('JournalEntryPage',update);
    if(create.length)await copy.createEmbeddedDocuments('JournalEntryPage',create);
  }
  async function syncCopy(copy,note,archivePages,recipientId){
    const actor=g().actors.get(recipientId);
    if(!actor){await copy.delete();return;}
    const folder=await ensureActorFolder(actor,true);
    const author=g().actors.get(noteData(note)?.author);
    const updates={},name=copyName(note,author,actor),ownership=copyOwnership(recipientId,users());
    if(copy.name!==name)updates.name=name;
    if((copy.folder?.id??copy.folder??null)!==folder.id)updates.folder=folder.id;
    if(!sameOwnership(copy.ownership,ownership))updates.ownership=ownership;
    if(Object.keys(updates).length)await copy.update(updates);
    await syncCopyPages(copy,buildCopyPages(trueNote(noteSnapshot(note),archivePages),actor,{label}));
  }
  async function createCopy(note,archivePages,recipientId){
    const actor=g().actors.get(recipientId);
    if(!actor)return null;
    const folder=await ensureActorFolder(actor,true);
    const author=g().actors.get(noteData(note)?.author);
    return cls('JournalEntry').create({
      name:copyName(note,author,actor),folder:folder.id,ownership:copyOwnership(recipientId,users()),
      flags:{[SCOPE]:{[FLAG_COPY]:{source:note.uuid,recipient:recipientId}}},
      pages:buildCopyPages(trueNote(noteSnapshot(note),archivePages),actor,{label})
    });
  }
  /** Refaz as cópias de uma anotação. `recipients` (lista de actorId) limita o que é refeito; apagar quem saiu vale sempre. */
  async function syncCopies(note,recipients=null){
    const plan=planSharedCopies(note,copiesOf(note)),archivePages=archivePagesOf(archiveEntryFor(note));
    for(const id of plan.remove)await g().journal.get(id)?.delete();
    for(const {copyId,recipient} of plan.keep){
      if(recipients&&!recipients.includes(recipient))continue;
      const copy=g().journal.get(copyId);
      if(copy)await syncCopy(copy,note,archivePages,recipient);
    }
    for(const recipient of plan.create){
      if(recipients&&!recipients.includes(recipient))continue;
      await createCopy(note,archivePages,recipient);
    }
  }
  async function refreshNote(note,{ownership=true,copies=true,recipients=null}={}){
    if(ownership)await syncOwnership(note);
    await syncAuthorView(note);
    if(copies)await syncCopies(note,recipients);
  }
  async function fullSync(){
    const notes=originals(),uuids=new Set(notes.map(note=>note.uuid));
    for(const copy of journal().filter(entry=>copyData(entry)&&!uuids.has(copyData(entry).source)))await copy.delete();
    for(const note of notes){try{await refreshNote(note);}catch(error){log('anotações: não foi possível atualizar',note.name,error);}}
    for(const archive of journal().filter(entry=>archiveOf(entry)))await applyOwnership(archive,archiveOwnership(users()));
  }

  // ── Pedidos (rodam só no Mestre ativo; `user` é quem pediu, vindo do Foundry, nunca do cliente) ──
  const allowedActorIds=()=>actorsInFolderTree(Array.from(g().actors),g().settings.get(SCOPE,SETTING_FOLDER)||'').map(actor=>actor.id);
  async function resolveNote(uuid){
    const doc=typeof uuid==='string'&&uuid?await find(uuid):null;
    if(!doc||doc.documentName!=='JournalEntry')fail('Anotação não encontrada.');
    return doc;
  }
  async function resolveOriginal(uuid){
    const doc=await resolveNote(uuid),copy=copyData(doc);
    if(copy){const original=await find(copy.source);if(!isOriginal(original))fail('A anotação original não existe mais.');return {original,copy:doc,recipient:copy.recipient};}
    if(!isOriginal(doc))fail('Esta anotação não é de um personagem.');
    return {original:doc,copy:null,recipient:''};
  }

  async function createNote({user,title}){
    const eff=effective(user),actor=actorOf(eff);
    const error=validateNoteCreate({user:eff,activeActor:actor});
    if(error)fail(error);
    if(!actor)fail(NEED_ACTOR);
    const name=textTitle(title)||'Nova anotação',folder=await ensureActorFolder(actor);
    const flags={[SCOPE]:{[FLAG_NOTE]:{author:actor.id,sharedWith:[]}}};
    const entry=await cls('JournalEntry').create({
      name,folder:folder.id,flags,ownership:noteOwnership({flags},users()),
      pages:[{name,type:'text',text:{format:1,content:''},flags:{[SCOPE]:{[FLAG_LANG]:COMMON,[FLAG_PAGE_AUTHOR]:actor.id}}}]
    });
    return {id:entry.id,uuid:entry.uuid};
  }

  async function shareNote({user,noteUuid,targets}){
    const {original}=await resolveOriginal(noteUuid),eff=effective(user),actor=actorOf(eff);
    const list=[...new Set((Array.isArray(targets)?targets:[]).filter(id=>typeof id==='string'&&g().actors.get(id)))];
    if(!eff.isGM&&list.length&&!g().settings.get(SCOPE,SETTING_FOLDER))fail('O Mestre ainda não escolheu a pasta de atores da sessão.');
    const error=validateShare({user:eff,note:original,activeActor:actor,targets:list,allowedActorIds:allowedActorIds()});
    if(error)fail(error);
    await original.update({[`flags.${SCOPE}.${FLAG_NOTE}.sharedWith`]:list});
    await syncCopies(original);
    return {ok:true,count:list.length};
  }

  async function appendPage({user,noteUuid,title,lang,text}){
    const {original,copy,recipient}=await resolveOriginal(noteUuid),eff=effective(user),actor=actorOf(eff);
    if(copy&&!eff.isGM&&(!actor||recipient!==actor.id))fail('Esta cópia não é do seu personagem.');
    const plan=planAppendPage({user:eff,activeActor:actor,note:original,lang,title,text});
    if(plan.error)fail(plan.error);
    const {name,lang:language,pageAuthor,html}=plan.page;
    const author=g().actors.get(noteData(original).author);
    const sort=Math.max(0,...textPages(original).map(page=>page.sort??0))+100000;
    const flags={[SCOPE]:{[FLAG_LANG]:language,[FLAG_PAGE_AUTHOR]:pageAuthor}};
    if(!pageAuthor||pageAuthor===author?.id){
      await original.createEmbeddedDocuments('JournalEntryPage',[{name,type:'text',sort,text:{format:1,content:html},flags}]);
    }else{
      const [page]=await original.createEmbeddedDocuments('JournalEntryPage',[{name:languageVersionTitle(name,language,author),type:'text',sort,text:{format:1,content:languageVersionHTML(html,language,author,label)},flags}]);
      try{
        const archive=await ensureArchive(original);
        await archive.createEmbeddedDocuments('JournalEntryPage',[{name,type:'text',sort,text:{format:1,content:html},flags:{[SCOPE]:{[FLAG_SOURCE_PAGE]:page.id,[FLAG_LANG]:language,[FLAG_PAGE_AUTHOR]:pageAuthor}}}]);
      }catch(error){await page.delete();throw error;}
    }
    await syncCopies(original);
    return {ok:true};
  }

  async function assignNote({user,noteUuid,actorId}){
    if(!user?.isGM)fail('Só o Mestre pode passar uma anotação para um personagem.');
    const entry=await resolveNote(noteUuid),actor=typeof actorId==='string'?g().actors.get(actorId):null;
    if(copyData(entry)||archiveOf(entry))fail('Esta anotação é uma cópia gerenciada e não pode ser passada.');
    if(!actor||actor.type!=='character')fail('Escolha um personagem.');
    const folder=await ensureActorFolder(actor);
    await entry.update({folder:folder.id,[`flags.${SCOPE}.${FLAG_NOTE}.author`]:actor.id,[`flags.${SCOPE}.${FLAG_NOTE}.sharedWith`]:[]});
    await refreshNote(entry);
    return {ok:true};
  }

  async function reapply(){await fullSync();return {ok:true};}

  const handlers={
    [QUERY.create]:createNote,[QUERY.share]:shareNote,[QUERY.append]:appendPage,[QUERY.assign]:assignNote,[QUERY.reapply]:reapply
  };
  /** Executa um pedido na fila (o Mestre responde um de cada vez). */
  const handle=(name,data,user)=>{const handler=handlers[name];return handler?enqueue(()=>handler({...(data??{}),user})):Promise.reject(new Error('Pedido desconhecido.'));};

  // ── O que o Mestre refaz quando algo muda (ganchos) ──
  const lastCharacter=new Map();
  const noteById=id=>g().journal.get(id);
  function refreshFor(event){
    const plan=notesToRefresh(event,originals());
    for(const id of plan.ownership)schedule(`own:${id}`,()=>{const note=noteById(id);return note&&syncOwnership(note);});
    for(const {noteId,recipients} of plan.copies)schedule(`copy:${noteId}:${recipients?recipients.join(','):'*'}`,()=>{const note=noteById(noteId);return note&&syncCopies(note,recipients);});
  }
  const refreshAuthorView=actorId=>{
    for(const note of originals().filter(entry=>noteData(entry).author===actorId))schedule(`author:${note.id}`,()=>{const current=noteById(note.id);return current&&syncAuthorView(current);});
  };
  function onUpdateUser(user,changed){
    if(!hasPath(changed,'character'))return;
    const previous=lastCharacter.get(user.id)??'',next=activeActorId({character:changed.character});
    if(!user.isGM&&next&&!owns(user,next)){
      // Escolheu pelo console o personagem de outro: volta ao anterior.
      schedule(`revert:${user.id}`,()=>user.update({character:previous||null}));
      return;
    }
    lastCharacter.set(user.id,next);
    refreshFor({type:'character-changed',previousActorId:previous,actorId:next});
  }
  function onUserConnected(user,active){
    if(!active)return;
    const actorId=effective(user).character;
    if(actorId)refreshFor({type:'user-joined',actorId});
  }
  function onUpdateActor(actor,changed){
    if(hasPath(changed,'system.languages')||hasPath(changed,`flags.${SCOPE}.languageSkills`)){
      refreshFor({type:'skills-changed',actorId:actor.id});
      refreshAuthorView(actor.id);
    }
    if(hasPath(changed,'ownership'))refreshFor({type:'user-joined',actorId:actor.id});
    if('name' in changed&&actor.type==='character')schedule(`rename:${actor.id}`,async()=>{
      // Só renomeia pastas que já existem (achadas pelo id do ator); não cria nada.
      if(journalFolders().some(f=>f.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]===actor.id)){await ensureActorFolder(actor);if(journalFolders().some(f=>f.flags?.[SCOPE]?.[FLAG_FOLDER_ACTOR]===actor.id&&f.flags?.[SCOPE]?.[FLAG_FOLDER_SHARED]))await ensureActorFolder(actor,true);}
      for(const note of originals().filter(entry=>noteData(entry).author===actor.id))await syncCopies(note);
    });
  }
  const onPageChange=page=>{
    const note=page?.parent;
    if(!isOriginal(note))return;
    schedule(`page:${note.id}`,async()=>{const current=noteById(note.id);if(!current)return;await syncAuthorView(current);await syncCopies(current);});
  };
  async function onUpdateEntry(entry,changed,_options,userId){
    if(!isOriginal(entry))return;
    if(hasPath(changed,`flags.${SCOPE}.${FLAG_NOTE}`)){
      const sender=g().users.get(userId);
      if(sender&&!sender.isGM){
        // Jogador mexeu direto na lista de quem recebe: só vale quem está na pasta da sessão (e nunca o autor).
        const data=noteData(entry),allowed=allowedActorIds(),clean=data.sharedWith.filter(id=>id!==data.author&&allowed.includes(id));
        if(clean.length!==data.sharedWith.length){schedule(`clean:${entry.id}`,()=>entry.update({[`flags.${SCOPE}.${FLAG_NOTE}.sharedWith`]:clean}));return;}
      }
      schedule(`note:${entry.id}`,()=>{const note=noteById(entry.id);return note&&refreshNote(note);});
    }else if('name' in changed)schedule(`copy:${entry.id}:*`,()=>{const note=noteById(entry.id);return note&&syncCopies(note);});
  }
  const onCreateEntry=entry=>{if(isOriginal(entry))schedule(`note:${entry.id}`,()=>{const note=noteById(entry.id);return note&&refreshNote(note);});};
  const onDeleteEntry=entry=>{
    if(!isOriginal(entry))return;
    schedule(`delete:${entry.id}`,async()=>{
      for(const copy of copiesOf(entry))await copy.delete();
      await archiveEntryFor(entry)?.delete();
    });
  };

  return {
    enqueue,schedule,idle,handle,fullSync,refreshNote,syncCopies,syncOwnership,syncAuthorView,ensureFolder,ensureActorFolder,ensureArchive,allowedActorIds,effective,
    createNote,shareNote,appendPage,assignNote,reapply,
    hooks:{updateUser:onUpdateUser,userConnected:onUserConnected,updateActor:onUpdateActor,createJournalEntry:onCreateEntry,updateJournalEntry:onUpdateEntry,deleteJournalEntry:onDeleteEntry,
      createJournalEntryPage:onPageChange,updateJournalEntryPage:onPageChange,deleteJournalEntryPage:onPageChange},
    start(){for(const user of Array.from(g().users))lastCharacter.set(user.id,activeActorId(user));return schedule('full-sync',fullSync);}
  };
}

// ══════════════════════════════════════════════════════════════
//  CLIENTE: pedidos ao Mestre
// ══════════════════════════════════════════════════════════════
/** Faz um pedido ao Mestre ativo. Se este cliente é o Mestre ativo, executa na hora. Sem Mestre: erro com NO_GM. */
export function createRequester({game,master,timeout=20000}){
  return async function request(name,data={}){
    const gm=game.users.activeGM;
    if(!gm)throw new Error(NO_GM);
    if(gm.id===game.user.id&&master)return master.handle(name,data,game.user);
    return gm.query(name,data,{timeout});
  };
}

// ══════════════════════════════════════════════════════════════
//  HTML dos diálogos e da barra (funções puras, testáveis)
// ══════════════════════════════════════════════════════════════
/** Barra no topo da aba Journal. Jogador: "Escrevendo como" + Nova anotação. Mestre: pasta da sessão. */
export function notesBarHtml({isGM,characters=[],activeId='',folderName=''}={}){
  if(isGM)return `<div class="qd-notes-bar qd-notes-gm"><span class="qd-notes-text">Pasta da sessão: <strong>${esc(folderName||'nenhuma')}</strong></span><button type="button" data-qd-notes="folder">Escolher</button></div>`;
  if(!characters.length)return '<div class="qd-notes-bar"><span class="qd-notes-text">Você não é dono de nenhum personagem.</span></div>';
  const options=characters.map(c=>`<option value="${esc(c.id)}"${c.id===activeId?' selected':''}>${esc(c.name)}</option>`).join('');
  const placeholder=characters.some(c=>c.id===activeId)?'':'<option value="" selected>Escolha um personagem</option>';
  return `<div class="qd-notes-bar"><label class="qd-notes-as"><span>Escrevendo como</span><select data-qd-notes="character">${placeholder}${options}</select></label><button type="button" data-qd-notes="new"${activeId&&characters.some(c=>c.id===activeId)?'':' disabled'}>Nova anotação</button></div>`;
}
/** Caixas de marcar com os atores da pasta da sessão. */
export function shareDialogHtml(actors=[],checkedIds=[]){
  if(!actors.length)return '<p>Não há personagens para compartilhar. Peça ao Mestre para escolher a pasta da sessão.</p>';
  const rows=actors.map(a=>`<label class="qd-notes-check"><input type="checkbox" name="target" value="${esc(a.id)}"${checkedIds.includes(a.id)?' checked':''}> ${esc(a.name)}</label>`).join('');
  return `<div class="qd-notes-dialog"><p>Quem pode receber esta anotação? Quem não estiver marcado deixa de vê-la.</p><div class="qd-notes-checks">${rows}</div></div>`;
}
const optionHtml=(option,selectedId)=>`<option value="${esc(option.id)}"${option.enabled?'':' disabled'}${option.id===selectedId?' selected':''}${option.reason?` title="${esc(option.reason)}"`:''}>${esc(option.label)}${option.enabled?'':` — ${esc(option.reason)}`}</option>`;
/** Diálogo de "Acrescentar página": título, idioma (sem Dialogar fica desativado com o motivo) e texto. */
export function appendDialogHtml(options=[]){
  const first=(options.find(o=>o.enabled)??{}).id??COMMON;
  return `<div class="qd-notes-dialog"><label class="qd-notes-field"><span>Título</span><input type="text" name="title" maxlength="${MAX_TITLE}" placeholder="Nova página"></label><label class="qd-notes-field"><span>Idioma</span><select name="lang">${options.map(o=>optionHtml(o,first)).join('')}</select></label><label class="qd-notes-field"><span>Texto</span><textarea name="text" rows="6"></textarea></label></div>`;
}
/** Seletor de idioma de uma página (vai dentro do formulário da ficha, nome flags.quedaco.lang). */
export function pageLangSelectHtml(options=[],current=COMMON,{disabled=false,reason=''}={}){
  return `<div class="qd-page-lang flexrow"><label class="flex0" for="qd-page-lang">Idioma</label><select id="qd-page-lang" name="flags.${SCOPE}.${FLAG_LANG}"${disabled?` disabled title="${esc(reason)}"`:''}>${options.map(o=>optionHtml(o,current)).join('')}</select></div>`;
}
export const pageLangNoteHtml=name=>`<p class="qd-page-lang-note">Escrito em ${esc(name)}</p>`;
/** Diálogo de escolha da pasta da sessão (Mestre). `folders`: [{id,label}]. */
export function folderDialogHtml(folders=[],currentId=''){
  if(!folders.length)return '<p>Não há pastas de atores. Crie uma pasta na aba Atores e volte aqui.</p>';
  const options=[`<option value=""${currentId?'':' selected'}>Nenhuma</option>`,...folders.map(f=>`<option value="${esc(f.id)}"${f.id===currentId?' selected':''}>${esc(f.label)}</option>`)].join('');
  return `<div class="qd-notes-dialog"><p>Os jogadores só poderão compartilhar anotações com os personagens desta pasta (e das subpastas).</p><label class="qd-notes-field"><span>Pasta de atores</span><select name="folder">${options}</select></label></div>`;
}
/** Caminho legível de uma pasta: "Sessão 3 › Grupo". */
export function folderLabel(folder){const names=[];for(let f=folder,guard=0;f&&guard<8;f=f.folder,guard++)names.unshift(f.name);return names.join(' › ');}
/** Opções do seletor de idioma: personagem ativo (só idiomas dele) ou, para o Mestre, todos. */
export function languageOptionsFor({isGM,actor,registry=languageRegistry()}){
  if(isGM&&!actor)return registry.map(entry=>({id:entry.id,label:entry.label,enabled:true,reason:''}));
  return writableLanguagesFor(actor,registry);
}

// ══════════════════════════════════════════════════════════════
//  CLIENTE: ligação com a interface do Foundry
// ══════════════════════════════════════════════════════════════
export function registerCharacterNotes(env={}){
  const g=()=>env.game??globalThis.game;
  const hooks=env.Hooks??globalThis.Hooks;
  const notify=()=>env.ui??globalThis.ui;
  const Dialog=()=>env.DialogV2??globalThis.foundry.applications.api.DialogV2;
  const find=uuid=>(env.fromUuid??globalThis.fromUuid)(uuid);
  const safe=(name,fn)=>(...args)=>{try{return fn(...args);}catch(error){console.warn('quedaco',`anotações (${name}):`,error);}};
  const warn=message=>notify()?.notifications?.warn(message);
  const labelOf=id=>languageLabel(id,g(),env.CONFIG??globalThis.CONFIG);

  const master=createNotesMaster(env);
  const request=createRequester({game:g(),master});
  const isExecutor=()=>Boolean(g().user?.isGM)&&g().users.activeGM?.id===g().user.id;
  const activeActor=()=>{const actor=g().user?.character;return actor?.id?actor:null;};
  const ownedCharacters=()=>Array.from(g().actors).filter(actor=>actor.type==='character'&&actor.testUserPermission(g().user,'OWNER'));
  const entryOf=li=>g().journal.get(li?.closest?.('[data-entry-id]')?.dataset?.entryId);
  const rerenderJournal=()=>notify()?.journal?.render?.();
  const ask=async(name,data,{success}={})=>{
    try{const result=await request(name,data);if(success)notify()?.notifications?.info(success);return result;}
    catch(error){warn(error?.message||NO_GM);return null;}
  };
  async function openWhenReady(id){
    for(let i=0;i<20&&!g().journal.get(id);i++)await new Promise(resolve=>setTimeout(resolve,100));
    g().journal.get(id)?.sheet?.render(true);
  }

  // ── Esvaziar na memória o que o usuário não pode ler ──
  // O Foundry envia criações e alterações de documentos a TODOS os computadores conectados (a permissão só filtra o que carrega ao entrar
  // no mundo). Por isso, aqui, toda anotação/cópia/arquivo do módulo sem permissão de leitura é esvaziada na memória do jogador assim que chega
  // (o documento fica como casca, para as próximas mensagens do servidor continuarem funcionando). Quem ganha acesso (troca de personagem)
  // recarrega a página para receber o conteúdo verdadeiro.
  const BLANK='—';
  function blankUnreadable(entry){
    if(!entry||g().user.isGM)return false;
    if(!(noteData(entry)||copyData(entry)||archiveOf(entry)))return false;
    if(entry.testUserPermission(g().user,'OBSERVER'))return false;
    let changed=false;
    if(entry.name!==BLANK){entry.updateSource({name:BLANK});changed=true;}
    for(const page of asList(entry.pages))
      if(page.name!==BLANK||(page.text?.content??'')!==''){page.updateSource({name:BLANK,'text.content':''});changed=true;}
    if(changed){
      try{entry.sheet?.close?.({animate:false});}catch(error){/* janela já fechada */}
      rerenderJournal();
    }
    return changed;
  }
  const blankAll=()=>{for(const entry of Array.from(g().journal))blankUnreadable(entry);};
  const reloadClient=()=>{const reload=env.reload??globalThis.foundry?.utils?.debouncedReload??(()=>globalThis.location?.reload?.());reload();};

  // ── Pergunta se este usuário pode compartilhar / acrescentar nesta anotação ──
  const canShare=entry=>{
    if(!entry||!noteData(entry)||copyData(entry))return false;
    return g().user.isGM||noteData(entry).author===activeActor()?.id;
  };
  const canAppend=entry=>{
    const copy=copyData(entry);
    return Boolean(copy)&&(g().user.isGM||copy.recipient===activeActor()?.id);
  };

  // ── Diálogos ──
  async function shareDialog(entry){
    if(!g().users.activeGM)return warn(NO_GM);
    const data=noteData(entry),folderId=g().settings.get(SCOPE,SETTING_FOLDER)||'';
    const actors=actorsInFolderTree(Array.from(g().actors),folderId).filter(actor=>actor.id!==data.author);
    const checked=await Dialog().prompt({
      window:{title:`Compartilhar — ${entry.name}`},content:shareDialogHtml(actors,data.sharedWith),
      ok:{label:'Compartilhar',callback:(_event,button)=>[...button.form.querySelectorAll('input[name=target]:checked')].map(input=>input.value)}
    });
    if(!checked)return;
    await ask(QUERY.share,{noteUuid:entry.uuid,targets:checked},{success:checked.length?'Anotação compartilhada.':'Compartilhamento retirado.'});
  }
  async function appendDialog(entry){
    if(!g().users.activeGM)return warn(NO_GM);
    const options=languageOptionsFor({isGM:g().user.isGM,actor:activeActor()});
    const values=await Dialog().prompt({
      window:{title:`Acrescentar página — ${entry.name}`},content:appendDialogHtml(options),position:{width:460},
      ok:{label:'Acrescentar',callback:(_event,button)=>({title:button.form.elements.title.value,lang:button.form.elements.lang.value,text:button.form.elements.text.value})}
    });
    if(!values)return;
    await ask(QUERY.append,{noteUuid:entry.uuid,...values},{success:'Página acrescentada.'});
  }
  async function newNoteDialog(){
    const actor=activeActor();
    const error=validateNoteCreate({user:g().user,activeActor:actor});
    if(error)return warn(error);
    if(!g().users.activeGM)return warn(NO_GM);
    const title=await Dialog().prompt({
      window:{title:`Nova anotação — ${actor.name}`},
      content:'<div class="qd-notes-dialog"><label class="qd-notes-field"><span>Título</span><input type="text" name="title" maxlength="120" autofocus></label></div>',
      ok:{label:'Criar',callback:(_event,button)=>button.form.elements.title.value}
    });
    if(title===null||title===undefined)return;
    const result=await ask(QUERY.create,{title});
    if(result?.id)await openWhenReady(result.id);
  }
  async function assignDialog(entry){
    const actors=Array.from(g().actors).filter(actor=>actor.type==='character').sort((a,b)=>a.name.localeCompare(b.name));
    if(!actors.length)return warn('Não há personagens.');
    const actorId=await Dialog().prompt({
      window:{title:`Passar para um personagem — ${entry.name}`},
      content:`<div class="qd-notes-dialog"><p>A anotação vai para a pasta do personagem e só ele (e o Mestre) poderá lê-la. Quem a via antes perde o acesso.</p><label class="qd-notes-field"><span>Personagem</span><select name="actor">${actors.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label></div>`,
      ok:{label:'Passar',callback:(_event,button)=>button.form.elements.actor.value}
    });
    if(!actorId)return;
    await ask(QUERY.assign,{noteUuid:entry.uuid,actorId},{success:'Anotação passada para o personagem.'});
  }
  async function folderDialog(){
    const folders=Array.from(g().folders).filter(f=>f.type==='Actor').map(f=>({id:f.id,label:folderLabel(f)})).sort((a,b)=>a.label.localeCompare(b.label));
    const current=g().settings.get(SCOPE,SETTING_FOLDER)||'';
    const choice=await Dialog().prompt({
      window:{title:'Pasta de atores da sessão'},content:folderDialogHtml(folders,current),
      ok:{label:'Salvar',callback:(_event,button)=>button.form.elements.folder?.value??current}
    });
    if(choice===null||choice===undefined||choice===current)return;
    await g().settings.set(SCOPE,SETTING_FOLDER,choice);
    rerenderJournal();
  }
  async function switchCharacter(id){
    await g().user.update({character:id||null});
    if(!g().users.activeGM){warn('A troca vale quando o Mestre estiver conectado.');rerenderJournal();return;}
    const done=await ask(QUERY.reapply,{});
    rerenderJournal();
    // As anotações do personagem anterior saem e as do novo entram: recarrega para receber só o que este personagem pode ler.
    if(done)reloadClient();
  }

  // ── Barra no topo da aba Journal ──
  function renderBar(app,element){
    const root=element?.querySelector?.('.directory-header');
    if(!root)return;
    element.querySelectorAll('.qd-notes-bar').forEach(node=>node.remove());
    const user=g().user,folderId=g().settings.get(SCOPE,SETTING_FOLDER)||'';
    const characters=user.isGM?[]:ownedCharacters().map(actor=>({id:actor.id,name:actor.name}));
    const html=notesBarHtml({isGM:user.isGM,characters,activeId:activeActor()?.id??'',folderName:folderId?g().folders.get(folderId)?.name??'':''});
    const anchor=root.querySelector('.header-actions');
    if(anchor)anchor.insertAdjacentHTML('beforebegin',html);else root.insertAdjacentHTML('afterbegin',html);
    // Jogador cria anotações pelo botão da barra (elas nascem na pasta do personagem).
    root.classList.toggle('qd-notes-no-create',!user.isGM);
    const bar=root.querySelector('.qd-notes-bar');
    bar?.querySelector('[data-qd-notes=character]')?.addEventListener('change',event=>void switchCharacter(event.target.value));
    bar?.querySelector('[data-qd-notes=new]')?.addEventListener('click',()=>void newNoteDialog());
    bar?.querySelector('[data-qd-notes=folder]')?.addEventListener('click',()=>void folderDialog());
  }

  // ── Ficha de uma página de texto: idioma ──
  function renderPageSheet(app,element){
    const page=app?.page??app?.document,parent=page?.parent;
    if(!parent||!element?.querySelector)return;
    const isNote=Boolean(noteData(parent)),isCopy=Boolean(copyData(parent));
    if(!isNote&&!isCopy)return;
    element.querySelectorAll('.qd-page-lang,.qd-page-lang-note').forEach(node=>node.remove());
    const user=g().user,actor=activeActor(),lang=pageLang(page);
    if(app.isView){
      const visible=lang!==COMMON&&(user.isGM||canInterpret(actor,lang));
      if(visible)element.insertAdjacentHTML('afterbegin',pageLangNoteHtml(labelOf(lang)));
      return;
    }
    const metadata=element.querySelector('.page-metadata');
    if(!isNote||!metadata||(!user.isGM&&!actor))return;
    const options=languageOptionsFor({isGM:user.isGM,actor:user.isGM?null:actor});
    if(!options.some(option=>option.id===lang))options.push({id:lang,label:labelOf(lang),enabled:false,reason:'Este personagem não domina este idioma'});
    const blocked=user.isGM?'':validatePageWrite({user,activeActor:actor,note:parent,lang:COMMON,isNewPage:false,page});
    metadata.insertAdjacentHTML('afterbegin',pageLangSelectHtml(options,lang,{disabled:Boolean(blocked),reason:blocked}));
  }

  // ── Trava de escrita (no computador de quem escreve) ──
  function preCreatePage(page,data){
    const parent=page.parent,user=g().user;
    if(user.isGM||!parent)return;
    if(copyData(parent)){warn('Esta cópia é só para leitura. Use "Acrescentar página".');return false;}
    if(!noteData(parent))return;
    const actor=activeActor(),lang=normalizeLanguageId(data?.flags?.[SCOPE]?.[FLAG_LANG])||COMMON;
    const error=validatePageWrite({user,activeActor:actor,note:parent,lang,isNewPage:true});
    if(error){warn(error);return false;}
    page.updateSource({flags:{[SCOPE]:{[FLAG_LANG]:lang,[FLAG_PAGE_AUTHOR]:actor.id}}});
  }
  function preUpdatePage(page,changes){
    const parent=page.parent,user=g().user;
    if(user.isGM||!parent||!noteData(parent)||copyData(parent))return;
    const newLang=hasPath(changes,`flags.${SCOPE}.${FLAG_LANG}`)?normalizeLanguageId(changes.flags?.[SCOPE]?.[FLAG_LANG])||COMMON:pageLang(page);
    const langChanged=newLang!==pageLang(page);
    if(!langChanged&&!hasPath(changes,'text')&&!hasPath(changes,'name'))return;
    const error=validatePageWrite({user,activeActor:activeActor(),note:parent,lang:newLang,isNewPage:false,page});
    if(error){warn(error);return false;}
  }

  // ── Ganchos de interface ──
  function addHeaderControls(app,controls){
    const entry=app?.document??app?.entry;
    if(!entry)return;
    if(canShare(entry)&&!controls.some(c=>c.action==='qdNotesShare'))
      controls.push({action:'qdNotesShare',icon:'fa-solid fa-share-nodes',label:'Compartilhar',visible:()=>canShare(entry),onClick:()=>void shareDialog(entry)});
    if(canAppend(entry)&&!controls.some(c=>c.action==='qdNotesAppend'))
      controls.push({action:'qdNotesAppend',icon:'fa-solid fa-feather-pointed',label:'Acrescentar página',visible:()=>canAppend(entry),onClick:()=>void appendDialog(entry)});
  }
  function addContextOptions(app,options){
    options.push(
      {label:'Compartilhar…',icon:'fa-solid fa-share-nodes',visible:li=>canShare(entryOf(li)),onClick:(event,li)=>void shareDialog(entryOf(li))},
      {label:'Acrescentar página…',icon:'fa-solid fa-feather-pointed',visible:li=>canAppend(entryOf(li)),onClick:(event,li)=>void appendDialog(entryOf(li))},
      {label:'Passar para um personagem…',icon:'fa-solid fa-user-pen',
        visible:li=>{const entry=entryOf(li);return g().user.isGM&&Boolean(entry)&&!noteData(entry)&&!copyData(entry)&&!archiveOf(entry);},
        onClick:(event,li)=>void assignDialog(entryOf(li))}
    );
  }
  const executorOnly=handler=>(...args)=>{if(isExecutor())return handler(...args);};

  // Registro (tudo dentro de `init`; o Mestre ativo começa a trabalhar no `ready`).
  g().settings.register(SCOPE,SETTING_FOLDER,{scope:'world',config:false,type:String,default:'',onChange:()=>rerenderJournal()});
  const queries=env.CONFIG?.queries??globalThis.CONFIG?.queries;
  if(queries)for(const name of Object.values(QUERY))queries[name]=(data,{user})=>master.handle(name,data,user);

  hooks.on('renderJournalDirectory',safe('barra',renderBar));
  hooks.on('renderJournalEntryPageTextSheet',safe('idioma da página',renderPageSheet));
  hooks.on('getHeaderControlsJournalEntrySheet',safe('controles',addHeaderControls));
  hooks.on('getJournalEntryContextOptions',safe('menu',addContextOptions));
  hooks.on('preCreateJournalEntryPage',safe('travar criação',preCreatePage));
  hooks.on('preUpdateJournalEntryPage',safe('travar edição',preUpdatePage));
  for(const name of ['createJournalEntry','updateJournalEntry'])hooks.on(name,safe('esvaziar',entry=>blankUnreadable(entry)));
  for(const name of ['createJournalEntryPage','updateJournalEntryPage'])hooks.on(name,safe('esvaziar página',page=>blankUnreadable(page?.parent)));
  hooks.on('updateUser',safe('personagem',(user,changed)=>{
    if(hasPath(changed,'character')&&(user.id===g().user.id||g().user.isGM))rerenderJournal();
    executorOnly(master.hooks.updateUser)(user,changed);
  }));
  for(const [name,handler] of Object.entries(master.hooks))if(name!=='updateUser')hooks.on(name,safe(name,executorOnly(handler)));
  hooks.once('ready',()=>{blankAll();if(isExecutor())master.start();});

  return {master,request,blankUnreadable,blankAll,shareDialog,appendDialog,newNoteDialog,assignDialog,folderDialog,switchCharacter,renderBar,renderPageSheet,preCreatePage,preUpdatePage,addHeaderControls,addContextOptions,canShare,canAppend};
}
