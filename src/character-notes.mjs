// Modelo das anotações por personagem (etapa 3): só lógica pura, sem `game`. A etapa 4 liga isso ao Foundry.
// Usa objetos simples que imitam documentos: nota {id,name,flags,pages:[{id,name,flags,text:{content}}]}, usuário {id,isGM,character},
// ator {id,name,system:{languages},flags}. Vê docs/PLANO-IDIOMAS-E-ANOTACOES.md.
import {COMMON,canInterpret,canDialogue,languageLabel,normalizeLanguageId,scrambleHTML} from './language-skills.mjs';

// ── Constantes dos flags (todos em flags.quedaco) e das pastas ──
export const SCOPE='quedaco';
export const FLAG_NOTE='note';               // na anotação: {author:<actorId>, sharedWith:[<actorId>]}
export const FLAG_COPY='sharedCopy';         // na cópia: {source:<uuid da original>, recipient:<actorId>}
export const FLAG_LANG='lang';               // na página: idioma (padrão common)
export const FLAG_PAGE_AUTHOR='pageAuthor';  // na página: actorId de quem escreveu
export const FLAG_SOURCE_PAGE='sourcePage';  // na página da cópia: id da página de origem
export const ROOT_FOLDER='Anotações dos personagens';
export const SHARED_FOLDER='Compartilhadas comigo';
/** Caminho das pastas de um personagem: raiz > nome do ator > "Compartilhadas comigo" (só a segunda para a original). */
export const folderPath=(actor,shared=false)=>[ROOT_FOLDER,String(actor?.name??''),...(shared?[SHARED_FOLDER]:[])];
export const OWNERSHIP={NONE:0,OBSERVER:2,OWNER:3};

// ── Leitura dos flags ──
const scoped=doc=>doc?.flags?.[SCOPE]??{};
export const noteData=note=>{const n=scoped(note)[FLAG_NOTE];return n?{author:n.author??'',sharedWith:[...new Set(n.sharedWith??[])]}:null;};
export const copyData=note=>scoped(note)[FLAG_COPY]??null;
export const pageLang=page=>normalizeLanguageId(scoped(page)[FLAG_LANG]||COMMON);
/** Quem escreveu a página: pageAuthor, ou o autor da anotação quando não consta (páginas sem marca). */
export const pageAuthorOf=(page,note)=>scoped(page)[FLAG_PAGE_AUTHOR]||noteData(note)?.author||'';
/** actorId do personagem ativo do usuário (aceita id ou ator em user.character). */
export const activeActorId=user=>{const c=user?.character;return (typeof c==='string'?c:c?.id)||'';};

// ── Permissões ──
/** ownership completo da original: Mestres e o dono do personagem autor = 3, todos os outros = 0 (valores explícitos revogam acesso antigo). */
export function noteOwnership(note,users){
  const author=noteData(note)?.author,result={default:OWNERSHIP.NONE};
  for(const user of users??[])result[user.id]=user.isGM||(author&&activeActorId(user)===author)?OWNERSHIP.OWNER:OWNERSHIP.NONE;
  return result;
}
/** ownership da cópia: Mestres 3, quem joga com o recebedor = 2 (observador), outros 0. */
export function copyOwnership(recipientActorId,users){
  const result={default:OWNERSHIP.NONE};
  for(const user of users??[])result[user.id]=user.isGM?OWNERSHIP.OWNER:(recipientActorId&&activeActorId(user)===recipientActorId?OWNERSHIP.OBSERVER:OWNERSHIP.NONE);
  return result;
}
/** A anotação aparece na lista deste usuário? Original: só o personagem autor; cópia: só o recebedor; Mestre vê tudo.
 *  Documento sem marca do módulo (anotação antiga) não é gerenciado aqui: segue a permissão normal do Foundry (true). */
export function canSeeNote({user,note}){
  if(user?.isGM)return true;
  const own=noteData(note),copy=copyData(note),active=activeActorId(user);
  if(copy)return Boolean(active)&&copy.recipient===active;
  if(own)return Boolean(active)&&own.author===active;
  return true;
}

// ── Cópias compartilhadas ──
/** Diz o que fazer com as cópias: {create:[recipientId], keep:[{copyId,recipient}], remove:[copyId]}.
 *  Uma cópia por personagem em sharedWith (nunca o autor); apaga cópias de quem saiu e duplicatas. */
