// Aba "Início": o resumo da mesa numa tela. Só lê; cada cartão leva à aba ou à ferramenta certa.
import {button,e} from '../library.mjs';
import {isVendor,vendorShop} from '../vendors.mjs';

const NO_IMAGE=/icons\/svg\/|^$/;
const has=(actor,type)=>Array.from(actor.items??[]).some(item=>item.type===type);

/** Números do resumo. Puro: recebe a biblioteca e não grava nada. */
export function dashboardData(lib){
  const npcs=lib.npcActors(),guilds=lib.guildActors(),quests=lib.quests.quests();
  const creatures=Array.from(lib.game.actors??[]).filter(actor=>actor.type==='npc');
  const vendors=npcs.filter(isVendor);
  return {
    npcs:{total:npcs.length,noPhoto:npcs.filter(actor=>NO_IMAGE.test(String(actor.img??''))).length},
    vendors:{total:vendors.length,open:vendors.filter(actor=>vendorShop(actor)?.public).length},
    monsters:{total:creatures.length,incomplete:creatures.filter(actor=>!has(actor,'hierarchy')).length},
    guilds:{total:guilds.length},
    quests:{active:quests.filter(quest=>quest.status==='active'),available:quests.filter(quest=>quest.status==='available').length,foreign:lib.quests.foreign().length},
    scene:lib.game.scenes?.active?.name??''
  };
}

const tile=(area,icon,value,label,detail='',warn=false)=>`<button class="sy-tile ${warn?'is-warn':''}" data-op="area" data-area="${e(area)}"><i class="fa-solid ${icon}" aria-hidden="true"></i><strong>${e(value)}</strong><span>${e(label)}</span>${detail?`<small>${e(detail)}</small>`:''}</button>`;
const tool=(op,icon,label)=>`<button class="sy-tool" data-op="${op}" data-id=""><i class="fa-solid ${icon}" aria-hidden="true"></i>${e(label)}</button>`;

export function renderInicio(lib){
  const data=dashboardData(lib),focus=lib.campaignFocus;
  const region=focus.enabled?lib.catalogRegions.find(entry=>entry.id===focus.regionId)?.name??'':'';
  const tiles=[
    tile('npcs','fa-masks-theater',data.npcs.total,'NPCs',data.npcs.noPhoto?`${data.npcs.noPhoto} sem foto`:`${data.vendors.open} de ${data.vendors.total} lojas abertas`,data.npcs.noPhoto>0),
    tile('monsters','fa-dragon',data.monsters.total,'Monstros',data.monsters.incomplete?`${data.monsters.incomplete} para completar`:'Hierarquia em dia',data.monsters.incomplete>0),
    tile('quests','fa-scroll',data.quests.active.length,'Missões ativas',data.quests.foreign?`${data.quests.foreign} antigas para trazer`:`${data.quests.available} disponíveis`,data.quests.foreign>0),
    tile('guilds','fa-shield-halved',data.guilds.total,'Guildas')
  ].join('');
  const quests=data.quests.active.slice(0,6).map(quest=>`<li><button data-op="lib-quest-open" data-id="${e(quest.id)}"><strong>${e(quest.name)}</strong><small>${quest.tasks.length?`${quest.completed}/${quest.tasks.length}`:''}</small></button></li>`).join('');
  return `<main class="sy-library sy-home"><h2>Início</h2><p class="sy-home-line">${data.scene?`Cena: <strong>${e(data.scene)}</strong>`:'Nenhuma cena ativa'}${region?` · Foco: <strong>${e(region)}</strong>`:''}</p>
<div class="sy-tiles">${tiles}</div>
<div class="sy-home-cols"><section><h3>Missões em andamento</h3>${quests?`<ul class="sy-home-list">${quests}</ul>`:'<p class="sy-home-empty">Nenhuma missão ativa.</p>'}${button('quest-new','','Nova missão')}</section>
<section><h3>Ferramentas</h3><div class="sy-tools">${tool('tool-battle','fa-swords','Montar batalha')}${tool('tool-hourglass','fa-hourglass-half','Ampulheta')}${tool('lib-npc-audit','fa-clipboard-check','Auditar NPCs')}</div></section></div></main>`;
}
