// Etapa 8 (T28): clique no token de um NPC com conversa ligada abre a janela de conversa.
// Mesmo desenho do clique do módulo vendedor (bindTokenShop): ouvinte no palco do canvas,
// só para jogador; o comportamento normal do Foundry e da Mestra não muda.
import {npcFlag} from './npcs.mjs';

/** A Mestra ligou a conversa neste NPC? Qualquer formato estranho conta como desligada. */
export function talkEnabled(actor){
  try{return npcFlag(actor)?.dialogue?.enabled===true;}catch{return false;}
}

/** Devolve a função que remove o ouvinte. `open(actor,token)` recebe o ator do token clicado. */
export function bindTokenTalk(canvas,user,open){
  if(user?.isGM||!canvas?.stage)return ()=>{};
  const stage=canvas.stage;
  const click=event=>{
    if(event.button!==0||event.shiftKey||event.ctrlKey||event.altKey||event.metaKey||!event.global)return;
    if(!canvas.tokens?.active)return;
    const point=stage.toLocal(event.global);
    const tokens=[...(canvas.tokens.placeables??[])].reverse().sort((a,b)=>(b.zIndex??0)-(a.zIndex??0));
    // só o token visível que está por cima do ponteiro conta
    const token=tokens.find(t=>t.isVisible&&!t.isPreview&&!t.isDragged&&t.bounds?.contains(point.x,point.y));
    if(!token?.actor||!talkEnabled(token.actor))return;
    open(token.actor,token);
  };
  stage.on('pointertap',click);
  return ()=>stage.off('pointertap',click);
}
