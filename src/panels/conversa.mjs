// Janela de conversa do jogador (T28, modo 1): NPC à esquerda, personagem do jogador à direita,
// uma fala por vez. Nome e retrato vêm do token e da ficha SEM alterá-las. No fim, abre a loja
// do módulo vendedor se o NPC for vendedor. Não grava nada.
import {e} from '../library.mjs';
import {dialogueLines} from '../conversation.mjs';
import {npcFlag} from '../npcs.mjs';
import {isVendor} from '../vendors.mjs';

const VENDOR_ID='quedaco-npcs-de-venda';

/** Dados da conversa. Puro. `tokenName`/`img` do token têm prioridade sobre os da ficha. */
export function conversationData(actor,{token=null,playerActor=null,user=null}={}){
  const flag=npcFlag(actor)??{};
  const talk=dialogueLines(flag);
  return {
    npc:{name:String(token?.document?.name??token?.name??actor?.name??''),img:token?.document?.texture?.src??actor?.img??''},
    player:{name:String(playerActor?.name??user?.name??''),img:playerActor?.img??user?.avatar??''},
    lines:talk.lines,vendor:isVendor(actor)
  };
}

export function renderConversation(data,index){
  const last=index>=data.lines.length-1;
  const finish=last?(data.vendor?'Abrir loja':'Encerrar'):'Continuar';
  return `<div class="sy-conv"><div class="sy-conv-stage"><figure class="sy-conv-npc"><img src="${e(data.npc.img)}" alt=""><figcaption>${e(data.npc.name)}</figcaption></figure><figure class="sy-conv-player">${data.player.img?`<img src="${e(data.player.img)}" alt="">`:''}<figcaption>${e(data.player.name)}</figcaption></figure></div><div class="sy-conv-box"><strong>${e(data.npc.name)}</strong><p>${e(data.lines[index]??'')}</p></div><div class="sy-conv-actions"><button type="button" data-conv="skip">Pular</button><button type="button" data-conv="next" class="sy-conv-next">${e(finish)}</button></div></div>`;
}

/** Abre a janela. `finish` é chamado ao encerrar ou pular (abre a loja, se for vendedor). */
export async function openConversation(actor,{token=null,game=globalThis.game,DialogV2=globalThis.foundry?.applications?.api?.DialogV2,notify=globalThis.ui?.notifications}={}){
  if(!DialogV2)throw Error('O Foundry não disponibilizou a janela de diálogo.');
  const data=conversationData(actor,{token,playerActor:game?.user?.character,user:game?.user});
  let index=0,done=false;
  const dialog=new DialogV2({classes:['sy-conv-window'],window:{title:data.npc.name},position:{width:560},content:renderConversation(data,0),buttons:[{action:'close',label:'Fechar'}]});
  const finish=async()=>{
    if(done)return;done=true;
    if(dialog.element)await dialog.close();
    if(!data.vendor)return;
    const api=game?.modules?.get?.(VENDOR_ID)?.active?game.modules.get(VENDOR_ID).api:null;
    if(typeof api?.open!=='function')notify?.warn?.('O módulo de vendas não está ativo: a loja não pôde abrir.');
    else await api.open(actor);
  };
  const bind=()=>{
    const root=dialog.element;if(!root)return;
    for(const footer of root.querySelectorAll?.('.dialog-buttons, footer.form-footer')??[])footer.setAttribute?.('hidden','');
    root.querySelector('[data-conv="skip"]')?.addEventListener('click',()=>void finish());
    root.querySelector('[data-conv="next"]')?.addEventListener('click',()=>{
      if(index>=data.lines.length-1)return void finish();
      index++;
      const content=root.querySelector('.sy-conv');if(content){content.outerHTML=renderConversation(data,index);bind();}
    });
  };
  dialog.addEventListener('render',bind);
  await dialog.render({force:true});
  return {dialog,data,finish};
}
