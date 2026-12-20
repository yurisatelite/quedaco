// Janela "Cartão de mesa" do NPC (Etapa 8). Só a Mestra abre. Falar no chat só acontece
// quando ela clica numa fala.
import {e} from '../library.mjs';

export function renderTableCard(card){
  const attacks=card.attacks.length?card.attacks.map(a=>`<li>${e(a.name)}${a.detail?` <small>${e(a.detail)}</small>`:''}</li>`).join(''):'<li><small>Sem ataque cadastrado na ficha.</small></li>';
  const lines=card.lines.map((line,index)=>`<li><button type="button" data-say="${e(index)}" title="Falar no chat como ${e(card.name)}">“${e(line)}”</button></li>`).join('');
  return `<div class="sy-table-card"><div class="sy-table-card-head">${card.img?`<img src="${e(card.img)}" alt="" width="96" height="96">`:''}<div><h3>${e(card.name)}</h3><p>${[card.role,card.place,card.level?`NV ${card.level}`:''].filter(Boolean).map(e).join(' · ')}</p><p>Atitude: <strong>${e(card.attitudeLabel)}</strong></p></div></div>${card.note?`<p><b>Nota:</b> ${e(card.note)}</p>`:''}${card.summary?`<p>${e(card.summary)}</p>`:''}<h4>Ataques principais</h4><ul>${attacks}</ul><h4>Falas${card.customLines?'':' <small>(texto padrão da atitude)</small>'}</h4><ul class="sy-table-card-lines">${lines}</ul></div>`;
}

/** Abre a janela. Cada fala vira uma mensagem de chat só ao clicar. */
export async function openTableCard(card,{DialogV2=globalThis.foundry?.applications?.api?.DialogV2,chat=globalThis.ChatMessage}={}){
  if(!DialogV2)throw Error('O Foundry não disponibilizou a janela de diálogo.');
  const dialog=new DialogV2({window:{title:`Cartão de mesa · ${card.name}`},position:{width:460},content:renderTableCard(card),buttons:[{action:'close',label:'Fechar',default:true}]});
  dialog.addEventListener('render',()=>{
    dialog.element?.querySelectorAll?.('[data-say]').forEach(button=>button.addEventListener('click',()=>{
      const line=card.lines[Number(button.dataset.say)];if(line)void chat?.create?.({content:`<p>${e(line)}</p>`,speaker:{alias:card.name}});
    }));
  });
  await dialog.render({force:true});
  return dialog;
}