export function planSharedCopies(note,existingCopies=[]){
  const data=noteData(note)??{author:'',sharedWith:[]},wanted=data.sharedWith.filter(id=>id&&id!==data.author);
  const keep=[],remove=[],seen=new Set();
  for(const copy of existingCopies){
    const recipient=copyData(copy)?.recipient;
    if(!wanted.includes(recipient)||seen.has(recipient))remove.push(copy.id);
    else{seen.add(recipient);keep.push({copyId:copy.id,recipient});}
  }
  return {create:wanted.filter(id=>!seen.has(id)),keep,remove};
}
const esc=text=>String(text??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/** Páginas da cópia para o recebedor. Idioma interpretado: texto original. Senão: aviso + só a versão embaralhada
 *  (o original não entra na cópia). {label}: função id→nome do idioma (padrão languageLabel). */
export function buildCopyPages(note,recipientActor,{label=languageLabel}={}){
  return (note?.pages??[]).map(page=>{
    const lang=pageLang(page),content=page?.text?.content??'';
    const readable=canInterpret(recipientActor,lang);
    const html=readable?content
      :`<p><em>Escrito em ${esc(label(lang))} — ${esc(recipientActor?.name)} não entende</em></p>${scrambleHTML(content,lang)}`;
    return {name:page.name,sort:page.sort,type:'text',text:{format:1,content:html},
      flags:{[SCOPE]:{[FLAG_LANG]:lang,[FLAG_PAGE_AUTHOR]:pageAuthorOf(page,note),[FLAG_SOURCE_PAGE]:page.id}}};
  });
}

// ── Validações: texto de erro em português simples, ou '' se estiver ok. Mestre sempre ok. ──
export const NEED_ACTOR='Escolha um personagem antes de escrever.';
/** Criar anotação: jogador precisa ter personagem ativo. */
export function validateNoteCreate({user,activeActor}){
  if(user?.isGM)return '';
  return activeActor?.id?'':NEED_ACTOR;
}
/** Escrever página. Página nova: o ativo é o autor da anotação ou está em sharedWith. Página existente (passe `page`):
 *  só quem a escreveu (pageAuthor) edita. Sempre exige Dialogar no idioma. */
export function validatePageWrite({user,activeActor,note,lang,isNewPage,page}){
  if(user?.isGM)return '';
  const id=activeActor?.id,data=noteData(note);
  if(!id)return NEED_ACTOR;
  if(!data)return 'Esta anotação não tem personagem autor.';
  if(isNewPage){
    if(id!==data.author&&!data.sharedWith.includes(id))return 'Este personagem não tem acesso a esta anotação.';
  }else if(pageAuthorOf(page,note)!==id)return id===data.author?'Esta página foi escrita por outro personagem e não pode ser editada.':'Só o personagem que escreveu a página pode editá-la.';
  return canDialogue(activeActor,lang)?'':`${activeActor.name??'Este personagem'} conhece o idioma, mas não sabe dialogar nele.`;
}
/** Compartilhar: só o autor; alvos na pasta escolhida pelo Mestre (allowedActorIds) e nunca o próprio autor. */
export function validateShare({user,note,activeActor,targets=[],allowedActorIds=[]}){
  if(user?.isGM)return '';
  const data=noteData(note);
  if(!activeActor?.id)return NEED_ACTOR;
  if(!data||data.author!==activeActor.id)return 'Só o autor da anotação pode compartilhá-la.';
  if(targets.includes(data.author))return 'Não dá para compartilhar com o próprio autor.';
  return targets.every(id=>allowedActorIds.includes(id))?'':'Só dá para compartilhar com personagens da pasta escolhida pelo Mestre.';
}

// ── O que refazer quando algo muda ──
/** Dado um evento, devolve {ownership:[noteId], copies:[{noteId,recipients:[actorId]|null}]}: anotações que precisam de nova
 *  permissão e cópias a refazer (recipients null = todas as da anotação). `notes` = originais ({id,flags}).
 *  Eventos: {type:'character-changed',previousActorId,actorId} | {type:'user-joined',actorId} (use o personagem do usuário)
 *  | {type:'skills-changed',actorId} | {type:'share-changed',noteId} | {type:'page-changed',noteId}. */
export function notesToRefresh(event,notes=[]){
  const out={ownership:[],copies:[]},byAuthor=ids=>notes.filter(n=>ids.includes(noteData(n)?.author)).map(n=>n.id);
  const bySharedWith=id=>notes.filter(n=>planSharedCopies(n).create.includes(id)).map(n=>n.id);
  switch(event?.type){
    case 'character-changed':case 'user-joined':{
      const ids=[event.previousActorId,event.actorId].filter(Boolean);
      out.ownership=byAuthor(ids);
      out.copies=ids.flatMap(id=>bySharedWith(id).map(noteId=>({noteId,recipients:[id]})));
      break;}
    case 'skills-changed':
      out.copies=bySharedWith(event.actorId).map(noteId=>({noteId,recipients:[event.actorId]}));break;
    case 'share-changed':case 'page-changed':
      if(notes.some(n=>n.id===event.noteId))out.copies=[{noteId:event.noteId,recipients:null}];break;
  }
  return out;
}
