import {createWorldCatalogService} from './world-catalog.mjs';
import {filterPopover} from './filter-popover.mjs';
import {REGIONS,PLACES,BEYOND,COIN_COMMON,coinFaces} from './book-world.mjs';
import {BASE_ITEMS,MODIFICATION_GUIDES,SIGIL_COSTS,IMBUE_COSTS} from './book-items.mjs';
import {SIGILS} from './book-sigils.mjs';
import {MONSTERS} from './book-monsters.mjs';
import {MODULE_ID,purchaseCart,purchaseItem,sellItem,baixarArquivo,safeImage,ensureStairways,ensureNativeRegions,setRuntimeProvider,attachCreatureRoleItems} from './adapter.mjs';
import {NPC_LINK_TYPES,NPC_ROLES,NPC_ROLE_STYLE,adoptNpcFlag,inferPlaceId,inferRegionId,isGeneratedNpc,linksFromBio,itemTypeForCategory,npcCardOutline,npcCoverage,normalizeNpcLinks,npcFlag,npcLinkSummary,npcVisibility,stripTags,roleFromText} from './npcs.mjs';
import {modifiedItemSheet} from './item-mod.mjs';
import {clampPan,focusRegion,resolveHotspot,zoomToPoint} from './map-view.mjs';
import {equipmentKind,forgeFragments,forgeQuote,magicNamePreview,purchaseForgedItem,sigilCompatible} from './forge.mjs';
import {precoFormatado,walletTotal} from './rules.mjs';
import {localityStock} from './locality.mjs';
import {ImageResolver,imageCandidates,imageIndexMatchesRoot,indexedImageCandidates} from './images.mjs';
import {MAP_BANK_SELECTION,mapBuildProgress} from './map-bank.mjs';
import {sealStyle} from './seal-style.mjs';
import {placeLayer,defaultHiddenPlaces,regionDossier} from './atlas.mjs';
import {assignAtlasScene,buildRegionPuzzle,buildSceneAtlasTree,createAtlasEdge,missingPlaceScenePlan,normalizeSceneAtlas,regionLocalityTree,registerAtlasScene,removeAtlasEdge,removeAtlasScene,resetAtlasLayout,resolveSceneLocality,sceneNeighborhood,setAtlasEndpoint,setAtlasLayoutPosition,setAtlasProvider,suggestSceneParents,syncAtlasScenes,updateAtlasEdge} from './scene-atlas.mjs';
import {explorationScene,sceneRevealedHexes,worldExplorerActive} from './world-explorer.mjs';
import {regionColor} from './regions.mjs';
import {ForienQuestIntegration,QUEST_STATUSES,questCounts} from './forien-quests.mjs';
import {generatorScope} from './generator.mjs';
import {normalizeMonsterInput,normalizeMonsterList,toSkyfallNpc} from './monster-convert.mjs';
import {runStage} from './monster-enrich-stages.mjs';
import {resolveSources} from './monster-sources.mjs';
import {renderStages} from './panels/monster-stages.mjs';
import {planSize,summarizeSize,applySizeBatch,undoSize,sizePilotDone,sizeRowsToCsv,planHierarchy,applyHierarchyBatch,pilotDone,rowsToCsv,PILOT_SIZE,undoHierarchy,tagAllMonsters,exportSnapshots,summarize,isMonsterActor,newActorTag,importedTokenTexture,ENRICH_FLAG} from './monster-enrich.mjs';
import {normalizeItemList,toSkyfallItemSource} from './item-convert.mjs';
import {rollLevel} from './npc-level.mjs';
import * as immersive from './panels/mapa-imersivo.mjs';
import * as vendorPanel from './panels/vendedores.mjs';
import * as npcAuditPanel from './panels/npc-audit.mjs';
import {auditNpcs,auditExport} from './npc-audit.mjs';
import {buildUndo,confirmHtml,orphanRows,parseUndo,previewSummary,undoLinks,undoUpdates} from './npc-batch-guard.mjs';
import {parseDialogueText,SECRET_WARNING} from './conversation.mjs';
import {planCompletion} from './npc-complete.mjs';
import {tableCardData} from './npc-table-card.mjs';
import {openTableCard} from './panels/npc-table-card.mjs';
import {isVendor,vendorDistribution,vendorShop} from './vendors.mjs';
import {ATTITUDES,DEFAULT_ATTITUDE,buyerConditions,itemKind,quote as priceQuote,sellQuote} from './negotiation.mjs';
import {HERITAGES,LEGACIES,MELANCOLIA,CLASS_STYLE,heritagesOf,legacyOfHeritage} from './book-heritages.mjs';
import {guildKind,guildsForPlace,npcGuildLabel,cleanSeal,guildThemes,GUILD_STANCES,guildMembers,guildLevel,guildProtectionReasons,planGuildRedistribution} from './guilds.mjs';
import {DEFAULT_CAMPAIGN_FOCUS,focusedGuilds,focusedLegacies,focusedNpcs,focusedPlaces,focusedRegions,normalizeCampaignFocus} from './campaign-focus.mjs';
import {planNpcFolderOrganization,resolveNpcFolderPath} from './npc-folders.mjs';


export const BOOK_ITEMS=[...BASE_ITEMS,...SIGILS];

// Conteúdo que o mestre libera para os jogadores. Guardado no mundo, sem UUIDs privados.
export const SHARED_KEY='sharedContent';
export const SCENES_KEY='placeScenes';
export const REGION_SCENES_KEY='regionScenes';
export const PLACE_IMG_KEY='placeImages';
export const MAP_BANK_FILES_KEY='mapBankFiles';
export const REGION_IMG_KEY='regionImages';
export const MAP_IMAGE_KEY='opathMapImage';
export const MAP_HOTSPOTS_KEY='mapHotspots';
export const MAP_HIDDEN_KEY='mapHidden';
export const MONSTER_HABITATS_KEY='monsterHabitats';
export const REGION_RUMORS_KEY='regionRumors';
export const REGION_MAIN_SCENE_KEY='regionMainScene';
export const REGION_SCENE_INFO_KEY='regionSceneInfo';
export const MONSTER_PLACES_KEY='monsterPlaces';
export const MONSTER_ANYWHERE_KEY='monsterAnywhere';
export const GUILD_ARCHIVED_KEY='guildArchived';
export const GEN_DONE_KEY='generatedArchetypes';
export const ASSET_ROOT_KEY='assetRoot';
export const IMAGE_INDEX_KEY='imageIndex';
export const ITEM_COMPENDIUM_KEY='itemCompendium';
export const NPC_LINKS_KEY='npcLinks';
/** Localidades abertas aos jogadores na aba NPCs: ids 'region:<id>' e 'place:<id>'.
 *  Liberar a localidade solta todos os NPCs dela de uma vez, sem marcar um a um. */
export const NPC_LOCALITIES_KEY='npcLocalities';
/** NPCs que o grupo já conheceu: histórico permanente, separado do acesso atual. */
export const NPC_KNOWN_KEY='npcKnown';
/** NPCs escondidos à mão: vencem a liberação da localidade, pra tirar um de cena
 *  sem precisar fechar a região inteira. */
export const NPC_HIDDEN_KEY='npcHidden';
/** Anotação de NPC: fica nas flags do próprio User, porque jogador não escreve
 *  setting de mundo. Cada um guarda a sua e escolhe se divide com o grupo. */
export const NPC_NOTES_FLAG='npcNotes';
/** Papel secundário do NPC — a tag que os jogadores atribuem quando conhecem alguém. */
export const NPC_ROLES2_FLAG='npcRoles2';
export const NPC_GRAPH_KEY='npcGraph';
/** Grafo conceitual das Scenes. Regiões e localidades continuam vindo do índice do livro. */
export const SCENE_ATLAS_KEY='sceneAtlas';
export const GENERATOR_MACRO_KEY='generatorMacro';
export const ASK_RELEASE_ON_ACTIVATE_KEY='askReleaseOnActivate';
export const CAMPAIGN_FOCUS_KEY='campaignFocus';
// T29 (13/10/2026): preferências só deste computador da Mestra.
export const STORED_TOOLS_KEY='showStoredTools';
export const ITEM_DETAILS_KEY='itemDetails';
/** Abas guardadas: saem da barra até a Mestra clicar no ⋯ (ver `navAreaEntries`). */
export const STORED_AREAS=Object.freeze(['imbue']);
export function navAreaEntries(entries,{isGM=false,showStored=false}={}){return isGM&&!showStored?entries.filter(([id])=>!STORED_AREAS.includes(id)):entries;}
export const DEFAULT_GENERATOR_MACRO='Skyfall — Criador de Conteúdo';
export const emptyShare=()=>({areas:[],map:[],monsters:[],items:[],npcs:[],guilds:[]});
export const generatorMacroName=settings=>String(settings?.get?.(MODULE_ID,GENERATOR_MACRO_KEY)||DEFAULT_GENERATOR_MACRO);
/** T7 (Mapa Imersivo): decide se pergunta antes de liberar a localidade ao ativar uma
 * cena. Puro, sem Foundry — o hook em main.mjs só chama isto; se vier `true`, mostra o
 * DialogV2.confirm e, num "sim", chama `setNpcLocality`. Um "não" ou fechar não faz nada. */
export function shouldAskReleaseOnActivate({askEnabled,locality,npcLocalities}){
  if(!askEnabled||!locality)return false;
  const key=locality.placeId?`place:${locality.placeId}`:(locality.regionId?`region:${locality.regionId}`:'');
  return key?!npcLocalities.has(key):false;
}
export function registerLibrarySettings(game,onChange){
  game.settings.register(MODULE_ID,SHARED_KEY,{scope:'world',config:false,type:Object,default:emptyShare(),onChange});
  game.settings.register(MODULE_ID,SCENES_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,REGION_SCENES_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,PLACE_IMG_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,MAP_BANK_FILES_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,REGION_IMG_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,ASSET_ROOT_KEY,{scope:'world',config:true,type:String,default:'assets',filePicker:'folder',name:'Pasta de imagens do QUEDAÇO',hint:'Pasta da mesa com regioes, locais, npcs, monstros, itens, quests e o arquivo opcional quedaco-imagens.json. Padrao: assets',onChange});
  game.settings.register(MODULE_ID,IMAGE_INDEX_KEY,{scope:'world',config:false,type:Object,default:null,onChange});
  game.settings.register(MODULE_ID,MAP_HOTSPOTS_KEY,{scope:'world',config:false,type:Object,default:{regions:{},places:{}},onChange});
  game.settings.register(MODULE_ID,MAP_HIDDEN_KEY,{scope:'world',config:false,type:Array,default:null,onChange});
  game.settings.register(MODULE_ID,MONSTER_HABITATS_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,REGION_RUMORS_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,REGION_MAIN_SCENE_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,REGION_SCENE_INFO_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,MONSTER_PLACES_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,MONSTER_ANYWHERE_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,GUILD_ARCHIVED_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,GEN_DONE_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,MAP_IMAGE_KEY,{scope:'world',config:true,type:String,default:'',filePicker:'image',
    name:'Imagem do mapa de Opath',hint:'Arquivo no armazenamento da mesa (não acompanha o módulo). Aparece no topo do índice do Mapa.',onChange});
  game.settings.register(MODULE_ID,ITEM_COMPENDIUM_KEY,{scope:'world',config:true,type:String,default:'',
    name:'Compêndio de itens do QUEDAÇO',hint:'Collection do compêndio onde o mestre cria itens tabelados para lojas. Deixe vazio para desabilitar a criação.',onChange});
  game.settings.register(MODULE_ID,NPC_LINKS_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,NPC_LOCALITIES_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,NPC_KNOWN_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,NPC_HIDDEN_KEY,{scope:'world',config:false,type:Array,default:[],onChange});
  game.settings.register(MODULE_ID,NPC_GRAPH_KEY,{scope:'world',config:false,type:Object,default:{},onChange});
  game.settings.register(MODULE_ID,SCENE_ATLAS_KEY,{scope:'world',config:false,type:Object,default:normalizeSceneAtlas(),onChange});
  game.settings.register(MODULE_ID,GENERATOR_MACRO_KEY,{scope:'world',config:true,type:String,default:DEFAULT_GENERATOR_MACRO,
    name:'Macro geradora de conteúdo',hint:'Nome da macro do mestre que o QUEDAÇO abre quando uma ameaça não existe na biblioteca.',onChange});
  game.settings.register(MODULE_ID,CAMPAIGN_FOCUS_KEY,{scope:'world',config:false,type:Object,default:DEFAULT_CAMPAIGN_FOCUS,onChange});
  game.settings.register(MODULE_ID,STORED_TOOLS_KEY,{scope:'client',config:false,type:Boolean,default:false,onChange});
  game.settings.register(MODULE_ID,ITEM_DETAILS_KEY,{scope:'client',config:false,type:Boolean,default:false,onChange});
}
export const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Um compêndio travado (rede, mundo corrompido, Forge fora do ar) não pode travar o
// painel inteiro pra sempre — todo pack.getIndex() usa esse limite de tempo.
const PACK_TIMEOUT_MS=8000;
function withTimeout(promise,ms,message){
  let timer;
  const timeout=new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error(message||'Tempo esgotado.')),ms);});
  return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}
export const nameKey=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9+]+/g,' ').trim().replace(/\s+/g,' ');
const page=entry=>entry.custom?(entry.sourceLabel||'Monstro personalizado da mesa'):`Livro Básico 1.25 · p. ${entry.page}`;
// De onde a criatura veio. O dado já existia (custom/sourceLabel); faltava virar selo,
// porque com a lista em ordem alfabética o do livro e o convertido ficam lado a lado.
const originBadge=entry=>entry.custom
  ?`<span class="sy-origin-badge is-custom" title="${e(entry.sourceLabel||'Adaptado para a mesa')}">Adaptado</span>`
  :'<span class="sy-origin-badge" title="Bloco de ameaça do Livro Básico 1.25">Oficial</span>';
// Preço sempre nas três moedas do livro: um item de 5.000 T$ vira "K$ 5" em vez
// de um número que ninguém lê. A conversão em si mora em rules.mjs.
const currency=value=>precoFormatado(value);
export const button=(op,id,label,className='')=>`<button${className?` class="${e(className)}"`:''} data-op="lib-${op}" data-id="${e(id)}">${e(label)}</button>`;
const chips=values=>`<div class="sy-library-chips">${values.filter(v=>v!==null&&v!==undefined&&v!=='').map(v=>`<span>${e(v)}</span>`).join('')}</div>`;
const thumb=image=>{
  const src=typeof image==='string'?image:image?.src||'';
  const fallbacks=typeof image==='string'?[]:(Array.isArray(image?.fallbacks)?image.fallbacks:[]);
  const chain=[src,...fallbacks].filter(Boolean);
  if(!chain.length||chain.every(url=>/mystery-man|item-bag|svg\/(mystery|blank|item)/.test(String(url))))return '';
  return `<img class="sy-library-thumb" src="${e(chain[0])}" alt="" loading="lazy"${chain.length>1?` data-fallback-srcs="${e(chain.slice(1).join('||'))}"`:''}>`;
};
const avatarThumb=(src,fallbacks=[])=>{const list=(Array.isArray(fallbacks)?fallbacks:[fallbacks]).filter(Boolean);return `<img class="sy-library-thumb" src="${e(src||'icons/svg/mystery-man.svg')}" alt="" loading="lazy"${list.length?` data-fallback-srcs="${e(list.join('||'))}"`:''}>`;};
export const avatarFor=img=>avatarThumb(img.src,img.fallbacks);
export const npcRoleChip=role=>{const style=NPC_ROLE_STYLE[role]??NPC_ROLE_STYLE.extra;return tagChip(style.icon,style.color,style.label);};
/** Mesmo visual do chip de papel (.sy-npc-role), pra tags extras como Dragão/Militar não vir diferente. */
function tagChip(icon,color,label){return `<span class="sy-npc-role" style="--sy-role:${e(color)}"><i class="fa-solid ${e(icon)}" aria-hidden="true"></i>${e(label)}</span>`;}
export const sortByName=list=>[...(list??[])].sort((a,b)=>String(a?.name??'').localeCompare(String(b?.name??''),'pt-BR'));
const NPC_ASPECTS=[['legacy','Legado'],['heritage','Herança'],['class','Classe'],['path','Trilha'],['curse','Maldição'],['background','Antecedente']];
/** Resumo em texto puro da descrição do item, pro balão de ajuda do chip. */
const aspectSummary=item=>{
  const raw=item?.system?.description?.value??item?.system?.description??'';
  const texto=stripTags(String(raw)).replace(/\s+/g,' ').trim();
  return texto?(texto.length>320?`${texto.slice(0,320)}…`:texto):'';
};
const npcAspectChips=actor=>NPC_ASPECTS.map(([type,label])=>{const it=Array.from(actor?.items??[]).find(entry=>entry.type===type);if(!it)return '';const img=it.img&&!/mystery-man|svg\/(item|blank)/.test(String(it.img))?`<img src="${e(it.img)}" alt="" loading="lazy">`:'';const resumo=aspectSummary(it);return `<span class="sy-npc-chip${resumo?' has-tip':''}" title="${e(label)}: ${e(it.name)}">${img}<b>${e(label)}</b>${e(it.name)}${resumo?`<span class="sy-chip-tip"><b>${e(it.name)}</b>${e(resumo)}</span>`:''}</span>`;}).filter(Boolean).join('');
const npcStatBadges=actor=>{const s=actor?.system??{},out=[];const lvl=s.level?.value;if(lvl!=null)out.push(`<span class="sy-npc-stat is-level" title="Nível"><b>Nv</b>${e(lvl)}</span>`);const hp=s.resources?.hp;if(hp&&hp.max)out.push(`<span class="sy-npc-stat is-hp" title="Pontos de Vida"><b>PV</b>${e(hp.value??0)}/${e(hp.max)}</span>`);const ep=s.resources?.ep;if(ep&&ep.max)out.push(`<span class="sy-npc-stat is-ep" title="Pontos de Esforço"><b>PE</b>${e(ep.value??0)}/${e(ep.max)}</span>`);const sh=s.resources?.shadow;if(sh&&sh.value!=null)out.push(`<span class="sy-npc-stat is-shadow" title="Pontos de Sombra gastos"><b>Sombra</b>${e(Math.max(0,5-(Number(sh.value)||0)))}/5</span>`);return out.length?`<div class="sy-npc-stats">${out.join('')}</div>`:'';};
const figurePencil=edit=>edit?`<button class="sy-figure-edit" data-op="lib-${e(edit.op)}" data-id="${e(edit.id)}" title="Trocar imagem" aria-label="Trocar imagem"><i class="fa-solid fa-pencil" aria-hidden="true"></i></button>`:'';
const cardFigure=(src,name,size='wide',fallback='',edit=null)=>{const fallbacks=(Array.isArray(fallback)?fallback:[fallback]).filter(Boolean);return src?`<div class="sy-card-figure sy-card-figure-${e(size)}"><img src="${e(src)}" alt="${e(name)}" loading="lazy"${fallbacks.length?` data-fallback-srcs="${e(fallbacks.join('||'))}"`:''}>${figurePencil(edit)}</div>`:(edit?`<div class="sy-card-figure sy-card-figure-${e(size)} sy-card-figure-empty">${figurePencil(edit)}</div>`:'');};
const typesFor=entry=>entry.category==='Sigilos'?['sigil']:entry.category?.startsWith('Armas')?['weapon']:entry.category==='Armaduras e escudos'?['armor','weapon']:entry.category==='Vestimentas'?['clothing']:entry.category==='Consumíveis'?['consumable']:['weapon','armor','clothing','equipment','consumable','loot','seal'];
/** Cor e ícone fixos por categoria do livro, no mesmo espírito do CLASS_STYLE:
 *  o jogador reconhece o tipo do item de longe, sem precisar ler a etiqueta. */
export const ITEM_CATEGORY_STYLE={
  'Armas simples':{color:'#c9705a',icon:'fa-hand-fist'},
  'Armas marciais':{color:'#d0564a',icon:'fa-khanda'},
  'Armas regionais':{color:'#c2794f',icon:'fa-gavel'},
  'Armas de fogo':{color:'#b0553d',icon:'fa-burst'},
  'Munição':{color:'#a8763f',icon:'fa-location-arrow'},
  'Armaduras e escudos':{color:'#6d8fbf',icon:'fa-shield-halved'},
  'Vestimentas':{color:'#8f7ad4',icon:'fa-shirt'},
  'Consumíveis':{color:'#5fc9a3',icon:'fa-flask'},
  'Equipamentos':{color:'#c9a24c',icon:'fa-toolbox'},
  'Materiais especiais':{color:'#4fa3c7',icon:'fa-gem'},
  'Engenhocas magitec':{color:'#49cce3',icon:'fa-gears'},
  'Serviços e transporte':{color:'#9aa5b1',icon:'fa-route'},
  'Sinapses':{color:'#d46ba8',icon:'fa-brain'},
  'Artefatos do Sangue Macabro':{color:'#a3454f',icon:'fa-droplet'},
  'Sigilos':{color:'#b78ce0',icon:'fa-wand-sparkles'}
};
export const itemCategoryStyle=category=>ITEM_CATEGORY_STYLE[String(category??'')]??{color:'#7f8c9b',icon:'fa-box-archive'};
// Só as linhas que o item realmente tem; nada de "Dano: —" ocupando espaço.
const ITEM_PROPERTY_ROWS=[
  ['damage','Dano',value=>String(value)],
  ['reduction','RD',value=>String(value)],
  ['range','Alcance',value=>`${value} m`],
  ['volume','Volume',value=>`${value}`],
  ['charges','Cargas',value=>String(value)],
  ['fragments','Fragmentos',value=>String(value)],
  ['grade','Grau',value=>`${value}º`],
  ['slot','Encaixe',value=>String(value)],
  ['equipment','Equipamento',value=>String(value)],
  ['rarity','Raridade',value=>String(value)],
  ['setting','Ambientação',value=>String(value)],
  ['priceKind','Cobrança',value=>String(value)],
  ['priceFormula','Fórmula do preço',value=>String(value)]
];
export function itemProperties(entry){
  return ITEM_PROPERTY_ROWS.filter(([key])=>entry?.[key]!=null&&entry[key]!=='').map(([key,label,format])=>({key,label,value:format(entry[key])}));
}
/** Descritor que o jogador precisa enxergar antes de comprar (QUEBRADIÇO quebra
 *  na falha; pesada e barulhenta atrapalham). Só destaque visual — a regra é do sistema. */
const DESCRIPTOR_TONE=[[/quebradi/i,'is-danger'],[/pesad|barulhent|sobrecarg/i,'is-warn']];
export function itemDescriptors(entry){
  const raw=entry?.descriptors;
  const list=Array.isArray(raw)?raw:String(raw??'').split(',');
  return list.map(value=>String(value).trim()).filter(Boolean)
    // o livro escreve "Pesada, barulhenta" numa frase só; como selo solto cada um começa maiúsculo
    .map(value=>({label:value[0].toLocaleUpperCase('pt-BR')+value.slice(1),tone:DESCRIPTOR_TONE.find(([re])=>re.test(value))?.[1]??''}));
}
export function itemFallback(entry){
  const category=String(entry?.category??'');
  if(category==='Munição')return 'icons/weapons/ammunition/arrow-head-war-flight.webp';
  if(category.startsWith('Armas'))return 'icons/svg/sword.svg';
  if(category==='Armaduras e escudos')return 'icons/equipment/chest/breastplate-layered-steel.webp';
  if(category==='Vestimentas')return 'icons/equipment/back/cloak-heavy-fur-blue.webp';
  if(category==='Consumíveis')return 'icons/consumables/potions/bottle-bulb-corked-glowing-red.webp';
  return 'icons/containers/bags/pack-leather-white-tan.webp';
}

/** Exact normalized names and explicit aliases only; a match is not a mechanical audit. */
export function findMatches(entry,documents,types){
  const names=new Set([entry.name,...(entry.aliases??[])].map(nameKey));
  return documents.filter(doc=>(!types||types.includes(doc.type))&&names.has(nameKey(doc.name)));
}
export function monsterAudit(documents,failures=[],loaded=true){
  return MONSTERS.map(entry=>{
    const matches=findMatches(entry,documents,['npc']);
    const candidates=findMatches(entry,documents).filter(doc=>doc.type!=='npc');
    const monster=matches.find(doc=>doc.flags?.[MODULE_ID]?.monster??doc.flags?.quedaco?.monster)?.flags?.[MODULE_ID]?.monster
      ??matches.find(doc=>doc.flags?.quedaco?.monster)?.flags?.quedaco?.monster??null;
    return {...entry,monster,matches,candidates,status:matches.length?'found':!loaded||failures.length?'unverified':'missing'};
  });
}
const monsterRoles=entry=>(String(entry.role).split('·')[1]??'').split(',').map(value=>value.trim()).filter(Boolean);
const monsterTier=entry=>String(entry.role).split('·')[0].trim();
const monsterNdBand=nd=>nd<=4?'ND 1–4':nd<=8?'ND 5–8':nd<=12?'ND 9–12':'ND 13+';
export function monsterLocation(entry){
  const world=entry?.monster??entry?.flags?.[MODULE_ID]?.monster??entry?.flags?.quedaco?.monster??{};
  const placeId=world.placeId||entry?.placeId||'',place=PLACES.find(item=>item.id===placeId);
  return {placeId,regionId:world.regionId||entry?.regionId||place?.regionId||'',beyondId:world.beyondId||entry?.beyondId||'',habitat:world.habitat||entry?.habitat||''};
}
export function monsterFacetValues(entry){const location=monsterLocation(entry);return {tipo:[entry.creatureType],papel:monsterRoles(entry),porte:[monsterTier(entry)],desloc:Array.from(entry.movement??[]),nd:[monsterNdBand(entry.nd)],conf:entry.status?[entry.status]:[],regiao:[location.regionId||'none'],alem:location.beyondId?[location.beyondId]:[]};}
export function monsterMatches(entry,filters={}){
  const values=monsterFacetValues(entry);
  return Object.entries(filters).every(([facet,selected])=>!Array.isArray(selected)||!selected.length||selected.some(value=>(values[facet]??[]).includes(value)));
}
export function monsterCategory(entry){return Object.entries(monsterFacetValues(entry)).flatMap(([facet,values])=>values.map(value=>`${facet}:${value}`)).join('|');}

/** Vocabulário do livro (creatureType/hierarquia/arquétipo em inglês no schema do sistema) traduzido pro rótulo usado nas fichas do QUEDAÇO. */
const CUSTOM_TYPE_LABEL={celestial:'Celestial',construct:'Constructo',dragon:'Dragão',elemental:'Elemental',fey:'Feérico',beast:'Fera',giant:'Gigante',humanoid:'Humanoide',fiend:'Ínfero',monstrosity:'Monstro',undead:'Morto-vivo',plant:'Planta',ooze:'Gosma'};
/** Deslocamento do sistema (lang.json → MOVEMENTS): walk/swim/climb/burrow/flight. Nada de "aquático"/"aéreo" — usa o nome oficial. */
const MOVEMENT_LABEL={walk:'Terrestre',swim:'Natação',climb:'Escalada',burrow:'Escavação',flight:'Voo'};
const CUSTOM_TIER_LABEL={simple:'Simples',complex:'Complexo',boss:'Chefão'};
const CUSTOM_ARCHETYPE_LABEL={flanker:'Flanqueador',sentinel:'Sentinela',defender:'Defensor',brute:'Bruto',leader:'Líder',mount:'Cavalaria',ranged:'Atirador',group:'Coletivo'};

export class CampaignLibrary {
  get catalogRegions(){let list;try{list=createWorldCatalogService(this.game).listRegions();}catch{return REGIONS;}return list.map(r=>({...REGIONS.find(base=>base.id===r.id),...r,capital:r.capitalId,summary:REGIONS.find(base=>base.id===r.id)?.summary??'',highlights:REGIONS.find(base=>base.id===r.id)?.highlights??[],npcArchetypes:REGIONS.find(base=>base.id===r.id)?.npcArchetypes??[]}));}
  get catalogOrganizations(){return createWorldCatalogService(this.game).listOrganizations({includeInactive:true});}
  get catalogPlaces(){let list;try{list=createWorldCatalogService(this.game).listPlaces();}catch{return PLACES;}return list.map(p=>({...PLACES.find(base=>base.id===p.id),...p,summary:PLACES.find(base=>base.id===p.id)?.summary??'',highlights:PLACES.find(base=>base.id===p.id)?.highlights??[]}));}
  npcFolderPlan(){return planNpcFolderOrganization({actors:Array.from(this.game.actors??[]),folders:Array.from(this.game.folders??[]),regions:this.catalogRegions,places:this.catalogPlaces});}
  async applyNpcFolderOrganization(){this.assertGM();const folders=Array.from(this.game.folders??[]),plan=this.npcFolderPlan();if(!plan.rows.length)return plan;const FolderCls=globalThis.Folder;const created=[];const makeFolder=async data=>{const existing=folders.find(folder=>folder.type==='Actor'&&String(folder.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()===String(data.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()&&(folder.folder?.id??folder.parent?.id??null)===(data.folder??null));if(existing)return existing;const row=FolderCls?await FolderCls.create(data):null;if(row){folders.push(row);created.push(row);}return row;};for(const row of plan.rows){let parent=null;for(const name of row.target){const folder=await makeFolder({name,type:'Actor',folder:parent?.id??null});if(!folder)throw Error('O Foundry não disponibilizou a criação de pastas.');parent=folder;}const actor=this.game.actors?.get?.(row.actorId)??Array.from(this.game.actors??[]).find(item=>item.id===row.actorId);if(actor&&parent?.id)await actor.update({folder:parent.id});}return {...plan,created:created.length};}

  constructor(game,catalog){this.game=game;this.catalog=catalog;this.images=new ImageResolver(game,MODULE_ID,ASSET_ROOT_KEY);this.quests=new ForienQuestIntegration(game);this.actors=[];this.failures=[];this.loaded=false;this.state={mapDisplay:'atlas',mapView:'regions',region:null,place:null,map:{scale:1,tx:0,ty:0,focus:null,layer:'auto',movingPins:false},atlasThumbnails:true,atlasOpen:new Set(),atlasView:'puzzle',atlasRegion:null,atlasSuggestions:null,mapBankPreview:null,mapBankAdoptionPreview:null,npcRole:'all',npcLink:'all',npcPlaceFilter:'all',npcLevelMin:0,npcLevelMax:12,npcDragonOnly:false,npcVendorOnly:false,npcAudit:false,npcAuditFilter:'all',npcMilitarOnly:false,npcActor:null,npcSaved:null,npcEditRole:null,npcEditRegion:null,npcEditPlace:null,monsterFacets:{},monsterCardSize:270,itemCardSize:270,guildCardSize:270,npcCardSize:270,npcPlayerRegion:null,npcLegacyFilter:'all',npcHeritageFilter:'all',npcGuildFilter:'all',localNpcRole:'all',localNpcLegacy:'all',guildFacets:{},guildTab:'ativas',questStatus:'all',regionTakeover:false,regionScene:null,regionTab:'rumores',regionRumorRoll:null,regionRumorEdit:null,regionNpcRoleFilter:'all',cart:{actorId:'',lines:[]},sellActorId:''};this.modBuilder={baseId:'',materialId:'',sigils:[],tab:'prefixo'};this.forgeBuilder={smithId:'',baseUuid:'',materialId:'',sigils:[],tab:'prefixo'};}
  image(kind,id,documentImg='',fallback='icons/svg/mystery-man.svg'){return this.images.resolve(kind,id,documentImg,fallback);}
  async reindexImages(){
    this.assertGM();
    const picker=globalThis.FilePicker??globalThis.foundry?.applications?.apps?.FilePicker?.implementation;
    if(typeof picker?.browse!=='function')throw Error('O seletor de arquivos do Foundry não está disponível.');
    const index=await this.images.reindex(path=>picker.browse('data',path));
    globalThis.ui?.notifications?.info?.(`${index.files.length} imagem(ns) indexada(s).`);
    return index;
  }
  assertGM(){if(!this.game.user?.isGM)throw Error('Esta área está disponível somente para o mestre.');}
  get shared(){try{return {...emptyShare(),...(this.game.settings?.get(MODULE_ID,SHARED_KEY)||{})};}catch{return emptyShare();}}
  get placeScenes(){try{return {...(this.game.settings?.get(MODULE_ID,SCENES_KEY)||{})};}catch{return {};}}
  get sceneAtlas(){
    try{return syncAtlasScenes(normalizeSceneAtlas(this.game.settings?.get(MODULE_ID,SCENE_ATLAS_KEY)),Array.from(this.game.scenes??[]));}
    catch{return syncAtlasScenes(normalizeSceneAtlas(),Array.from(this.game.scenes??[]));}
  }
  async saveSceneAtlas(atlas){this.assertGM();await this.game.settings.set(MODULE_ID,SCENE_ATLAS_KEY,normalizeSceneAtlas(atlas));}
  async setSceneAtlasProvider(provider,enabled){this.assertGM();await this.saveSceneAtlas(setAtlasProvider(this.sceneAtlas,provider,enabled));}
  async assignSceneAtlas(sceneId,parentId){this.assertGM();await this.saveSceneAtlas(assignAtlasScene(this.sceneAtlas,sceneId,parentId));}
  atlasParentSuggestions(){return suggestSceneParents({atlas:this.sceneAtlas,scenes:Array.from(this.game.scenes??[]),folders:Array.from(this.game.folders??[]),places:this.catalogPlaces,regions:this.catalogRegions,placeScenes:this.placeScenes,regionScenes:this.regionScenes});}
  async applyAtlasParentSuggestions(sceneIds=[]){
    this.assertGM();const allowed=new Set(sceneIds??[]);let atlas=this.sceneAtlas;
    for(const suggestion of this.atlasParentSuggestions())if(allowed.has(suggestion.sceneId))atlas=assignAtlasScene(atlas,suggestion.sceneId,suggestion.parentId);
    await this.saveSceneAtlas(atlas);this.state.atlasSuggestions=null;
  }
  get mapBankFiles(){try{return {...(this.game.settings?.get(MODULE_ID,MAP_BANK_FILES_KEY)||{})};}catch{return {};}}
  get mapBuildProgress(){
    const tree=buildSceneAtlasTree({atlas:this.sceneAtlas,regions:this.catalogRegions,places:this.catalogPlaces,scenes:Array.from(this.game.scenes??[]),placeScenes:this.placeScenes,regionScenes:this.regionScenes}),mapped=[];
    const visit=node=>{if(node?.type==='place'&&(node.counts?.scenes??0)>0)mapped.push(node.key);for(const child of node?.children??[])visit(child);};
    for(const region of tree.children??[])visit(region);
    return mapBuildProgress({places:this.campaignPlaces(),files:this.mapBankFiles,mappedPlaceIds:mapped});
  }
  async setMapBankFile(placeId,path){
    this.assertGM();if(!MAP_BANK_SELECTION[placeId])throw Error('Localidade não encontrada no banco de mapas.');
    const files=this.mapBankFiles,src=String(path??'').trim();
    if(src&&/^(?:javascript|data|file):|^\/\//i.test(src))throw Error('Caminho de imagem inválido.');
    if(src)files[placeId]=src;else delete files[placeId];
    await this.game.settings.set(MODULE_ID,MAP_BANK_FILES_KEY,files);
    this.state.mapBankPreview=null;this.state.mapBankAdoptionPreview=null;
  }
  mapBankAdoptionRows(regionId){
    const scenes=Array.from(this.game.scenes??[]),atlas=this.sceneAtlas,files=this.mapBankFiles,legacy=this.placeScenes;
    return this.catalogPlaces.filter(place=>place.regionId===regionId&&MAP_BANK_SELECTION[place.id]&&!files[place.id]).flatMap(place=>{
      const atlasId=Object.entries(atlas.scenes??{}).find(([,entry])=>entry?.parentId===`place:${place.id}`)?.[0];
      const sceneId=atlasId||legacy[place.id]||'';
      const scene=this.game.scenes?.get?.(sceneId)??scenes.find(item=>item?.id===sceneId);
      const background=String(scene?.background?.src??'').trim();
      return background?[{placeId:place.id,name:place.name,sceneId,background}]:[];
    });
  }
  async adoptMapBankFiles(placeIds=[]){
    this.assertGM();const regionId=this.state.mapBankAdoptionPreview?.regionId;
    if(!regionId||!this.catalogRegions.some(region=>region.id===regionId))throw Error('Abra a prévia da região antes de registrar os mapas.');
    const wanted=new Set(placeIds??[]),rows=this.mapBankAdoptionRows(regionId).filter(row=>wanted.has(row.placeId));
    if(!rows.length){this.state.mapBankAdoptionPreview=null;return [];}
    const files=this.mapBankFiles;
    for(const row of rows)files[row.placeId]=row.background;
    await this.game.settings.set(MODULE_ID,MAP_BANK_FILES_KEY,files);
    this.state.mapBankAdoptionPreview=null;
    return rows;
  }
  missingMappedScenes(regionId){
    const scenes=Array.from(this.game.scenes??[]),tree=buildSceneAtlasTree({atlas:this.sceneAtlas,regions:this.catalogRegions,places:this.catalogPlaces,scenes,placeScenes:this.placeScenes,regionScenes:this.regionScenes});
    const marked=new Map(scenes.filter(scene=>scene.flags?.[MODULE_ID]?.mapBankPlaceId).map(scene=>[scene.flags[MODULE_ID].mapBankPlaceId,scene]));
    return missingPlaceScenePlan({tree,regionId,files:this.mapBankFiles}).map(row=>{const existing=marked.get(row.placeId);return {...row,existingSceneId:existing?.id??'',background:row.background||existing?.background?.src||''};});
  }
  async createMappedScenes(placeIds=[]){
    this.assertGM();const regionId=this.state.mapBankPreview?.regionId;
    if(!regionId||!this.catalogRegions.some(region=>region.id===regionId))throw Error('Abra a prévia da região antes de criar cenas.');
    const wanted=new Set(placeIds??[]),rows=this.missingMappedScenes(regionId).filter(row=>wanted.has(row.placeId)&&(row.background||row.existingSceneId));
    if(!rows.length){this.state.mapBankPreview=null;return [];}
    const SceneClass=globalThis.Scene;if(!SceneClass?.create)throw Error('Não foi possível criar cenas aqui.');
    const tree=buildSceneAtlasTree({atlas:this.sceneAtlas,regions:this.catalogRegions,places:this.catalogPlaces,scenes:Array.from(this.game.scenes??[]),placeScenes:this.placeScenes,regionScenes:this.regionScenes});
    const puzzle=buildRegionPuzzle({tree,regionId,atlas:this.sceneAtlas});
    let atlas=this.sceneAtlas;const created=[],failures=[];
    for(const row of rows){
      try{
        const scene=row.existingSceneId?(this.game.scenes?.get?.(row.existingSceneId)??Array.from(this.game.scenes??[]).find(item=>item.id===row.existingSceneId)):await SceneClass.create({name:row.name,navigation:false,background:{src:row.background},flags:{[MODULE_ID]:{mapBankPlaceId:row.placeId}}});
        if(!scene?.id)throw Error('O Foundry não retornou o ID da cena.');
        atlas=registerAtlasScene(atlas,scene.id,row.parentId);
        created.push(scene);
        const node=puzzle?.nodes.find(item=>item.id===row.parentId);
        if(node)atlas=setAtlasLayoutPosition(atlas,regionId,`scene:${scene.id}`,{x:node.x,y:node.y+puzzle.box.h+46});
      }catch(error){failures.push(`${row.name}: ${error.message}`);}
    }
    if(created.length)await this.saveSceneAtlas(atlas);
    this.state.mapBankPreview=null;
    if(failures.length)throw Error(`Cenas criadas: ${created.length}. Falhas: ${failures.join(' · ')}`);
    return created;
  }
  async removeSceneAtlasScene(sceneId){this.assertGM();await this.saveSceneAtlas(removeAtlasScene(this.sceneAtlas,sceneId));}
  // T13 §2 — quebra-cabeça: arrastar só grava posição; soltar uma cena "sem local" em cima
  // de uma caixa liga a cena àquela caixa (mesmo efeito de "Mover" na Lista) e já guarda
  // onde ela caiu, num único save.
  async setAtlasLayout(regionId,nodeId,point){this.assertGM();await this.saveSceneAtlas(setAtlasLayoutPosition(this.sceneAtlas,regionId,nodeId,point));}
  async resetAtlasLayout(regionId){this.assertGM();await this.saveSceneAtlas(resetAtlasLayout(this.sceneAtlas,regionId));}
  async dropAtlasScene(regionId,sceneId,parentId,point){
    this.assertGM();
    let atlas=assignAtlasScene(this.sceneAtlas,sceneId,parentId);
    if(point)atlas=setAtlasLayoutPosition(atlas,regionId,`scene:${sceneId}`,point);
    await this.saveSceneAtlas(atlas);
  }
  async addSceneAtlasEdge({fromSceneId,toSceneId,label='',bidirectional=true}={}){
    this.assertGM();if(!fromSceneId||!toSceneId)throw Error('Escolha a cena de origem e a cena de destino.');
    const atlas=this.sceneAtlas;let id=`ligacao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
    while(atlas.edges[id])id=`ligacao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;
    const from=this.game.scenes?.get?.(fromSceneId)??Array.from(this.game.scenes??[]).find(scene=>scene.id===fromSceneId);
    const to=this.game.scenes?.get?.(toSceneId)??Array.from(this.game.scenes??[]).find(scene=>scene.id===toSceneId);
    const edge={id,label:String(label??'').trim()||`${from?.name??fromSceneId} ↔ ${to?.name??toSceneId}`,bidirectional:Boolean(bidirectional),from:{sceneId:fromSceneId},to:{sceneId:toSceneId},runtimeProvider:'none',implementations:{}};
    await this.saveSceneAtlas(createAtlasEdge(atlas,edge));return id;
  }
  async removeSceneAtlasEdge(edgeId){
    this.assertGM();const edge=this.sceneAtlas.edges[edgeId];if(!edge)return;
    if(Object.keys(edge.implementations??{}).length)throw Error('Esta ligação já tem construções. Desative e remova as construções antes de apagar a ligação.');
    await this.saveSceneAtlas(removeAtlasEdge(this.sceneAtlas,edgeId));
  }
  /** Constrói a ligação em cada mecanismo ligado no atlas (Stairways, Regiões nativas) e
   *  grava de volta o que o adaptador confirmou. Se só um mecanismo está ligado e a
   *  ligação ainda não tem nenhum ativo, já ativa esse — senão construir não teria efeito. */
  async buildSceneAtlasEdge(edgeId){
    this.assertGM();
    let edge=this.sceneAtlas.edges[edgeId];if(!edge)throw Error('Ligação não encontrada.');
    const ligados=Object.entries(this.sceneAtlas.providers??{}).filter(([,on])=>on).map(([provider])=>provider);
    if(!ligados.length)throw Error('Ligue o Stairways ou as Regiões nativas no topo do atlas antes de construir.');
    for(const provider of ligados){
      edge=provider==='stairways'?await ensureStairways(this.game,edge):await ensureNativeRegions(this.game,edge);
      await this.saveSceneAtlas(updateAtlasEdge(this.sceneAtlas,edgeId,edge));
    }
    if(ligados.length===1&&(!edge.runtimeProvider||edge.runtimeProvider==='none'))await this.setSceneAtlasRuntime(edgeId,ligados[0]);
    return this.sceneAtlas.edges[edgeId];
  }
  async buildAllSceneAtlasEdges(){
    this.assertGM();
    const pronto=point=>Number.isFinite(point?.x)&&Number.isFinite(point?.y);
    const edges=Object.values(this.sceneAtlas.edges).filter(edge=>pronto(edge.from)&&pronto(edge.to));
    if(!edges.length)throw Error('Nenhuma ligação com as duas pontas posicionadas.');
    const falhas=[];
    for(const edge of edges){try{await this.buildSceneAtlasEdge(edge.id);}catch(error){falhas.push(`${edge.label}: ${error.message}`);}}
    if(falhas.length){console.warn(MODULE_ID,'atlas: ligações não construídas',falhas);globalThis.ui?.notifications?.warn?.(`${edges.length-falhas.length} de ${edges.length} ligação(ões) construída(s). Detalhes no console.`);}
    else globalThis.ui?.notifications?.info?.(`${edges.length} ligação(ões) construída(s).`);
    return {total:edges.length,falhas};
  }
  async setSceneAtlasRuntime(edgeId,provider){
    this.assertGM();
    const edge=this.sceneAtlas.edges[edgeId];if(!edge)throw Error('Ligação não encontrada.');
    const result=await setRuntimeProvider(this.game,edge,provider);
    await this.saveSceneAtlas(updateAtlasEdge(this.sceneAtlas,edgeId,result));
    return result;
  }
  /** Abre a cena da ponta e espera um clique no mapa para marcar onde fica a passagem. */
  async pickSceneAtlasEndpoint(edgeId,side){
    this.assertGM();
    if(!['from','to'].includes(side))throw Error('Ponta inválida.');
    const edge=this.sceneAtlas.edges[edgeId];if(!edge)throw Error('Ligação não encontrada.');
    const sceneId=edge[side].sceneId,scene=this.game.scenes?.get?.(sceneId);
    if(!scene)throw Error('A cena desta ponta não existe mais.');
    if(globalThis.canvas?.scene?.id!==sceneId)await scene.view();
    globalThis.ui?.notifications?.info?.(`Clique no mapa "${scene.name}" onde fica a ${side==='from'?'saída':'chegada'}. Esc cancela.`);
    const point=await new Promise((resolve,reject)=>{
      const stage=globalThis.canvas?.stage;if(!stage)return reject(Error('O mapa não carregou.'));
      let timer;
      const fim=(fn,value)=>{stage.off?.('pointerdown',onDown);globalThis.document?.removeEventListener?.('keydown',onKey);clearTimeout(timer);fn(value);};
      const onDown=event=>fim(resolve,event.getLocalPosition?event.getLocalPosition(stage):event.data?.getLocalPosition?.(stage));
      const onKey=event=>{if(event.key==='Escape')fim(reject,Error('Posicionamento cancelado.'));};
      timer=setTimeout(()=>fim(reject,Error('Tempo esgotado: nenhum clique no mapa.')),120000);
      stage.on('pointerdown',onDown);globalThis.document?.addEventListener?.('keydown',onKey);
    });
    return this.setSceneAtlasEndpoint(edgeId,side,point);
  }
  async createSceneAtlasScene(parentId,name){
    this.assertGM();
    const nome=String(name??'').trim();if(!nome)throw Error('Dê um nome ao novo mapa.');
    const SceneClass=globalThis.Scene;if(!SceneClass?.create)throw Error('Não foi possível criar cenas aqui.');
    const scene=await SceneClass.create({name:nome});if(!scene?.id)throw Error('O Foundry não criou a cena.');
    if(parentId&&parentId!=='unassigned')await this.assignSceneAtlas(scene.id,parentId);
    return scene;
  }
  async setSceneAtlasEndpoint(edgeId,side,point){
    this.assertGM();const atlas=setAtlasEndpoint(this.sceneAtlas,edgeId,side,{x:Math.round(Number(point?.x)),y:Math.round(Number(point?.y))});
    await this.saveSceneAtlas(atlas);return atlas.edges[edgeId];
  }
  get placeImages(){try{return {...(this.game.settings?.get(MODULE_ID,PLACE_IMG_KEY)||{})};}catch{return {};}}
  get regionScenes(){try{return {...(this.game.settings?.get(MODULE_ID,REGION_SCENES_KEY)||{})};}catch{return {};}}
  async toggleRegionScene(regionId,sceneId){
    this.assertGM();if(!regionId||!this.catalogRegions.some(region=>region.id===regionId))return;
    const map=this.regionScenes;let list=Array.isArray(map[regionId])?[...map[regionId]]:[];
    if(!sceneId)delete map[regionId];
    else{const index=list.indexOf(sceneId);if(index>=0)list.splice(index,1);else list.push(sceneId);if(list.length)map[regionId]=list;else delete map[regionId];}
    await this.game.settings.set(MODULE_ID,REGION_SCENES_KEY,map);
  }
  get regionImages(){try{return {...(this.game.settings?.get(MODULE_ID,REGION_IMG_KEY)||{})};}catch{return {};}}
  get regionMainScene(){try{return {...(this.game.settings?.get(MODULE_ID,REGION_MAIN_SCENE_KEY)||{})};}catch{return {};}}
  async setRegionMainScene(regionId,sceneId){this.assertGM();if(!regionId||!this.catalogRegions.some(r=>r.id===regionId))return;const map=this.regionMainScene;if(!sceneId||map[regionId]===sceneId)delete map[regionId];else map[regionId]=sceneId;await this.game.settings.set(MODULE_ID,REGION_MAIN_SCENE_KEY,map);}
  get regionSceneInfo(){try{return {...(this.game.settings?.get(MODULE_ID,REGION_SCENE_INFO_KEY)||{})};}catch{return {};}}
  async setRegionSceneInfo(sceneId,text){this.assertGM();if(!sceneId)return;const map=this.regionSceneInfo,t=String(text??'').trim();if(t)map[sceneId]=t;else delete map[sceneId];await this.game.settings.set(MODULE_ID,REGION_SCENE_INFO_KEY,map);}
  /** Ganchos montados com quem realmente mora na região, pra tabela nunca sair vazia.
   *  O rumor escrito à mão continua tendo preferência; isto só completa o 1d4. */
  rumorSeeds(regionId){
    const npcs=this.npcActors().map(actor=>({actor,flag:npcFlag(actor)??adoptNpcFlag(actor)}))
      .filter(({flag})=>(flag.regionId||this.catalogPlaces.find(p=>p.id===flag.placeId)?.regionId)===regionId);
    if(!npcs.length)return [];
    const nome=i=>npcs[i%npcs.length].actor.name;
    const local=i=>this.catalogPlaces.find(p=>p.id===npcs[i%npcs.length].flag.placeId)?.name||this.catalogRegions.find(r=>r.id===regionId)?.name||'por aqui';
    const papel=i=>NPC_ROLES[npcs[i%npcs.length].flag.role]?.toLowerCase()||'gente';
    const MOLDES=[
      i=>`Dizem que ${nome(i)} anda pagando bem por quem não faz pergunta.`,
      i=>`Sumiu carga a caminho de ${local(i)}. ${nome(i)} jura que não foi descuido.`,
      i=>`${nome(i)} não aparece há dias. A porta continua destrancada.`,
      i=>`Tem ${papel(i)} novo em ${local(i)}, e ninguém sabe de onde veio.`,
      i=>`${nome(i)} deve favor a gente que não costuma esquecer.`,
      i=>`Ouviram barulho à noite perto de ${local(i)}. ${nome(i)} mandou não comentar.`,
      i=>`${nome(i)} está juntando dinheiro rápido demais pro ofício que diz ter.`,
      i=>`Alguém viu ${nome(i)} conversando com quem não devia, longe de ${local(i)}.`,
      i=>`Fizeram uma oferta por algo que ${nome(i)} não admite ter.`,
      i=>`${nome(i)} anda armado desde a última lua. Não diz contra o quê.`,
      i=>`Quem passa por ${local(i)} tem voltado com uma história a menos pra contar.`,
      i=>`${nome(i)} procura alguém de fora — e faz questão de que seja de fora.`,
    ];
    const semente=`${regionId}|${npcs.length}`;
    let h=2166136261;for(let i=0;i<semente.length;i++){h^=semente.charCodeAt(i);h=Math.imul(h,16777619);}
    const source=i=>npcs[((h>>>0)+i*7)%npcs.length];
    return MOLDES.map((molde,i)=>{
      const npc=source(i);
      return {id:`auto-${i}`,text:molde((h>>>0)+i*7),auto:true,actorId:npc.actor.uuid,placeId:npc.flag.placeId||''};
    });
  }
  rollRegionRumors(regionId){
    const escritos=this.regionRumors[regionId]||[];
    const list=[...escritos,...this.rumorSeeds(regionId)];
    if(!list.length){this.state.regionRumorRoll={regionId,count:0,ids:[]};return;}
    const idx=[...list.keys()];
    for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}
    const count=Math.min(list.length,1+Math.floor(Math.random()*4));
    this.state.regionRumorRoll={regionId,count,ids:idx.slice(0,count).map(i=>list[i].id)};
  }
  get mapHotspots(){try{return {...(this.game.settings?.get(MODULE_ID,MAP_HOTSPOTS_KEY)||{regions:{},places:{}})};}catch{return {regions:{},places:{}};}}
  async setMapHotspot(kind,id,point){this.assertGM();if(!['regions','places'].includes(kind)||!id)return;const current={regions:{...(this.mapHotspots.regions??{})},places:{...(this.mapHotspots.places??{})}};if(point)current[kind][id]=point;else delete current[kind][id];await this.game.settings.set(MODULE_ID,MAP_HOTSPOTS_KEY,current);}
  get mapHidden(){try{const value=this.game.settings?.get(MODULE_ID,MAP_HIDDEN_KEY);return Array.isArray(value)?new Set(value):defaultHiddenPlaces(this.catalogPlaces);}catch{return defaultHiddenPlaces(this.catalogPlaces);}}
  async setMapHidden(id,hidden){this.assertGM();if(!id)return;const set=new Set(this.mapHidden);if(hidden)set.add(String(id));else set.delete(String(id));await this.game.settings.set(MODULE_ID,MAP_HIDDEN_KEY,[...set]);}
  get monsterHabitats(){try{return {...(this.game.settings?.get(MODULE_ID,MONSTER_HABITATS_KEY)||{})};}catch{return {};}}
  get generatedArchetypes(){try{return {...(this.game.settings?.get(MODULE_ID,GEN_DONE_KEY)||{})};}catch{return {};}}
  archetypeDone(regionId,archetype){const list=this.generatedArchetypes[regionId];return Array.isArray(list)&&list.includes(archetype);}
  async markArchetypeDone(regionId,archetype,on){
    this.assertGM();if(!regionId||!archetype)return;
    const map=this.generatedArchetypes,list=new Set(Array.isArray(map[regionId])?map[regionId]:[]);
    if(on)list.add(archetype);else list.delete(archetype);
    if(list.size)map[regionId]=[...list];else delete map[regionId];
    await this.game.settings.set(MODULE_ID,GEN_DONE_KEY,map);
  }
  async setMonsterHabitat(monsterId,regionId,on){this.assertGM();if(!monsterId||!regionId)return;const map=this.monsterHabitats,list=new Set(Array.isArray(map[monsterId])?map[monsterId]:[]);if(on)list.add(regionId);else list.delete(regionId);map[monsterId]=[...list];if(!map[monsterId].length)delete map[monsterId];await this.game.settings.set(MODULE_ID,MONSTER_HABITATS_KEY,map);}
  get monsterPlaces(){try{return {...(this.game.settings?.get(MODULE_ID,MONSTER_PLACES_KEY)||{})};}catch{return {};}}
  async setMonsterPlace(monsterId,placeId,on){this.assertGM();if(!monsterId||!placeId)return;const map=this.monsterPlaces,list=new Set(Array.isArray(map[monsterId])?map[monsterId]:[]);if(on)list.add(placeId);else list.delete(placeId);map[monsterId]=[...list];if(!map[monsterId].length)delete map[monsterId];await this.game.settings.set(MODULE_ID,MONSTER_PLACES_KEY,map);}
  get monsterAnywhere(){try{return new Set(this.game.settings?.get(MODULE_ID,MONSTER_ANYWHERE_KEY)||[]);}catch{return new Set();}}
  async setMonsterAnywhere(monsterId,on){this.assertGM();if(!monsterId)return;const set=this.monsterAnywhere;if(on)set.add(monsterId);else set.delete(monsterId);await this.game.settings.set(MODULE_ID,MONSTER_ANYWHERE_KEY,[...set]);}
  get regionRumors(){try{return {...(this.game.settings?.get(MODULE_ID,REGION_RUMORS_KEY)||{})};}catch{return {};}}
  async addRegionRumor(regionId,text){this.assertGM();if(!regionId||!String(text).trim())return;const map=this.regionRumors,list=Array.isArray(map[regionId])?[...map[regionId]]:[];list.push({id:`r${Date.now().toString(36)}`,text:String(text).trim(),shared:false});map[regionId]=list;await this.game.settings.set(MODULE_ID,REGION_RUMORS_KEY,map);}
  async updateRegionRumor(regionId,rumorId,change){this.assertGM();const map=this.regionRumors,list=Array.isArray(map[regionId])?[...map[regionId]]:[];const idx=list.findIndex(item=>item.id===rumorId);if(idx<0)return;if(change==='remove')list.splice(idx,1);else if(change==='share')list[idx]={...list[idx],shared:!list[idx].shared};map[regionId]=list;await this.game.settings.set(MODULE_ID,REGION_RUMORS_KEY,map);}
  async setRegionRumorText(regionId,rumorId,text){this.assertGM();const map=this.regionRumors,list=Array.isArray(map[regionId])?[...map[regionId]]:[];const idx=list.findIndex(item=>item.id===rumorId);const t=String(text??'').trim();if(idx<0||!t)return;list[idx]={...list[idx],text:t};map[regionId]=list;await this.game.settings.set(MODULE_ID,REGION_RUMORS_KEY,map);}
  get resolvedMapImage(){return this.mapImage||this.image('map','opath','','').src;}
  get mapImage(){try{const value=this.game.settings?.get(MODULE_ID,MAP_IMAGE_KEY);return typeof value==='string'?value:'';}catch{return '';}}
  regionColor(id){return regionColor(id,this.game.folders,this.catalogRegions);}
  get npcLinks(){try{return normalizeNpcLinks(this.game.settings?.get(MODULE_ID,NPC_LINKS_KEY)||[]);}catch{return [];}}
  get npcLocalities(){try{return new Set(this.game.settings?.get(MODULE_ID,NPC_LOCALITIES_KEY)||[]);}catch{return new Set();}}
  get npcKnown(){try{return new Set(this.game.settings?.get(MODULE_ID,NPC_KNOWN_KEY)||[]);}catch{return new Set();}}
  async rememberNpcs(uuids){
    this.assertGM();const known=this.npcKnown;let changed=false;
    for(const uuid of uuids)if(uuid&&!known.has(uuid)){known.add(uuid);changed=true;}
    if(changed)await this.game.settings.set(MODULE_ID,NPC_KNOWN_KEY,[...known]);
  }
  async setNpcLocality(kind,id,on){
    this.assertGM();if(!['region','place'].includes(kind)||!id)return;
    const set=this.npcLocalities,key=`${kind}:${id}`;
    const abrir=on===undefined?!set.has(key):Boolean(on);
    if(abrir)set.add(key);else set.delete(key);
    await this.game.settings.set(MODULE_ID,NPC_LOCALITIES_KEY,[...set]);
    if(abrir&&kind==='place')await this.rememberNpcs(this.npcActors().filter(actor=>(npcFlag(actor)??adoptNpcFlag(actor)).placeId===id).map(actor=>actor.uuid));
    // sem permissão de leitura no Actor o jogador nem recebe o documento, então abrir a
    // localidade também solta o acesso limitado de quem mora nela.
    if(!abrir)return;
    const updates=[];
    for(const actor of this.npcActors()){
      const flag=npcFlag(actor)??adoptNpcFlag(actor);
      const bate=kind==='place'&&flag.placeId===id;
      if(!bate||Number(actor.ownership?.default)>=1)continue;
      updates.push({_id:actor.id,ownership:{...(actor.ownership??{}),default:1}});
    }
    if(updates.length)await Actor.updateDocuments(updates);
  }
  get npcHidden(){try{return new Set(this.game.settings?.get(MODULE_ID,NPC_HIDDEN_KEY)||[]);}catch{return new Set();}}
  async toggleNpcHidden(uuid){
    this.assertGM();if(!uuid)return;
    const set=this.npcHidden;if(set.has(uuid))set.delete(uuid);else set.add(uuid);
    await this.game.settings.set(MODULE_ID,NPC_HIDDEN_KEY,[...set]);
  }
  /** Um NPC é visível ao jogador quando foi liberado sozinho ou quando seu local está aberto.
   *  Esconder à mão vence os dois. */
  npcOpenToPlayers(actor,flag,localities=this.npcLocalities,shared=this.shared.npcs,hidden=this.npcHidden){
    if(hidden.has(actor.uuid))return false;
    if(shared.includes(actor.uuid))return true;
    if(flag.placeId&&localities.has(`place:${flag.placeId}`))return true;
    return false;
  }
  /** Anotações de um NPC: a do usuário atual e as que os outros dividiram com o grupo.
   *  O mestre enxerga tudo, inclusive o que não foi dividido. */
  npcNotes(uuid){
    const gm=Boolean(this.game.user?.isGM),meId=this.game.user?.id;
    const mine=this.game.user?.flags?.[MODULE_ID]?.[NPC_NOTES_FLAG]?.[uuid]??{text:'',shared:false};
    const others=[];
    for(const user of this.game.users??[]){
      if(user.id===meId)continue;
      const note=user.flags?.[MODULE_ID]?.[NPC_NOTES_FLAG]?.[uuid];
      if(!note?.text?.trim())continue;
      if(!note.shared&&!gm)continue;
      others.push({user:user.name,text:note.text,shared:Boolean(note.shared)});
    }
    return {mine,others};
  }
  /** Papel secundário: a tag mais recente que alguém marcou ao conhecer o NPC.
   *  Mora nas flags do User, que o jogador pode editar sem permissão de mestre. */
  npcRoleSecondary(uuid){
    let chosen='',latest=-1;
    for(const user of this.game.users??[]){
      const value=user.flags?.[MODULE_ID]?.[NPC_ROLES2_FLAG]?.[uuid];
      const role=typeof value==='string'?value:value?.role;
      if(!NPC_ROLES[role])continue;
      const at=typeof value==='string'?0:Number(value?.at)||0;
      if(at>latest||(at===latest&&user.isGM)){chosen=role;latest=at;}
    }
    return chosen;
  }
  async setNpcRoleSecondary(uuid,role){
    const user=this.game.user;if(!uuid||!user)return;
    const all={...(user.flags?.[MODULE_ID]?.[NPC_ROLES2_FLAG]??{})};
    if(NPC_ROLES[role])all[uuid]={role,at:Date.now()};else delete all[uuid];
    await user.setFlag(MODULE_ID,NPC_ROLES2_FLAG,all);
  }
  async saveNpcNote(uuid,text,shared){
    if(!uuid)return;
    const user=this.game.user;if(!user)return;
    const all={...(user.flags?.[MODULE_ID]?.[NPC_NOTES_FLAG]??{})};
    const clean=String(text??'').trim();
    if(clean)all[uuid]={text:clean,shared:Boolean(shared)};else delete all[uuid];
    await user.setFlag(MODULE_ID,NPC_NOTES_FLAG,all);
  }
  /** Guilda do usuário: a que tem o personagem dele na lista de membros. */
  /** Guildas da mesa: as que têm pelo menos um membro que é ficha de jogador. Usa
   *  `hasPlayerOwner` e não `isOwner` — para o mestre, `isOwner` é verdadeiro em TODA
   *  ficha, e aí qualquer guilda com membro parecia ser a do grupo. */
  tableGuildIds(){
    const resolve=uuid=>this.resolveActor(uuid),ids=new Set();
    for(const guild of this.guildActors())if(guildProtectionReasons(guild,resolve).length)ids.add(guild.uuid);
    return ids;
  }
  playerGuild(){
    const own=new Set();
    for(const actor of this.game.actors??[]){if(actor.type==='character'&&actor.isOwner)own.add(actor.uuid);}
    if(this.game.user?.character?.uuid)own.add(this.game.user.character.uuid);
    if(!own.size)return null;
    return this.guildActors().find(guild=>(Array.isArray(guild.system?.members)?guild.system.members:[]).some(entry=>own.has(entry?.uuid)))??null;
  }
  async setPlaceScene(placeId,sceneId){
    this.assertGM();if(!placeId)return;
    const current={...(this.game.settings.get(MODULE_ID,SCENES_KEY)||{})};
    if(!sceneId||current[placeId]===sceneId)delete current[placeId];else current[placeId]=sceneId;
    await this.game.settings.set(MODULE_ID,SCENES_KEY,current);
  }
  async setPlaceImage(placeId,path){
    this.assertGM();if(!placeId)return;
    const current={...(this.game.settings.get(MODULE_ID,PLACE_IMG_KEY)||{})};
    if(!path)delete current[placeId];else current[placeId]=String(path);
    await this.game.settings.set(MODULE_ID,PLACE_IMG_KEY,current);
  }
  async setRegionImage(regionId,path){
    this.assertGM();if(!regionId||!this.catalogRegions.some(region=>region.id===regionId))return;
    const current={...(this.game.settings.get(MODULE_ID,REGION_IMG_KEY)||{})};
    if(!path)delete current[regionId];else current[regionId]=String(path);
    await this.game.settings.set(MODULE_ID,REGION_IMG_KEY,current);
  }
  async setShare(bucket,value){
    this.assertGM();
    if(!['areas','map','monsters','items','npcs','guilds'].includes(bucket)||!value)return;
    const current={...emptyShare(),...(this.game.settings.get(MODULE_ID,SHARED_KEY)||{})};
    const list=Array.isArray(current[bucket])?[...current[bucket]]:[];
    const i=list.indexOf(value);if(i>=0)list.splice(i,1);else list.push(value);
    current[bucket]=list;
    // Liberar um item de uma aba implica liberar a aba.
    if(bucket!=='areas'&&list.length&&!current.areas.includes(bucket))current.areas=[...current.areas,bucket];
    await this.game.settings.set(MODULE_ID,SHARED_KEY,current);
    if(bucket==='npcs'&&i<0)await this.rememberNpcs([value]);
    // Sem permissão de leitura no Actor o jogador nem recebe o documento — liberar
    // um NPC individualmente (o olho no cartão) precisa soltar o acesso limitado,
    // igual já acontece ao abrir uma região/localidade inteira.
    if(bucket==='npcs'&&i<0){
      const actor=this.actorById(value);
      if(actor&&Number(actor.ownership?.default)<1)await actor.update({ownership:{...(actor.ownership??{}),default:1}});
    }
  }
  // T27 (23/09/2026): a versão "força tudo de novo" (Re-taguear todos) só servia pra
  // distribuir a mesa uma vez; o Yuri não vai repetir isso, então saiu — esta função só
  // preenche o que está faltando, nunca reescreve o que já foi tagueado à mão.
  /** Plano do "taguear tudo": só preenche o que está vazio. Não grava nada. */
  autotagPlan(){
    this.assertGM();
    const rows=[];
    for(const actor of this.npcActors()){
      if(actor.hasPlayerOwner)continue;
      const raw=npcFlag(actor),flag=raw??adoptNpcFlag(actor),next={...flag};let changed=false;
      if(!flag.role||flag.role==='extra'){
        const role=roleFromText(`${actor.name} ${stripTags(actor.system?.biography??actor.system?.details?.description??'')}`);
        if(role!==flag.role){next.role=role;changed=true;}
      }
      if(!flag.placeId){
        const pid=inferPlaceId(actor);
        if(pid&&pid!==flag.placeId){next.placeId=pid;const pr=this.catalogPlaces.find(place=>place.id===pid)?.regionId;if(pr)next.regionId=pr;changed=true;}
      }
      if(!next.regionId&&!next.placeId){
        const rid=inferRegionId(actor);
        if(rid&&rid!==next.regionId){next.regionId=rid;changed=true;}
      }
      if(changed)rows.push({actorId:actor.id,name:actor.name,marked:Boolean(raw),before:{role:flag.role??'',regionId:flag.regionId??'',placeId:flag.placeId??''},after:{role:next.role??'',regionId:next.regionId??'',placeId:next.placeId??''},update:{_id:actor.id,[`flags.${MODULE_ID}.npc`]:next}});
    }
    return rows;
  }
  // T27 (23/09/2026): só preenche o que está faltando, nunca reescreve o que já foi tagueado à mão.
  async autotagNpcs(){
    const rows=this.autotagPlan();
    if(!rows.length){globalThis.ui?.notifications?.info?.('Nada para taguear.');return 0;}
    await Actor.updateDocuments(rows.map(row=>row.update));
    globalThis.ui?.notifications?.info?.(`${rows.length} NPC(s) tagueado(s) — papel, região e local pela pasta e pela bio.`);
    return rows.length;
  }
  /** Plano do sorteio de níveis. Não grava nada. */
  levelsPlan(min,max,force=false){
    this.assertGM();
    const lo=Math.max(1,Math.min(12,Math.floor(Number(min)||1))),hi=Math.max(lo,Math.min(12,Math.floor(Number(max)||lo)));
    const targets=this.npcActors().filter(actor=>!actor.hasPlayerOwner&&actor.system?.level&&(force||(Number(actor.system?.level?.value)||0)<=1));
    return {lo,hi,rows:targets.map(actor=>{const after=rollLevel(lo,hi);return {actorId:actor.id,name:actor.name,before:{level:Number(actor.system?.level?.value)||0},after:{level:after},update:{_id:actor.id,'system.level.value':after}};})};
  }
  async rollNpcLevels(min,max,force=false){
    const {lo,hi,rows}=this.levelsPlan(min,max,force);
    if(!rows.length){globalThis.ui?.notifications?.warn?.('Nenhum NPC para sortear (todos já têm nível acima de 1).');return 0;}
    await Actor.updateDocuments(rows.map(row=>row.update));
    globalThis.ui?.notifications?.info?.(`Nível sorteado (${lo}–${hi}) para ${rows.length} NPC(s).`);
    return rows.length;
  }
  /** Plano de "Completar NPCs": só o que está vazio. Não grava nada. */
  completionPlan({limit=Infinity}={}){
    this.assertGM();
    const places=this.catalogPlaces;
    return planCompletion(this.npcActors().filter(actor=>!actor.hasPlayerOwner),{placeName:id=>places.find(place=>place.id===id)?.name??'',regionOf:id=>places.find(place=>place.id===id)?.regionId??'',portraitFor:actor=>this.portraitFromFolder(actor)},{limit});
  }
  /** Foto do NPC na pasta de imagens da mesa (npcs/ e tokens/, pelo nome). Só devolve arquivo que existe no índice. */
  portraitFromFolder(actor){
    const root=this.images.root,index=this.images.index;if(!imageIndexMatchesRoot(index,root))return '';
    return indexedImageCandidates([...imageCandidates(root,'npc',actor.name),...imageCandidates(root,'token',actor.name)],index,root)[0]??'';
  }
  /** Vínculos cujo NPC não existe mais. Não grava nada. */
  orphanLinkRows(){this.assertGM();return orphanRows(this.npcLinks,uuid=>Boolean(this.actorById(uuid)),uuid=>String(uuid).startsWith('txt:')?String(uuid).slice(4):(this.actorById(uuid)?.name??'(NPC apagado)'));}
  /** Plano de mover NPCs para as pastas regionais. Não grava nada. */
  foldersPlan(){
    this.assertGM();
    return this.npcFolderPlan().rows.map(row=>({actorId:row.actorId,name:row.actorName,before:{folder:this.actorById(row.actorId)?.folder?.id??null,path:row.current.join(' / ')},after:{path:row.target.join(' / ')}}));
  }
  /** Operação em lote protegida: prévia, confirmação, arquivo de desfazer e só então grava. */
  async runGuardedBatch(kind,args={}){
    this.assertGM();
    const plan=kind==='autotag'?{rows:this.autotagPlan()}:kind==='levels'?this.levelsPlan(args.min,args.max,args.force):kind==='links'?{rows:this.orphanLinkRows()}:kind==='complete'?{rows:this.completionPlan({limit:args.pilot?3:Infinity})}:{rows:this.foldersPlan()};
    if(!plan.rows.length){globalThis.ui?.notifications?.info?.('Nada a fazer: nenhum NPC seria alterado.');return 0;}
    const summary=previewSummary(kind,plan.rows);
    const ok=await foundry.applications.api.DialogV2.confirm({window:{title:summary.title},content:confirmHtml(summary,e),yes:{label:'Gravar'},no:{label:'Cancelar'}});
    if(!ok)return 0;
    baixarArquivo(JSON.stringify(buildUndo(kind,plan.rows,{world:this.game.world?.id??''}),null,2),'application/json',`quedaco-desfazer-${kind}.json`);
    if(kind==='folders')await this.applyNpcFolderOrganization();
    else if(kind==='links'){const gone=new Set(plan.rows.map(row=>JSON.stringify(row.link)));await this.game.settings.set(MODULE_ID,NPC_LINKS_KEY,this.npcLinks.filter(link=>!gone.has(JSON.stringify(link))));}
    else await Actor.updateDocuments(plan.rows.map(row=>row.update));
    globalThis.ui?.notifications?.info?.(`${plan.rows.length} NPC(s) alterado(s). Arquivo de desfazer baixado.`);
    return plan.rows.length;
  }
  /** Devolve o valor antigo a partir de um arquivo de desfazer. */
  async undoBatch(text){
    this.assertGM();
    const undo=parseUndo(text),{updates,skipped}=undoUpdates(undo,id=>Boolean(this.actorById(id)));
    if(undo.operation==='links'){const back=undoLinks(undo);await this.game.settings.set(MODULE_ID,NPC_LINKS_KEY,normalizeNpcLinks([...this.npcLinks,...back]));globalThis.ui?.notifications?.info?.(`${back.length} vínculo(s) devolvido(s).`);return {restored:back.length,skipped:0};}
    if(updates.length)await Actor.updateDocuments(updates);
    globalThis.ui?.notifications?.info?.(`Desfeito em ${updates.length} NPC(s)${skipped.length?`; ${skipped.length} não existem mais`:''}.`);
    return {restored:updates.length,skipped:skipped.length};
  }
  allGuildActors(){return sortByName(Array.from(this.game.actors??[]).filter(guildKind));}
  guildActors(){
    const all=this.allGuildActors(),resolve=uuid=>this.resolveActor(uuid),protectedIds=new Set(all.filter(guild=>guildProtectionReasons(guild,resolve).length).map(guild=>guild.uuid));
    return focusedGuilds(all,this.campaignFocus,protectedIds);
  }
  async loadSealImages(force=false){
    if(this._sealImages&&!force)return this._sealImages;
    const map={};
    for(const pack of this.game.packs??[]){
      if(pack.documentName!=='Item')continue;
      try{const idx=await withTimeout(pack.getIndex({fields:['type','name','img']}),PACK_TIMEOUT_MS,`Tempo esgotado lendo ${pack.collection}`);for(const entry of idx)if(entry.type==='seal'&&entry.img)map[nameKey(entry.name)]=entry.img;}catch{/* sem acesso ou tempo esgotado */}
    }
    this._sealImages=map;return map;
  }
  async setGuildStance(uuid,stance){
    this.assertGM();const actor=this.guildActors().find(guild=>guild.uuid===uuid||guild.id===uuid);if(!actor)return;
    const value=GUILD_STANCES[stance]?stance:'desconhecida';
    await actor.update({[`flags.${MODULE_ID}.guild`]:{...(actor.flags?.[MODULE_ID]?.guild??{}),stance:value}});
  }
  async importGuilds(input=''){
    this.assertGM();
    let parsed=null;
    const text=String(input??'').trim();
    if(text){try{parsed=JSON.parse(text);}catch{throw Error('O texto colado não é um JSON válido de guildas.');}}
    else{
      const response=await fetch('modules/quedaco/.local/guildas-foundry.json').catch(()=>null);
      if(!response?.ok)throw Error('Cole o conteúdo do arquivo guildas-foundry.json na caixa, ou deixe-o em Data/modules/quedaco/.local/guildas-foundry.json.');
      parsed=await response.json();
    }
    const documents=Array.isArray(parsed)?parsed:Array.isArray(parsed?.documents)?parsed.documents:[];
    const sources=documents.filter(source=>source?.type==='guild'&&source?.name);
    if(!sources.length)throw Error('O arquivo não contém Actors do tipo guild.');
    const existing=new Set(this.guildActors().map(actor=>nameKey(actor.name))),fresh=sources.filter(source=>!existing.has(nameKey(source.name)));
    const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:'Importar guildas do apêndice'},content:`<p>${sources.length} guilda(s) encontrada(s); ${fresh.length} ainda não existem nesta mesa. Importar agora?</p>`,yes:{label:'Importar'},no:{label:'Cancelar'}});
    if(!confirmed||!fresh.length)return 0;
    let folder=Array.from(this.game.folders??[]).find(entry=>entry.type==='Actor'&&entry.name==='Guildas · Apêndice B');
    if(!folder)folder=await Folder.create({name:'Guildas · Apêndice B',type:'Actor'});
    await Actor.createDocuments(fresh.map(source=>{const copy=foundry.utils.deepClone(source);delete copy._id;return {...copy,folder:folder.id};}));
    globalThis.ui?.notifications?.info?.(`${fresh.length} guilda(s) importada(s).`);return fresh.length;
  }
  async setMapShares(mode){
    this.assertGM();const current={...emptyShare(),...(this.game.settings.get(MODULE_ID,SHARED_KEY)||{})};
    if(mode==='regions')current.map=this.catalogRegions.map(region=>region.id);
    else if(mode==='all')current.map=[...this.catalogRegions.map(region=>region.id),...this.catalogPlaces.map(place=>place.id)];
    else if(mode==='none')current.map=[];else return;
    if(current.map.length&&!current.areas.includes('map'))current.areas=[...current.areas,'map'];
    await this.game.settings.set(MODULE_ID,SHARED_KEY,current);
  }
  sharedPlaceIds(){return new Set(this.shared.map);}
  async shareLocality(kind,id){
    this.assertGM();
    const current={...emptyShare(),...(this.game.settings.get(MODULE_ID,SHARED_KEY)||{})};
    const map=new Set(current.map),npcs=new Set(current.npcs),monsters=new Set(current.monsters),areas=new Set(current.areas);
    if(kind==='place'){
      const place=this.catalogPlaces.find(entry=>entry.id===id);if(!place)return;
      map.add(place.id);areas.add('map');areas.add('npcs');
      await this.setNpcLocality('place',place.id,true);
    }else if(kind==='region'){
      const region=this.catalogRegions.find(entry=>entry.id===id);if(!region)return;
      map.add(region.id);
      areas.add('map');
    }else return;
    await this.game.settings.set(MODULE_ID,SHARED_KEY,{...current,map:[...map],npcs:[...npcs],monsters:[...monsters],areas:[...areas]});
    globalThis.ui?.notifications?.info?.('Conteúdo do local liberado para os jogadores.');
  }
  shareButton(bucket,value,labelOn,labelOff){const on=this.shared[bucket]?.includes(value);return `<button class="sy-share-toggle ${on?'is-on':''}" data-op="lib-share" data-id="${e(bucket)}:${e(value)}">${on?labelOn:labelOff}</button>`;}
  async loadActors(force=false){
    this.assertGM();if(this.loaded&&!force)return;
    this.actors=[];this.failures=[];
    for(const actor of this.game.actors??[]){if(actor.visible!==false)this.actors.push({name:actor.name,type:actor.type,img:actor.img,uuid:actor.uuid??`Actor.${actor.id}`,source:'Mundo'});}
    for(const pack of this.game.packs??[]){
      if(pack.documentName!=='Actor'||(pack.metadata?.system&&pack.metadata.system!=='skyfall'))continue;
      if(pack.visible===false){this.failures.push({pack:pack.collection,reason:'Sem permissão de leitura'});continue;}
      try{const index=await withTimeout(pack.getIndex({fields:['name','type','img']}),PACK_TIMEOUT_MS,`Tempo esgotado lendo ${pack.collection}`);for(const item of index)this.actors.push({name:item.name,type:item.type,img:item.img,uuid:item.uuid??`Compendium.${pack.collection}.Actor.${item._id}`,source:pack.metadata?.label??pack.collection});}
      catch(error){this.failures.push({pack:pack.collection,reason:error.message});}
    }
    this.loaded=true;
  }
  report(){this.assertGM();const audit=monsterAudit(this.actors,this.failures,this.loaded);return {book:'Skyfall RPG — Livro Básico DIGITAL 1.25',world:this.game.world?.id,system:this.game.system?.version,checkedAt:new Date().toISOString(),note:'Correspondência por nome e tipo npc. Valores da ficha ainda não revisados. Nenhuma ficha criada.',failures:this.failures,found:audit.filter(i=>i.status==='found'),missing:audit.filter(i=>i.status==='missing'),unverified:audit.filter(i=>i.status==='unverified')};}
  async open(uuid){
    this.assertGM();
    const actor=this.actors.find(item=>item.uuid===uuid);
    const item=this.catalog.items.find(item=>item.uuid===uuid);
    if(!actor&&!item)throw Error('Documento fora do índice acessível.');
    const document=actor?await fromUuid(uuid):await this.catalog.document(uuid);
    if(!document||document.visible===false)throw Error('Documento indisponível.');
    document.sheet.render(true);
  }
  async action(op,id,data={}){
    const openOps=['lib-map','lib-region','lib-place','lib-map-focus','lib-map-zoom','lib-map-reset','lib-map-layer','lib-open-scene','lib-npc-buy','lib-npc-open','lib-forge-clear','lib-forge-add','lib-forge-remove','lib-forge-imbue','lib-forge-tab','lib-forge-pay','lib-forge-base','lib-imbue-pay','lib-guild-open','lib-quest-filter','lib-quest-open',
      // aba de NPCs do jogador: navegar, anotar e marcar a tag do grupo são dele
      'lib-npc-player-region','lib-npc-note-save','lib-npc-role2','lib-npc-haggle',
      // carrinho e venda: quem monta e fecha é o jogador, na ficha dele
      'lib-cart-add','lib-cart-remove','lib-cart-clear','lib-cart-buy','lib-npc-sell-open','lib-npc-sell'];
    if(!openOps.includes(op))this.assertGM();
    if(op==='lib-campaign-focus'){const current=this.campaignFocus;await this.game.settings.set(MODULE_ID,CAMPAIGN_FOCUS_KEY,{...current,enabled:id!=='off'});this.state.region=null;this.state.place=null;this.state.atlasRegion=current.regionId;}
    if(op==='lib-images-reindex')await this.reindexImages();
    if(op==='lib-stored-toggle'){this.assertGM();await this.game.settings.set(MODULE_ID,STORED_TOOLS_KEY,!this.showStoredTools);}
    if(op==='lib-items-details'){this.assertGM();await this.game.settings.set(MODULE_ID,ITEM_DETAILS_KEY,!this.itemDetails);}
    if(op==='lib-map-display')this.state.mapDisplay=id==='atlas'?'atlas':'geographic';
    if(op==='lib-atlas-thumbnails')this.state.atlasThumbnails=id==='show';
    if(op==='lib-atlas-suggest')this.state.atlasSuggestions=this.atlasParentSuggestions();
    if(op==='lib-atlas-suggest-apply')await this.applyAtlasParentSuggestions(data.sceneIds);
    if(op==='lib-map-bank-plan')this.state.mapBankPreview={regionId:id,rows:this.missingMappedScenes(id)};
    if(op==='lib-map-bank-apply')await this.createMappedScenes(data.placeIds);
    if(op==='lib-map-bank-adopt-plan')this.state.mapBankAdoptionPreview={regionId:id,rows:this.mapBankAdoptionRows(id)};
    if(op==='lib-map-bank-adopt-apply')await this.adoptMapBankFiles(data.placeIds);
    if(op==='lib-map-bank-file')throw Error('Escolha o arquivo pelo seletor da tela do Mapa Imersivo.'); // FilePicker em app.mjs.
    if(op==='lib-atlas-provider'){const [provider,mode]=String(id).split(':');await this.setSceneAtlasProvider(provider,mode==='on');}
    if(op==='lib-atlas-assign')await this.assignSceneAtlas(id,data.parentId);
    if(op==='lib-atlas-scene-remove')await this.removeSceneAtlasScene(id);
    if(op==='lib-atlas-view')this.state.atlasView=id==='list'?'list':'puzzle';
    if(op==='lib-atlas-region')this.state.atlasRegion=this.catalogRegions.some(region=>region.id===id)?id:null;
    if(op==='lib-atlas-layout-reset')await this.resetAtlasLayout(id);
    if(op==='lib-atlas-puzzle-create'){const scene=await this.createSceneAtlasScene(data.parentId||'unassigned',data.name);if(scene?.id&&this.state.atlasRegion&&Number.isFinite(data.x)&&Number.isFinite(data.y))await this.setAtlasLayout(this.state.atlasRegion,`scene:${scene.id}`,{x:data.x,y:data.y});}
    if(op==='lib-explore-open'){const scene=this.game.scenes?.get?.(id);if(scene)scene.view?.();}
    if(op==='lib-atlas-edge-add')await this.addSceneAtlasEdge(data);
    if(op==='lib-atlas-edge-remove')await this.removeSceneAtlasEdge(id);
    if(op==='lib-atlas-scene-create')await this.createSceneAtlasScene(id,data.name);
    if(op==='lib-atlas-place'){const [edgeId,side]=String(id).split('|');await this.pickSceneAtlasEndpoint(edgeId,side);}
    if(op==='lib-atlas-build')await this.buildSceneAtlasEdge(id);
    if(op==='lib-atlas-build-all')await this.buildAllSceneAtlasEdges();
    if(op==='lib-atlas-runtime'){const [edgeId,provider]=String(id).split('|');await this.setSceneAtlasRuntime(edgeId,provider);}
    if(op==='lib-map'){this.state.mapView=id;this.state.region=null;this.state.place=null;this.state.regionTakeover=false;if(id==='regions')this.state.map={scale:1,tx:0,ty:0,focus:null};}
    if(op==='lib-region'){if(!this.catalogRegions.some(i=>i.id===id)||(!this.game.user?.isGM&&!this.shared.map.includes(id)))return;this.state.mapView='regions';this.state.region=id;this.state.place=null;}
    if(op==='lib-map-focus'){
      if(!this.catalogRegions.some(i=>i.id===id)||(!this.game.user?.isGM&&!this.shared.map.includes(id)))return;
      const focused=focusRegion(id,this.catalogRegions,data.viewW??800,data.viewH??500,data.imgW??data.viewW??800,data.imgH??data.viewH??500);if(!focused)return;
      this.state.map=focused;this.state.mapView='regions';this.state.region=id;this.state.place=null;this.state.regionTakeover=false;
    }
    if(op==='lib-map-zoom'){
      const factor=id==='in'?1.2:1/1.2,point=data.point??{x:(data.viewW??800)/2,y:(data.viewH??500)/2};
      this.state.map=clampPan(zoomToPoint(this.state.map,point,factor),data.imgW??data.viewW??800,data.imgH??data.viewH??500,data.viewW??800,data.viewH??500);
    }
    if(op==='lib-map-reset'){this.state.map={...this.state.map,scale:1,tx:0,ty:0,focus:null};this.state.mapView='regions';this.state.region=null;this.state.place=null;this.state.regionTakeover=false;}
    if(op==='lib-map-layer')this.state.map={...this.state.map,layer:['auto','regions','cities','marks','falls','all'].includes(id)?id:'auto'};
    if(op==='lib-map-hide'){const [pid,mode]=String(id).split(':');await this.setMapHidden(pid,mode!=='show');}
    if(op==='lib-map-share-all')await this.setMapShares(id);
    if(op==='lib-share-locality'){const cut=String(id).indexOf(':');await this.shareLocality(String(id).slice(0,cut),String(id).slice(cut+1));}
    if(op==='lib-region-scene'){const cut=String(id).indexOf(':');await this.toggleRegionScene(String(id).slice(0,cut),String(id).slice(cut+1));}
    if(op==='lib-region-view'){if(!this.catalogRegions.some(i=>i.id===id))return;this.assertGM();this.state.mapView='regions';this.state.region=id;this.state.place=null;this.state.regionTakeover=true;this.state.regionScene=null;this.state.regionTab='rumores';this.state.regionRumorRoll=null;}
    if(op==='lib-region-back'){this.state.regionTakeover=false;this.state.region=null;this.state.place=null;this.state.regionScene=null;this.state.regionRumorRoll=null;}
    if(op==='lib-region-tab')this.state.regionTab=id==='mapas'?'mapas':'rumores';
    if(op==='lib-region-scene-sel'){const sid=String(id).slice(String(id).indexOf(':')+1);this.state.regionScene=sid==='__all__'?null:(this.state.regionScene===sid?null:sid);}
    if(op==='lib-npc-scene'){const actor=this.actorById(id);if(!actor)throw Error('NPC não encontrado.');const cur=npcFlag(actor)??adoptNpcFlag(actor);const sid=this.game.scenes?.get?.(String(data.scene))?String(data.scene):'';await actor.update({[`flags.${MODULE_ID}.npc`]:{...cur,sceneId:sid}});}
    if(op==='lib-region-main-scene'){const cut=String(id).indexOf(':');await this.setRegionMainScene(String(id).slice(0,cut),String(id).slice(cut+1));}
    if(op==='lib-region-scene-info')await this.setRegionSceneInfo(id,data.text);
    if(op==='lib-region-rumor-roll')this.rollRegionRumors(id);
    if(op==='lib-region-rumor-keep'){const [regionId,seedId]=String(id).split('|');const seed=this.rumorSeeds(regionId).find(r=>r.id===seedId);if(seed)await this.addRegionRumor(regionId,seed.text);}
    if(op==='lib-region-rumor-edit')this.state.regionRumorEdit=this.state.regionRumorEdit===id?null:id;
    if(op==='lib-region-rumor-edit-save'){const [regionId,rumorId]=String(id).split('|');await this.setRegionRumorText(regionId,rumorId,data.text);this.state.regionRumorEdit=null;}
    if(op==='lib-region-npc-role')this.state.regionNpcRoleFilter=NPC_ROLES[id]?id:'all';
    if(op==='lib-map-pins')this.state.map={...this.state.map,movingPins:!this.state.map.movingPins};
    if(op==='lib-map-hotspot-reset'){const [kind,pinId]=String(id).split(':');await this.setMapHotspot(kind,pinId,null);}
    if(op==='lib-place'){const place=[...this.catalogPlaces,...BEYOND].find(i=>i.id===id);if(!place||(!this.game.user?.isGM&&!this.sharedPlaceIds().has(id)))return;this.state.mapView=place.regionId?'regions':'beyond';this.state.region=place.regionId??null;this.state.place=id;}
    if(op==='lib-open')await this.open(id);
    if(op==='lib-refresh')await this.loadActors(true);
    if(op==='lib-export-tokens'){const documents=id==='npcs'?this.npcActors().map(actor=>({uuid:actor.uuid,name:actor.name,type:actor.type,role:(npcFlag(actor)??adoptNpcFlag(actor)).role,biography:actor.system?.biography??actor.system?.details?.description??''})):monsterAudit(this.actors,this.failures,this.loaded).filter(entry=>entry.matches[0]).map(entry=>({uuid:entry.matches[0].uuid,name:entry.name,type:'npc',creatureType:entry.creatureType,role:entry.role}));baixarArquivo(JSON.stringify({documents},null,2),'application/json','fichas-para-casar.json');}
    if(op==='lib-report')baixarArquivo(JSON.stringify(this.report(),null,2),'application/json','quedaco-monstros-pendentes.json');
    if(op==='lib-share'){const idx=String(id).indexOf(':');await this.setShare(String(id).slice(0,idx),String(id).slice(idx+1));}
    if(op==='lib-scene'){const idx=String(id).indexOf(':');await this.setPlaceScene(String(id).slice(0,idx),String(id).slice(idx+1));}
    if(op==='lib-open-scene'){const scene=this.game.scenes?.get?.(id);if(scene)scene.view?.();}
    if(op==='lib-activate-scene'){this.assertGM();const scene=this.game.scenes?.get?.(id);if(scene)await scene.activate?.();}
    if(op==='lib-npc-edit'){
      const actor=this.actorById(id);if(!actor)throw Error('NPC não encontrado.');
      this.state.npcActor=actor.id;this.state.npcEditRole=null;this.state.npcEditRegion=null;this.state.npcEditPlace=null;
    }
    if(op==='lib-npc-close'){this.state.npcActor=null;this.state.npcEditRole=null;this.state.npcEditRegion=null;this.state.npcEditPlace=null;}
    if(op==='lib-npc-roll-levels')await this.runGuardedBatch('levels',{min:data.min,max:data.max,force:id==='force'});
    if(op==='lib-npc-autotag')await this.runGuardedBatch('autotag');
    if(op==='lib-npc-folders')await this.runGuardedBatch('folders');
    if(op==='lib-npc-links-clean')await this.runGuardedBatch('links');
    if(op==='lib-npc-complete')await this.runGuardedBatch('complete',{pilot:id!=='all'});
    if(op==='lib-npc-undo'){const text=await foundry.applications.api.DialogV2.prompt({window:{title:'Desfazer lote de NPCs'},content:'<p>Cole o conteúdo do arquivo <code>quedaco-desfazer-*.json</code>.</p><textarea name="undo" rows="8" style="width:100%"></textarea>',ok:{label:'Desfazer',callback:(_event,button)=>button.form.elements.undo.value}});if(text)await this.undoBatch(text);}
    // Etapa 1 do plano de NPCs: auditoria só de leitura (nada é gravado)
    if(op==='lib-npc-table-card'){const actor=this.actorById(id);if(!actor)throw Error('NPC não encontrado.');await openTableCard(this.npcTableCard(actor));}
    if(op==='lib-npc-audit')this.state.npcAudit=!this.state.npcAudit;
    if(op==='lib-npc-audit-pick')this.state.npcAuditFilter=String(id||'all');
    if(op==='lib-npc-audit-filter')this.state.npcAuditFilter=this.state.npcAuditFilter===id?'all':String(id);
    if(op==='lib-npc-audit-export')baixarArquivo(JSON.stringify(auditExport(this.npcAuditReport(),{world:this.game.world?.id??''}),null,2),'application/json','quedaco-auditoria-npcs.json');
    if(op==='lib-guild-import')await this.importGuilds(data.text);
    if(op==='lib-guild-stance')await this.setGuildStance(id,data.stance);
    if(op==='lib-guild-archive'){const cut=String(id).lastIndexOf('|');await this.setGuildArchived(String(id).slice(0,cut),String(id).slice(cut+1)!=='off');}
    if(op==='lib-guild-archive-empty')await this.archiveEmptyGuilds();
    if(op==='lib-guild-redistribute')await this.redistributeGuildMembers();
    if(op==='lib-guild-tab')this.state.guildTab=id==='guardadas'?'guardadas':'ativas';
    if(op==='lib-guild-open'){const guild=this.guildActors().find(entry=>entry.uuid===id||entry.id===id);if(!guild)throw Error('Guilda não encontrada.');const propria=this.playerGuild()?.uuid===guild.uuid;if(!this.game.user?.isGM&&!propria&&!this.shared.guilds.includes(guild.uuid))throw Error('Esta guilda não foi liberada.');guild.sheet?.render(true);}
    if(op==='lib-region-rumor-add')await this.addRegionRumor(id,data.text);
    if(op==='lib-region-rumor'){const [regionId,rumorId,change]=String(id).split('|');await this.updateRegionRumor(regionId,rumorId,change);}
    if(op==='lib-monster-habitat'){const [monsterId,regionId,mode]=String(id).split('|');await this.setMonsterHabitat(monsterId,regionId,mode!=='off');}
    if(op==='lib-monster-habitat-add'&&data.monsterId)await this.setMonsterHabitat(data.monsterId,id,true);
    if(op==='lib-monster-place'){const [monsterId,placeId,mode]=String(id).split('|');await this.setMonsterPlace(monsterId,placeId,mode!=='off');}
    if(op==='lib-monster-anywhere'){const [monsterId,mode]=String(id).split('|');await this.setMonsterAnywhere(monsterId,mode!=='off');}
    if(op==='lib-npc-role'){this.assertGM();const actor=this.actorById(id);if(actor&&NPC_ROLES[data.role]){const current=npcFlag(actor)??adoptNpcFlag(actor);await actor.update({[`flags.${MODULE_ID}.npc`]:{...current,role:data.role}});this.state.npcSaved=actor.id;}}
    // 'sem-regiao' é o balde de quem não tem região definida; '' volta pro índice
    if(op==='lib-npc-player-region')this.state.npcPlayerRegion=id==='sem-regiao'?'':id||null;
    if(op==='lib-npc-locality'){const [kind,localityId]=String(id).split(':');await this.setNpcLocality(kind,localityId);}
    if(op==='lib-npc-note-save')await this.saveNpcNote(id,data.noteText,data.noteShared);
    if(op==='lib-npc-hide')await this.toggleNpcHidden(id);
    if(op==='lib-npc-role2')await this.setNpcRoleSecondary(id,data.role2);
    if(op==='lib-npc-shop-refill')await this.refillShop(id);
    if(op==='lib-npc-shop-stock-locality')await this.stockByLocality(id);
    if(op==='lib-npc-stock-plus'){const [aid,uuid]=String(id).split('|');await this.adjustStock(aid,uuid,{delta:1});}
    if(op==='lib-npc-stock-minus'){const [aid,uuid]=String(id).split('|');await this.adjustStock(aid,uuid,{delta:-1});}
    if(op==='lib-npc-stock-save'){const [aid,uuid]=String(id).split('|');await this.adjustStock(aid,uuid,{price:data.price,qty:data.qty,qtyMax:data.qtyMax});}
    if(op==='lib-npc-filter')this.state.npcRole=NPC_ROLES[id]?id:'all';
    if(op==='lib-npc-dragon-filter')this.state.npcDragonOnly=!this.state.npcDragonOnly;
    // T30: reconhecimento dos vendedores do módulo independente (só leitura)
    if(op==='lib-npc-vendor-filter')this.state.npcVendorOnly=!this.state.npcVendorOnly;
    if(op==='lib-npc-place-filter')this.state.npcPlaceFilter=this.state.npcPlaceFilter===id?'all':id;
    if(op==='lib-npc-militar-filter')this.state.npcMilitarOnly=!this.state.npcMilitarOnly;
    if(op==='lib-npc-link-filter')this.state.npcLink=NPC_LINK_TYPES[id]?id:'all';
    if(op==='lib-npc-place-accept'){
      const split=String(id).lastIndexOf(':'),actor=this.actorById(String(id).slice(0,split)),placeId=String(id).slice(split+1);
      if(!actor||!this.catalogPlaces.some(place=>place.id===placeId))throw Error('Local sugerido inválido.');
      await actor.update({[`flags.${MODULE_ID}.npc`]:{...(npcFlag(actor)??adoptNpcFlag(actor)),regionId:this.catalogPlaces.find(place=>place.id===placeId)?.regionId??'',placeId}});this.state.npcActor=actor.id;
    }
    if(op==='lib-npc-delete'){
      const actor=this.actorById(id);if(!actor)throw Error('NPC não encontrado.');
      if(actor.hasPlayerOwner)throw Error('Este Actor pertence a um jogador e não pode ser excluído pelo painel.');
      const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:'Excluir NPC'},content:`<p>Excluir <strong>${e(actor.name)}</strong> permanentemente da mesa?</p><p>Não tem volta: o Foundry não guarda cópia. Se confirmar, o QUEDAÇO baixa antes um arquivo com a ficha inteira.</p>`,yes:{label:'Excluir'},no:{label:'Cancelar'}});
      if(confirmed){baixarArquivo(JSON.stringify(actor.toObject?.()??{id:actor.id,name:actor.name},null,2),'application/json',`quedaco-ficha-excluida-${actor.id}.json`);if(this.state.npcActor===actor.id)this.state.npcActor=null;await actor.delete();}
    }
    if(op==='lib-npc-save')await this.saveNpc(id,data);
    if(op==='lib-npc-stock-add')await this.updateStock(id,data);
    if(op==='lib-npc-stock-remove'){const [actorId,...uuid]=String(id).split('|');await this.updateStock(actorId,{remove:uuid.join('|')});}
    if(op==='lib-npc-create-item')await this.createTableItem(id,data);
    if(op==='lib-npc-link-add'||op==='lib-npc-link-suggest')await this.addNpcLink(id,data);
    if(op==='lib-npc-link-remove')await this.removeNpcLink(Number(id));
    if(op==='lib-forge-clear')this.forgeBuilder={smithId:'',baseUuid:'',materialId:'',sigils:[],tab:'prefixo'};
    if(op==='lib-forge-base'){const cut=String(id).indexOf('|');await this.setForgeBase(String(id).slice(cut+1),String(id).slice(0,cut));}
    if(op==='lib-forge-tab')this.forgeBuilder.tab=id==='sufixo'?'sufixo':'prefixo';
    if(op==='lib-forge-add'){
      const base=this.forgeBase(),book=SIGILS.find(item=>item.id===id),match=book&&findMatches(book,this.catalog?.items??[],['sigil','seal'])[0];if(!base||!book||!match)throw Error('Sigilo de compêndio indisponível.');
      const next={...book,uuid:match.uuid,infused:false};if(!sigilCompatible(base,next))throw Error('Sigilo incompatível com o equipamento.');forgeQuote(base,this.forgeMaterial(),[...this.forgeBuilder.sigils,next],1);this.forgeBuilder.sigils.push(next);
    }
    if(op==='lib-forge-remove')this.forgeBuilder.sigils.splice(Number(id),1);
    if(op==='lib-forge-imbue'){const item=this.forgeBuilder.sigils[Number(id)];if(item)item.infused=!item.infused;}
    if(op==='lib-forge-pay')await this.executeForge(id);
    if(op==='lib-imbue-pay')await this.executeImbue();
    if(op==='lib-mod-add'){
      const sigil=SIGILS.find(item=>item.id===id);if(!sigil)throw Error('Sigilo não encontrado.');
      const next=[...this.modBuilder.sigils,{id:sigil.id,name:sigil.name,grade:sigil.grade,slot:sigil.slot,imbue:false}];modifiedItemSheet(this.modBase(),this.modMaterial(),next);this.modBuilder.sigils=next;
    }
    if(op==='lib-mod-remove')this.modBuilder.sigils.splice(Number(id),1);
    if(op==='lib-mod-imbue'){const index=Number(id);if(this.modBuilder.sigils[index])this.modBuilder.sigils[index]={...this.modBuilder.sigils[index],imbue:!this.modBuilder.sigils[index].imbue};}
    if(op==='lib-mod-tab')this.modBuilder.tab=id==='sufixo'?'sufixo':'prefixo';
    if(op==='lib-mod-copy'){const sheet=this.modSheet();if(globalThis.navigator?.clipboard)await navigator.clipboard.writeText(sheet.text);}
    if(op==='lib-create-merchant')await this.createTypicalMerchant(id);
    if(op==='lib-generate-npc'){
      const parts=String(id).split('|'),regionId=parts[0],placeId=parts.length>2?parts[1]:'',archetype=parts.length>2?parts.slice(2).join('|'):parts[1],region=this.catalogRegions.find(item=>item.id===regionId),place=this.catalogPlaces.find(item=>item.id===placeId);
      await this.runGenerator(generatorScope({kind:'npc',region,place,archetype,count:1}));
    }
    if(op==='lib-generate-npc-bulk'){
      const amount=Math.max(1,Math.min(20,Math.floor(Number(data.count)||5)));
      await this.runGenerator(generatorScope({kind:'npc',archetype:'habitante',count:amount}));
    }
    if(op==='lib-generate-npc-batch'){
      const maximum=id==='all'?Infinity:Math.max(1,Math.floor(Number(id)||1)),jobs=this.catalogRegions.flatMap(region=>npcCoverage(region,this.npcActors()).missing.filter(archetype=>!this.archetypeDone(region.id,archetype)).map(archetype=>({region,archetype}))).slice(0,maximum);
      await this.runGeneratorBatch(jobs);
    }
    if(op==='lib-gen-arch-done'){const cut=String(id).indexOf('|');const rid=String(id).slice(0,cut),arch=String(id).slice(cut+1);await this.markArchetypeDone(rid,arch,!this.archetypeDone(rid,arch));}
    if(op==='lib-monster-import')await this.importMonster(data.text);
    if(op==='lib-monster-enrich')await this.monsterEnrich(id,data);
    if(op==='lib-monster-stage')await runStage(this.state,this.game,id,data,{baixar:baixarArquivo,notify:text=>globalThis.ui?.notifications?.info?.(text)});
    if(op==='lib-item-import')await this.importItem(data.text);
    if(op==='lib-generate-monster'){
      const facets=Object.values(this.state.monsterFacets??{}).flat().filter(Boolean),archetype=facets.length?facets.join(', '):'ameaça';
      await this.runGenerator(generatorScope({kind:'monster',archetype,count:1}));
    }
    if(op==='lib-quest-filter')this.state.questStatus=QUEST_STATUSES.some(([status])=>status===id)?id:'all';
    if(op==='lib-quest-open')this.quests.open(id);
    if(op==='lib-quest-create')await this.quests.create();
    if(op==='lib-npc-open'){const actor=this.actorById(id);actor?.sheet?.render(true);}
    if(op==='lib-npc-buy'){
      const [actorId,...uuidParts]=String(id).split('|'),uuid=uuidParts.join('|');
      const {actor,flag}=this.openShop(actorId);
      const entry=flag.shop?.stock?.find(item=>item.uuid===uuid);if(!entry)throw Error('Item fora do estoque.');
      const buyer=this.game.user?.character;if(!buyer)throw Error('Escolha um personagem para seu usuário antes de comprar.');
      const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
      const compra=await purchaseItem(buyer,actor,entry,Math.max(1,Number(data.qty)||1),undefined,{haggleWon:Boolean(pechincha?.won)});
      this.anunciarCompra(compra);
    }
    if(op==='lib-npc-haggle')await this.haggle(id);
    // ── carrinho: junta várias linhas da MESMA visita antes de pagar ────────────
    if(op==='lib-cart-add'){
      const [actorId,...uuidParts]=String(id).split('|'),uuid=uuidParts.join('|');
      const {actor,flag}=this.openShop(actorId);
      if(!flag.shop?.stock?.some(item=>item.uuid===uuid))throw Error('Item fora do estoque.');
      const qty=Math.max(1,Math.floor(Number(data.qty)||1));
      const cart=this.cartFor(actor.id);
      const linha=cart.lines.find(item=>item.uuid===uuid);
      if(linha)linha.qty+=qty;else cart.lines.push({uuid,qty});
      this.state.cart=cart;
    }
    if(op==='lib-cart-remove'){
      const [actorId,...uuidParts]=String(id).split('|'),uuid=uuidParts.join('|');
      // só mexe no carrinho que está aberto: um botão de uma tela velha não zera o atual
      if(this.state.cart?.actorId===actorId)this.state.cart={actorId,lines:this.state.cart.lines.filter(item=>item.uuid!==uuid)};
    }
    if(op==='lib-cart-clear')this.state.cart={actorId:'',lines:[]};
    if(op==='lib-cart-buy'){
      const {actor,flag}=this.openShop(id);
      const cart=this.cartFor(actor.id);if(!cart.lines.length)throw Error('O carrinho está vazio.');
      const buyer=this.game.user?.character;if(!buyer)throw Error('Escolha um personagem para seu usuário antes de comprar.');
      const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
      const lines=cart.lines.map(linha=>{
        const entry=flag.shop?.stock?.find(item=>item.uuid===linha.uuid);
        if(!entry)throw Error('Uma das linhas saiu do estoque. Confira o carrinho.');
        return {entry,qty:linha.qty};
      });
      const compra=await purchaseCart(buyer,actor,lines,undefined,{haggleWon:Boolean(pechincha?.won)});
      this.state.cart={actorId:'',lines:[]};
      this.anunciarCarrinho(compra);
    }
    // ── venda: qualquer NPC compra do grupo, tenha ou não estoque próprio ───────
    if(op==='lib-npc-sell-open')this.state.sellActorId=this.state.sellActorId===id?'':id;
    if(op==='lib-npc-sell'){
      const [actorId,itemId]=String(id).split('|'),actor=this.actorById(actorId);
      if(!actor)throw Error('NPC não encontrado.');
      const flag=npcFlag(actor)??adoptNpcFlag(actor),shared=this.shared.npcs.includes(actor.uuid);
      if(!this.game.user?.isGM&&!this.npcOpenToPlayers(actor,flag)&&!shared)throw Error('Este NPC não está disponível.');
      const seller=this.game.user?.character;if(!seller)throw Error('Escolha um personagem para seu usuário antes de vender.');
      const item=Array.from(seller.items??[]).find(entry=>entry.id===itemId);if(!item)throw Error('Item não encontrado na ficha.');
      const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
      const venda=await sellItem(seller,actor,item,Math.max(1,Math.floor(Number(data.qty)||1)),{haggleWon:Boolean(pechincha?.won)});
      this.anunciarVenda(item,venda);
    }
    // atitude mudada ao vivo pelo mestre, sem abrir o editor inteiro do NPC
    if(op==='lib-npc-attitude'){
      this.assertGM();
      const actor=this.actorById(id);if(!actor)throw Error('NPC não encontrado.');
      const atitude=ATTITUDES[data.attitude]?data.attitude:DEFAULT_ATTITUDE;
      const flag=npcFlag(actor)??adoptNpcFlag(actor);
      await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,attitude:atitude}}});
    }
  }
  /** Dados do cartão de mesa de um NPC (só leitura). */
  npcTableCard(actor){
    const flag=npcFlag(actor)??adoptNpcFlag(actor),place=this.catalogPlaces.find(entry=>entry.id===flag.placeId),region=this.catalogRegions.find(entry=>entry.id===(flag.regionId||place?.regionId));
    return tableCardData(actor,flag,{place:place?.name??'',region:region?.name??'',roleLabel:NPC_ROLES[flag.role]??''});
  }
  /** Relatório de completude dos NPCs cadastrados (só leitura). */
  npcAuditReport(){this.assertGM();return auditNpcs(this.allNpcActors().filter(actor=>!actor.hasPlayerOwner),{links:this.npcLinks});}
  actorById(id){return Array.from(this.game.actors??[]).find(actor=>actor.id===id||actor.uuid===id);}
  get campaignFocus(){try{return normalizeCampaignFocus(this.game.settings?.get(MODULE_ID,CAMPAIGN_FOCUS_KEY));}catch{return normalizeCampaignFocus(null);}}
  campaignRegions(){return focusedRegions(this.catalogRegions,this.campaignFocus);}
  campaignPlaces(){return focusedPlaces(this.catalogPlaces,this.campaignFocus);}
  campaignLegacies(){return focusedLegacies(LEGACIES,this.campaignFocus);}
  allNpcActors(){return Array.from(this.game.actors??[]).filter(isGeneratedNpc);}
  npcActors(){return focusedNpcs(this.allNpcActors(),this.campaignFocus,{places:this.catalogPlaces,inferRegion:inferRegionId});}
  /** Atores 'npc' importados/gerados como monstro (flag quedaco.convertedFrom), pra aparecerem na aba Monstros junto do catálogo do livro. */
  customMonsterActors(){return Array.from(this.game.actors??[]).filter(actor=>actor.type==='npc'&&actor.getFlag?.(MODULE_ID,'convertedFrom'));}
  /** Legado, herança e classe lidos dos itens da própria ficha; a herança sozinha já revela o legado.
   *  Humani troca o nome da herança pela melancolia (M'bo / Kia), que é como a mesa fala. */
  npcLegacy(actor){
    const items=Array.from(actor?.items??[]);
    const legacy=items.find(item=>item.type==='legacy')?.name??'';
    const heritage=items.find(item=>item.type==='heritage')?.name??'';
    const klass=items.find(item=>item.type==='class')?.name??'';
    return {legacy:legacy||legacyOfHeritage(heritage)||'',heritage,melancolia:MELANCOLIA[heritage]??'',klass};
  }
  npcLegacyBadges(actor){
    const {legacy,heritage,melancolia}=this.npcLegacy(actor);
    const legado=tagChip('fa-dna','#8f7ad4',legacy||'sem legado');
    const heranca=tagChip('fa-seedling',heritage?'#4baf9b':'#8a8a8a',melancolia||heritage||'sem herança');
    return `${legado}${heranca}`;
  }
  npcClassBadge(actor){
    const item=Array.from(actor?.items??[]).find(entry=>entry.type==='class');
    const name=item?.name??'',style=CLASS_STYLE[name];if(!style)return '';
    const catalogImage=this.catalog?.items?.find(entry=>entry.type==='class'&&entry.name===name)?.img;
    const realImage=[item.img,catalogImage].map(safeImage).find(src=>!/^icons\/svg\/|mystery-man|item-bag|blank/i.test(src));
    if(!realImage)return '';
    const title=`Classe: ${name}`;
    return `<span class="sy-npc-class-icon" style="--sy-class:${e(style.color)}" title="${e(title)}" aria-label="${e(title)}"><img src="${e(realImage)}" alt="" loading="lazy"></span>`;
  }
  customMonsterEntries(){
    return this.customMonsterActors().map(actor=>{
      const sys=actor.system??{},nd=Number(sys.level?.value)||0,mv=sys.movement??{};
      const creatureType=CUSTOM_TYPE_LABEL[sys.creatureType]||'Monstro';
      const tier=CUSTOM_TIER_LABEL[sys.hierarchy]||'Simples';
      const roles=(Array.isArray(sys.archetype)?sys.archetype:[]).map(a=>CUSTOM_ARCHETYPE_LABEL[a]).filter(Boolean);
      const movement=['walk','swim','climb','burrow','flight'].filter(key=>mv[key]);
      const source=actor.getFlag(MODULE_ID,'convertedFrom');
      const sourceLabel=source==='dnd5e'?'Convertido de D&D 5e':'Monstro personalizado da mesa';
      return {id:`custom:${actor.uuid}`,name:actor.name,nd,creatureType,role:`${tier} · ${roles.length?roles.join(', '):'Bruto'}`,page:null,movement:movement.length?movement:['walk'],summary:sourceLabel,custom:true,actorUuid:actor.uuid,sourceLabel,monster:actor.getFlag?.(MODULE_ID,'monster')??actor.flags?.[MODULE_ID]?.monster??{}};
    });
  }
  customMonsterAudit(){return this.customMonsterEntries().map(entry=>{const actor=this.actorById(entry.actorUuid);return {...entry,matches:actor?[{name:actor.name,type:actor.type,img:actor.img,uuid:actor.uuid,source:'Mundo'}]:[],candidates:[],status:'found'};});}
  /** Livro + monstros importados/personalizados, pra filtros, dossiês regionais e a grade da aba Monstros. */
  monsterCatalog(){return [...MONSTERS,...this.customMonsterEntries()];}
  generatorMacro(){const name=generatorMacroName(this.game.settings),macro=this.game.macros?.getName?.(name);if(!macro)globalThis.ui?.notifications?.warn?.(`Macro '${name}' não encontrada. Configure o nome em Configurações do Módulo → QUEDAÇO.`);return macro??null;}
  async runGenerator(scope){const macro=this.generatorMacro();if(!macro)return false;await macro.execute({quedaco:scope});return true;}
  async runGeneratorBatch(jobs=[]){
    if(!jobs.length){globalThis.ui?.notifications?.info?.('A cobertura regional já está completa.');return 0;}
    const macro=this.generatorMacro();if(!macro)return 0;
    for(let index=0;index<jobs.length;index++){const job=jobs[index];globalThis.ui?.notifications?.info?.(`QUEDAÇO · gerando ${index+1} de ${jobs.length}: ${job.archetype} de ${job.region.name}.`);await macro.execute({quedaco:generatorScope({kind:'npc',region:job.region,place:job.place,archetype:job.archetype,count:1})});}
    globalThis.ui?.notifications?.info?.(`QUEDAÇO · ${jobs.length} NPC(s) enviado(s) para geração.`);return jobs.length;
  }
  async saveNpc(actorId,data){
    this.assertGM();const actor=this.actorById(actorId);if(!actor)throw Error('NPC não encontrado.');
    const current=npcFlag(actor)??adoptNpcFlag(actor),role=NPC_ROLES[data.role]?data.role:current.role;
    const placeId=this.catalogPlaces.some(place=>place.id===data.placeId)?data.placeId:'',place=this.catalogPlaces.find(entry=>entry.id===placeId),regionId=place?.regionId??(this.catalogRegions.some(region=>region.id===data.regionId)?data.regionId:'');
    const guildUuid=this.guildActors().some(guild=>guild.uuid===data.guildUuid)?String(data.guildUuid):'';
    const sceneId=data.scene!==undefined?(this.game.scenes?.get?.(String(data.scene))?String(data.scene):''):(current.sceneId??'');
    const requestedOrganization=data.organizationId??current.organizationId;
    const organizationId=this.catalogOrganizations.some(org=>org.id===requestedOrganization)?requestedOrganization:'';
    const dialogue=(data.dialogue===undefined&&data.dialogueEnabled===undefined)?current.dialogue:{...(current.dialogue??{}),...(data.dialogue===undefined?{}:{lines:parseDialogueText(data.dialogue)}),...(data.dialogueEnabled===undefined?{}:{enabled:Boolean(data.dialogueEnabled)})};
    const next={...current,...(dialogue===undefined?{}:{dialogue}),role,regionId,placeId,sceneId,organizationId,guildUuid,guild:String(data.guild??'').trim(),note:String(data.note??''),dragon:data.dragon===undefined?Boolean(current.dragon):Boolean(data.dragon),militar:data.militar===undefined?Boolean(current.militar):Boolean(data.militar),forge:{...current.forge,enabled:Boolean(data.forgeEnabled),markup:Math.max(.1,Number(data.forgeMarkup)||1)},shop:{...current.shop,markup:Math.max(.1,Number(data.markup)||1),note:String(data.shopNote??''),attitude:ATTITUDES[data.attitude]?data.attitude:(current.shop?.attitude??DEFAULT_ATTITUDE),attitudeOverride:String(data.attitudeOverride??'').trim()===''?null:Number(data.attitudeOverride)/100}};
    const update={[`flags.${MODULE_ID}.npc`]:next};if(next.tokenVisible)update.ownership={...(actor.ownership??{}),default:Math.max(1,Number(actor.ownership?.default)||0)};
    const nome=String(data.name??'').trim();if(nome&&nome!==actor.name){update.name=nome;update['prototypeToken.name']=nome;}
    delete next.active;await actor.update(update);this.state.npcActor=actor.id;this.state.npcSaved=actor.id;this.state.npcEditRole=null;this.state.npcEditRegion=null;this.state.npcEditPlace=null;ui.notifications.info('NPC atualizado.');
  }
  /** Avisa na tela o que entrou no preço — o desconto é automático, mas nunca silencioso. */
  anunciarCompra(compra){
    const conta=compra?.quote;if(!conta)return;
    const pct=v=>`${v>0?'+':''}${Math.round(v*100)}%`;
    const partes=conta.linhas.filter(l=>l.percent).map(l=>`${l.label} ${pct(l.percent)}`);
    const base=conta.unitBase!==conta.unit?`${currency(conta.unitBase)} → ${currency(conta.unit)}`:currency(conta.unit);
    const brittle=conta.brittle?' · o item veio QUEBRADIÇO':'';
    globalThis.ui?.notifications?.info?.(`${base}${partes.length?` (${partes.join(', ')})`:''}${brittle}`);
    if(conta.ignoradas?.length)globalThis.ui?.notifications?.warn?.(`Não entrou: ${conta.ignoradas.map(c=>c.label).join(', ')} — depende de pechinchar antes.`);
  }
  /** Um teste por cena de compra, como o livro descreve: CAR contra a Proteção de CAR
   *  do vendedor. Vale enquanto o grupo estiver naquela loja. */
  async haggle(actorId){
    const mercador=this.actorById(actorId);if(!mercador)throw Error('Mercador não encontrado.');
    const buyer=this.game.user?.character;if(!buyer)throw Error('Escolha um personagem para seu usuário antes de pechinchar.');
    const conds=buyerConditions(buyer).filter(cond=>cond.roll);
    if(!conds.length)throw Error('Esta personagem não tem nenhuma condição de pechincha na ficha.');
    const vantagem=conds.some(cond=>cond.advantage);
    const car=Number(buyer.system?.abilities?.cha?.value)||0;
    const alvo=Number(mercador.system?.abilities?.cha?.protection?.bonus)||10+(Number(mercador.system?.abilities?.cha?.value)||0);
    const formula=vantagem?'2d20kh + @car':'1d20 + @car';
    const rolagem=await new Roll(formula,{car}).evaluate();
    await rolagem.toMessage({speaker:{alias:buyer.name},flavor:`Pechincha com ${mercador.name} — CAR contra Proteção de CAR (${alvo})${vantagem?' · com vantagem':''}`});
    const won=rolagem.total>=alvo;
    this.state.haggle={actorId:mercador.id,won,total:rolagem.total,alvo};
    globalThis.ui?.notifications?.[won?'info':'warn']?.(won
      ?`Pechincha aceita (${rolagem.total} contra ${alvo}). O desconto vale nesta loja.`
      :`Pechincha recusada (${rolagem.total} contra ${alvo}). Preço de tabela.`);
  }
  /** Ajuste fino de uma linha do estoque: quantidade atual, capacidade e preço.
   *  `qty` null continua significando estoque sem limite. */
  async adjustStock(actorId,uuid,change={}){
    this.assertGM();const actor=this.actorById(actorId);if(!actor)throw Error('NPC não encontrado.');
    const flag=npcFlag(actor)??adoptNpcFlag(actor);
    const stock=Array.from(flag.shop?.stock??[]);
    const index=stock.findIndex(item=>item.uuid===uuid);if(index<0)return;
    const linha={...stock[index]};
    if(change.delta!=null&&linha.qty!=null)linha.qty=Math.max(0,Number(linha.qty)+Number(change.delta));
    if(change.qty!==undefined)linha.qty=change.qty===null||change.qty===''?null:Math.max(0,Math.floor(Number(change.qty)||0));
    if(change.qtyMax!==undefined)linha.qtyMax=change.qtyMax===null||change.qtyMax===''?null:Math.max(0,Math.floor(Number(change.qtyMax)||0));
    if(change.price!==undefined)linha.price=change.price===null||change.price===''?null:Math.max(0,Math.floor(Number(change.price)||0));
    if(change.refill&&linha.qtyMax!=null)linha.qty=linha.qtyMax;
    // encheu acima da capacidade? a capacidade acompanha, senão "faltam" fica negativo
    if(linha.qty!=null&&linha.qtyMax!=null&&linha.qty>linha.qtyMax)linha.qtyMax=linha.qty;
    stock[index]=linha;
    await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,stock}}});
  }
  /** Enche a loja com o que faz sentido no lugar onde o mercador está,
   *  sem apagar o que o mestre já tinha posto à mão. */
  async stockByLocality(actorId,{silencioso=false}={}){
    this.assertGM();const actor=this.actorById(actorId);if(!actor)throw Error('NPC não encontrado.');
    const flag=npcFlag(actor)??adoptNpcFlag(actor);
    if(flag.role!=='merchant')throw Error(`${actor.name} não é mercador — troque o papel antes.`);
    const place=this.catalogPlaces.find(p=>p.id===flag.placeId);
    const markup=Number(flag.shop?.markup)||1.15;
    const sugerido=localityStock(place??{kind:'selvagem'},this.catalog?.items??[],{markup});
    if(!sugerido.length)throw Error('Nenhum item de compêndio compatível. Carregue os compêndios de itens primeiro.');
    const atual=Array.from(flag.shop?.stock??[]);
    const tem=new Set(atual.map(item=>item.uuid));
    // vendinha pequena tem pouco de cada coisa; capacidade sai do próprio porte do lugar
    const capacidade=place?(/capital/i.test(String(place.kind))?6:3):2;
    const novos=sugerido.filter(item=>!tem.has(item.uuid)).map(item=>({...item,qty:capacidade,qtyMax:capacidade}));
    if(!novos.length){if(!silencioso)globalThis.ui?.notifications?.info?.(`${actor.name} já tem tudo que a localidade sugere.`);return 0;}
    await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,stock:[...atual,...novos]}}});
    if(!silencioso)globalThis.ui?.notifications?.info?.(`${novos.length} item(ns) acrescentados à loja de ${actor.name}.`);
    return novos.length;
  }
  /** Repõe a loja inteira até a capacidade de cada linha. */
  async refillShop(actorId){
    this.assertGM();const actor=this.actorById(actorId);if(!actor)throw Error('NPC não encontrado.');
    const flag=npcFlag(actor)??adoptNpcFlag(actor);
    const stock=Array.from(flag.shop?.stock??[]).map(item=>item.qtyMax!=null?{...item,qty:item.qtyMax}:item);
    await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,stock}}});
    globalThis.ui?.notifications?.info?.(`Estoque de ${actor.name} reposto.`);
  }
  async updateStock(actorId,change){
    this.assertGM();const actor=this.actorById(actorId);if(!actor)throw Error('NPC não encontrado.');const flag=npcFlag(actor)??adoptNpcFlag(actor);
    const stock=Array.from(flag.shop?.stock??[]);
    if(change.remove){const index=stock.findIndex(item=>item.uuid===change.remove);if(index>=0)stock.splice(index,1);}
    else if(change.uuid&&String(change.uuid).startsWith('Compendium.')&&!stock.some(item=>item.uuid===change.uuid))stock.push({uuid:change.uuid,price:change.price==null?null:Math.max(0,Math.floor(change.price)),qty:change.qty==null?null:Math.max(0,Math.floor(change.qty)),qtyMax:change.qty==null?null:Math.max(0,Math.floor(change.qty)),note:String(change.note??'')});
    await actor.update({[`flags.${MODULE_ID}.npc`]:{...flag,shop:{...flag.shop,stock}}});
  }
  async createTableItem(actorId,data){
    this.assertGM();const collection=String(this.game.settings.get(MODULE_ID,ITEM_COMPENDIUM_KEY)||'');if(!collection)throw Error('Configure o compêndio de itens do QUEDAÇO nas Configurações do Módulo.');
    const pack=this.game.packs?.get?.(collection)??Array.from(this.game.packs??[]).find(item=>item.collection===collection);if(!pack||pack.documentName!=='Item')throw Error('O compêndio configurado não é um compêndio de Item acessível.');
    const name=String(data.name??'').trim(),book=BOOK_ITEMS.find(item=>nameKey(item.name)===nameKey(name));
    const price=Math.max(0,Math.floor(data.price===''||data.price==null?Number(book?.price)||0:Number(data.price)||0)),capacity=Math.max(0,data.volume===''||data.volume==null?Number(book?.volume)||0:Number(data.volume)||0);if(!name)throw Error('Informe o nome do item.');
    const document=await Item.create({name,type:itemTypeForCategory(data.category),img:itemFallback({category:data.category}),system:{price,quantity:1,capacity}},{pack:collection});
    if(!document?.uuid)throw Error('O Foundry não criou o item no compêndio.');
    await this.updateStock(actorId,{uuid:document.uuid,price:null,qty:null,note:''});return document;
  }
  async createTypicalMerchant(targetId){
    this.assertGM();const itinerant=String(targetId).startsWith('region:'),id=itinerant?String(targetId).slice(7):targetId,place=itinerant?null:this.catalogPlaces.find(entry=>entry.id===id),region=this.catalogRegions.find(entry=>entry.id===(place?.regionId??id));
    if(!region||(!itinerant&&!place))throw Error('Localidade inválida para o mercador.');
    const stock=localityStock(place??{kind:'selvagem'},this.catalog?.items??[],{markup:itinerant?1.25:1.15});if(!stock.length)throw Error('Nenhum item de compêndio compatível foi encontrado. Carregue os compêndios de itens primeiro.');
    const name=itinerant?`Mercador itinerante de ${region.name}`:`Mercador de ${place.name}`,flag={role:'merchant',regionId:region.id,placeId:place?.id??'',note:itinerant?'Viaja pela região.':'Estoque sugerido pela localidade.',shop:{markup:itinerant?1.25:1.15,note:'Estoque inicial sugerido pelo QUEDAÇO; revise antes de liberar.',stock}};
    const actor=await Actor.create({name,type:'character',img:this.image('npc',name,'','icons/svg/mystery-man.svg').src,flags:{[MODULE_ID]:{npc:flag}},prototypeToken:{actorLink:true}});if(actor)this.state.npcActor=actor.id;return actor;
  }
  /** Monstros completos, etapas 0 e 1 (docs/plano-monstros.md). Nada é gravado em "plan" e "snapshot". */
  async monsterEnrich(step,data={}){
    this.assertGM();
    const say=text=>globalThis.ui?.notifications?.info?.(text);
    if(String(step).startsWith('size-'))return this.monsterEnrichSize(String(step).slice(5),data);
    if(step==='snapshot'){const data=exportSnapshots(this.game);baixarArquivo(JSON.stringify(data,null,1),'application/json',`quedaco-monstros-snapshot-${data.createdAt.slice(0,10)}.json`);say(`Snapshot de ${data.count} monstro(s) salvo no seu computador.`);return;}
    if(step==='tag'){const n=await tagAllMonsters(this.game);this.state.enrich={...(this.state.enrich??{}),message:`${n} ficha(s) marcadas (as outras já estavam).`};say(this.state.enrich.message);return;}
    if(step==='plan'){const rows=await planHierarchy(this.game);this.state.enrich={rows,summary:summarize(rows),message:''};say(`Ensaio: ${this.state.enrich.summary.faltando} ficha(s) sem item de hierarquia. Nada foi alterado.`);return;}
    if(step==='list'){const rows=this.state.enrich?.rows;if(!rows?.length)throw Error('Faça o ensaio antes.');baixarArquivo(rowsToCsv(rows),'text/csv','quedaco-ensaio-hierarquia.csv');return;}
    if(step==='apply'||step==='pilot'||String(step).startsWith('one:')){
      const rows=this.state.enrich?.rows;if(!rows?.length)throw Error('Faça o ensaio antes de aplicar.');
      const opts=step==='pilot'?{limit:PILOT_SIZE}:step==='apply'?{}:{only:[String(step).slice(4)]};
      const result=await applyHierarchyBatch(this.game,rows,opts);const ok=result.filter(r=>r.status==='aplicado').length,bad=result.filter(r=>r.status==='falhou');
      const fresh=await planHierarchy(this.game);
      this.state.enrich={rows:fresh,summary:summarize(fresh),message:`${ok} ficha(s) corrigidas, ${bad.length} com erro${bad.length?`: ${bad.slice(0,5).map(r=>`${r.name} (${r.error})`).join('; ')}`:''}. Abra as fichas e confira antes de seguir.`};say(this.state.enrich.message);return;}
    if(step==='undo'){let n=0;for(const actor of Array.from(this.game.actors).filter(isMonsterActor))if(actor.flags?.quedaco?.[ENRICH_FLAG]?.steps?.hierarchy?.status==='feito'){try{await undoHierarchy(this.game,actor);n++;}catch(error){console.warn('QUEDAÇO · desfazer hierarquia',actor.name,error);}}this.state.enrich={rows:[],summary:null,message:`${n} ficha(s) restauradas.`};say(this.state.enrich.message);return;}
    throw Error('Passo desconhecido.');
  }
  /** Etapa 2 — tamanho e token (docs/plano-monstros.md). */
  async monsterEnrichSize(step,data={}){
    const say=text=>globalThis.ui?.notifications?.info?.(text),st=this.state.enrichSize??={};
    if(step==='plan'){
      const sources=data.text?.trim()?await resolveSources(this.game,data):st.sources??await resolveSources(this.game);
      st.sources=sources;st.rows=planSize(this.game,sources);st.summary=summarizeSize(st.rows);st.message='';say(`Ensaio de tamanho: ${st.summary.faltando} ficha(s) para ajustar. Nada foi alterado.`);return;}
    if(step==='list'){if(!st.rows?.length)throw Error('Faça o ensaio antes.');baixarArquivo(sizeRowsToCsv(st.rows),'text/csv','quedaco-ensaio-tamanho.csv');return;}
    if(step==='pilot'||step==='apply'||step.startsWith('one:')){
      if(!st.rows?.length)throw Error('Faça o ensaio antes de aplicar.');
      const opts=step==='pilot'?{limit:PILOT_SIZE}:step==='apply'?{}:{only:[step.slice(4)]};
      const result=await applySizeBatch(this.game,st.rows,opts),ok=result.filter(r=>r.status==='aplicado').length,bad=result.filter(r=>r.status==='falhou');
      st.rows=planSize(this.game,st.sources);st.summary=summarizeSize(st.rows);
      st.message=`${ok} ficha(s) ajustadas, ${bad.length} com erro${bad.length?`: ${bad.slice(0,5).map(r=>`${r.name} (${r.error})`).join('; ')}`:''}. Abra as fichas e confira antes de seguir.`;say(st.message);return;}
    if(step==='undo'){let n=0;for(const actor of Array.from(this.game.actors).filter(isMonsterActor))if(actor.flags?.quedaco?.[ENRICH_FLAG]?.steps?.size?.status==='feito'){try{await undoSize(this.game,actor);n++;}catch(error){console.warn('QUEDAÇO · desfazer tamanho',actor.name,error);}}st.rows=[];st.summary=null;st.message=`${n} ficha(s) restauradas.`;say(st.message);return;}
    throw Error('Passo desconhecido.');
  }
  async importMonster(input){
    this.assertGM();
    const mobs=normalizeMonsterList(input);
    if(!mobs.length)throw Error('Não reconheci o bloco. Cole o JSON do 5e.tools / Open5e (um objeto ou a lista [ ... ] inteira) ou o texto do statblock.');
    if(mobs.length===1){
      const mob=mobs[0];
      if(!Object.keys(mob.abilities||{}).length&&!mob.cr&&!mob.ac)throw Error(`Li o nome "${mob.name}" mas não achei atributos, CR nem CA. Confira se o JSON está completo (sem faltar o "]" ou "}" no fim).`);
      let source=toSkyfallNpc(mob);source.flags.quedaco[ENRICH_FLAG]=newActorTag();const token={actorLink:true,texture:importedTokenTexture(source)};
      source=await attachCreatureRoleItems(this.game,source); // T24: Itens de hierarquia/arquétipo do compêndio, quando existirem
      const actor=await Actor.create({...source,prototypeToken:token});
      if(!actor?.id)throw Error('O Foundry não criou a ficha.');
      globalThis.ui?.notifications?.info?.(`"${actor.name}" criado como ND ${source.system.level.value}. Revise PV, RD e ataques na ficha.`);
      return 1;
    }
    // lote: pasta própria, pula nomes já existentes, cria em blocos
    const FolderCls=globalThis.Folder;
    let folder=Array.from(this.game.folders??[]).find(entry=>entry.type==='Actor'&&entry.name==='Monstros convertidos (D&D 5e)');
    if(!folder&&FolderCls)folder=await FolderCls.create({name:'Monstros convertidos (D&D 5e)',type:'Actor'});
    const existentes=new Set(Array.from(this.game.actors??[]).map(actor=>nameKey(actor.name)));
    const fontes=[];
    for(const mob of mobs){
      if(!Object.keys(mob.abilities||{}).length&&!mob.cr&&!mob.ac)continue;
      if(existentes.has(nameKey(mob.name)))continue;
      existentes.add(nameKey(mob.name));
      let source=toSkyfallNpc(mob);source.flags.quedaco[ENRICH_FLAG]=newActorTag();if(folder?.id)source.folder=folder.id;
      source=await attachCreatureRoleItems(this.game,source); // T24: idem, no lote
      source.prototypeToken={texture:importedTokenTexture(source)};
      fontes.push(source);
    }
    if(!fontes.length){globalThis.ui?.notifications?.info?.('Nenhum monstro novo — todos já existem na mesa.');return 0;}
    let feitos=0;const bloco=25;
    for(let i=0;i<fontes.length;i+=bloco){
      try{const docs=await Actor.createDocuments(fontes.slice(i,i+bloco));feitos+=docs.length;}
      catch(error){console.error('QUEDAÇO · importar monstros bloco',i,error);}
      globalThis.ui?.notifications?.info?.(`Monstros: ${Math.min(i+bloco,fontes.length)}/${fontes.length}…`);
    }
    globalThis.ui?.notifications?.info?.(`${feitos} monstro(s) criados em "Monstros convertidos (D&D 5e)". Revise PV, RD e ataques.`);
    return feitos;
  }
  async importItem(input){
    this.assertGM();
    const entries=normalizeItemList(input);
    if(!entries.length)throw Error('Não reconheci o item. Cole o JSON de um item (um objeto ou a lista [ ... ] inteira) do 5e.tools / Open5e.');
    const FolderCls=globalThis.Folder;
    let folder=Array.from(this.game.folders??[]).find(entry=>entry.type==='Item'&&entry.name==='Itens convertidos (D&D 5e)');
    if(!folder&&FolderCls)folder=await FolderCls.create({name:'Itens convertidos (D&D 5e)',type:'Item'});
    const existentes=new Set(Array.from(this.game.items??[]).map(item=>nameKey(item.name)));
    const fontes=[];
    for(const entry of entries){
      if(existentes.has(nameKey(entry.name)))continue;
      existentes.add(nameKey(entry.name));
      const source=toSkyfallItemSource(entry,itemTypeForCategory);if(folder?.id)source.folder=folder.id;
      fontes.push(source);
    }
    if(!fontes.length){globalThis.ui?.notifications?.info?.('Nenhum item novo — todos já existem no Mundo.');return 0;}
    const docs=await Item.createDocuments(fontes);
    globalThis.ui?.notifications?.info?.(`${docs.length} item(ns) criados em "Itens convertidos (D&D 5e)". Preço, capacidade e descritores são estimativas — o texto original do 5e ficou salvo nas flags do item para você revisar e arrastar pro compêndio.`);
    return docs.length;
  }
  async addNpcLink(actorId,data){
    this.assertGM();const actor=this.actorById(actorId),target=String(data.target||data.text&&`txt:${data.text}`||'');if(!actor||!target)throw Error('Escolha ou informe o outro NPC.');
    if(!npcFlag(actor))await actor.update({[`flags.${MODULE_ID}.npc`]:adoptNpcFlag(actor)});
    const links=normalizeNpcLinks([...this.npcLinks,{from:actor.uuid,to:target,type:data.type,note:data.note}]);await this.game.settings.set(MODULE_ID,NPC_LINKS_KEY,links);
  }
  async removeNpcLink(index){this.assertGM();const links=this.npcLinks;if(Number.isInteger(index)&&index>=0&&index<links.length){links.splice(index,1);await this.game.settings.set(MODULE_ID,NPC_LINKS_KEY,links);}}
  forgeBuyer(){return this.game.user?.character||this.game.canvas?.tokens?.controlled?.[0]?.actor||null;}
  forgeBase(){const buyer=this.forgeBuyer();return Array.from(buyer?.items??[]).find(item=>item.uuid===this.forgeBuilder.baseUuid||item.id===this.forgeBuilder.baseUuid)??null;}
  forgeMaterial(){return BOOK_ITEMS.find(item=>item.id===this.forgeBuilder.materialId&&item.category==='Materiais especiais'&&item.price===300)??null;}
  async setForgeBase(uuid,smithId=''){
    const buyer=this.forgeBuyer();if(!buyer?.isOwner)throw Error('Escolha um personagem próprio para usar a forja.');const item=await fromUuid(uuid);if(!item||!(item.parent===buyer||Array.from(buyer.items??[]).some(entry=>entry.id===item.id)))throw Error('Arraste um equipamento do seu próprio personagem.');if(!['weapon','armor','clothing'].includes(item.type))throw Error('A forja aceita arma, armadura ou vestimenta.');this.forgeBuilder={smithId,baseUuid:item.uuid??item.id,materialId:'',sigils:[],tab:this.forgeBuilder.tab??'prefixo'};
  }
  async executeForge(smithId){
    const smith=this.actorById(smithId),flag=npcFlag(smith)??adoptNpcFlag(smith),buyer=this.forgeBuyer(),base=this.forgeBase();if(!smith||npcVisibility({...flag,shared:this.shared.npcs.includes(smith.uuid),gm:this.game.user?.isGM})!=='forge')throw Error('Esta forja não está disponível.');
    const Dialog=foundry.applications.api.DialogV2,consume=await Dialog.wait({window:{title:'Finalizar item na forja'},content:`<p>O que fazer com o equipamento original <strong>${e(base?.name)}</strong>?</p>`,buttons:[{action:'keep',label:'Manter original',callback:()=>false},{action:'consume',label:'Consumir original',callback:()=>true},{action:'cancel',label:'Cancelar',callback:()=>null}]});if(consume===null||consume===undefined)return;
    const result=await purchaseForgedItem({buyer,base,material:this.forgeMaterial(),sigils:this.forgeBuilder.sigils,markup:flag.forge?.markup??1,consumeOriginal:consume});this.forgeBuilder={smithId:'',baseUuid:'',materialId:'',sigils:[],tab:'prefixo'};ui.notifications.info(`Item forjado por ${currency(result.quote.total)}.`);
  }
  renderForge(smith){
    const flag=npcFlag(smith)??adoptNpcFlag(smith),buyer=this.forgeBuyer(),base=this.forgeBase(),kind=equipmentKind(base),material=this.forgeMaterial(),markup=flag.forge?.markup??1,chosen=this.forgeBuilder.sigils,tab=this.forgeBuilder.tab==='sufixo'?'sufixo':'prefixo';
    const available=base?SIGILS.filter(sigil=>sigilCompatible(base,sigil)&&String(sigil.slot).toLowerCase()===tab&&!chosen.some(item=>item.id===sigil.id)).map(sigil=>({sigil,match:findMatches(sigil,this.catalog?.items??[],['sigil','seal'])[0]})).filter(row=>row.match):[];
    let quote=null,error='';try{if(base)quote=forgeQuote(base,material,chosen,markup);}catch(reason){error=reason.message;}const fragments=forgeFragments(chosen,buyer?.system?.fragments?.max??0),balance=walletTotal(buyer?.system?.currency??{}),affordable=Boolean(quote&&!quote.unknown&&balance>=quote.total&&!error),preview=magicNamePreview(base,chosen);
    const slots=['prefixo','sufixo'].map(slot=>{const entries=chosen.filter(sigil=>String(sigil.slot).toLowerCase()===slot);return `<section class="sy-forge-slot-group"><h5>${slot==='prefixo'?'Prefixos':'Sufixos'} ${entries.length}/2</h5><div class="sy-forge-slots">${[0,1].map(position=>{const sigil=entries[position],index=sigil?chosen.indexOf(sigil):-1;return sigil?`<article class="sy-forge-slot is-filled"><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<p>${e(sigil.summary)}</p>`:''}<div>${button('forge-imbue',String(index),sigil.infused?'✓ Imbuído':'Imbuir')}${button('forge-remove',String(index),'×')}</div></article>`:`<article class="sy-forge-slot is-empty"><b>+</b><small>${slot}</small></article>`;}).join('')}</div></section>`;}).join('');
    const costs=quote?`<div class="sy-forge-cost ${affordable?'is-affordable':'is-unaffordable'}"><span>Saldo: ${currency(balance)}</span><strong>Total: ${currency(quote.total)}</strong></div><details><summary>Ver quebra do custo</summary><pre class="sy-mod-sheet">${e(quote.lines.map(line=>`${line.label}: ${line.cost==null?'a conferir':currency(line.cost)}`).join('\n'))}\nMargem do ferreiro: × ${quote.markup}</pre></details>`:'';
    return `<section class="sy-forge" data-forge-smith="${e(smith.id)}"><h4><i class="fa-solid fa-hammer"></i> Forja de ${e(smith.name)}</h4>${buyer?`<div class="sy-forge-bench"><div class="sy-forge-inventory"><span>Seu equipamento</span>${Array.from(buyer.items??[]).filter(item=>['weapon','armor','clothing'].includes(item.type)&&item.name!=='Ataque desarmado'&&item.system?.natural!==true).map(item=>`<button data-op="lib-forge-base" data-id="${e(smith.id)}|${e(item.uuid)}" class="sy-forge-inv-item ${base&&(base.uuid===item.uuid||base.id===item.id)?'is-active':''}">${avatarThumb(item.img)}<span>${e(item.name)}</span></button>`).join('')||'<small>Nenhuma arma, armadura ou vestimenta na ficha.</small>'}</div><div class="sy-forge-base"><span>Item base ${base?button('forge-clear','','× remover'):''}</span><div class="sy-forge-drop" data-forge-drop="${e(smith.id)}">${base?`${avatarThumb(base.img)}<strong>${e(base.name)}</strong><small>${e(kind)} · escolha ou arraste outro</small>`:'<b>+</b><small>Escolha ao lado ou arraste uma arma, armadura ou vestimenta</small>'}</div></div><div class="sy-forge-rack">${slots}</div></div>`:'<p class="sy-alert">Associe um personagem ao seu usuário (ou selecione um token na cena) para usar a forja.</p>'}${base?`<h3 class="sy-magic-name">${e(preview)}</h3><label>Material especial opcional<select name="forgeMaterial"><option value="">Sem material</option>${BOOK_ITEMS.filter(item=>item.category==='Materiais especiais'&&item.price===300).map(item=>`<option value="${item.id}" ${material?.id===item.id?'selected':''}>${e(item.name)} · +${currency(300)}</option>`).join('')}</select></label><div class="sy-library-tabs sy-forge-tabs">${button('forge-tab','prefixo',`Prefixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='prefixo').length}/2`,tab==='prefixo'?'is-active':'')}${button('forge-tab','sufixo',`Sufixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='sufixo').length}/2`,tab==='sufixo'?'is-active':'')}</div><div class="sy-mod-sigils">${available.map(({sigil})=>`<article><span><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<em>${e(sigil.summary)}</em>`:''}</span>${button('forge-add',sigil.id,'Adicionar')}</article>`).join('')||'<small>Nenhum sigilo disponível nesta aba.</small>'}</div>${costs}<p class="sy-fragments ${fragments.overload?'is-overload':''}">Fragmentos Arcanos: usa ${fragments.used} / limite ${fragments.max}${fragments.overload?` · vai sobrecarregar: ${fragments.overload}d6 de dano ao equipar`:''}</p>${error?`<p class="sy-alert">${e(error)}</p>`:''}${quote?.unknown?'<p class="sy-alert">Há um custo de imbuência a conferir com o mestre.</p>':''}<button class="sy-primary sy-forge-submit" data-op="lib-forge-pay" data-id="${e(smith.id)}" ${affordable?'':'disabled'}>Forjar por ${quote?currency(quote.total):'—'}</button>${button('forge-clear','','Limpar bancada')}`:''}</section>`;
  }
  modBases(){return BOOK_ITEMS.filter(item=>item.name!=='Ataque desarmado'&&!item.referenceOnly&&(item.category.startsWith('Armas')||item.category==='Armaduras e escudos'||item.category==='Vestimentas'));}
  modBase(){return this.modBases().find(item=>item.id===this.modBuilder.baseId)??null;}
  modMaterial(){return BOOK_ITEMS.find(item=>item.id===this.modBuilder.materialId&&item.category==='Materiais especiais'&&item.price===300)??null;}
  modEquipment(){const base=this.modBase();if(!base)return '';if(base.category.startsWith('Armas'))return 'Arma';if(base.name.startsWith('Escudo'))return 'Escudo';if(base.category==='Armaduras e escudos')return 'Armadura';if(base.category==='Vestimentas')return 'Vestimenta';return '';}
  modSheet(){return modifiedItemSheet(this.modBase(),this.modMaterial(),this.modBuilder.sigils);}
  vendorBadge(actor){return vendorPanel.vendorBadge(this,actor);}
  get showStoredTools(){try{return this.game.settings?.get(MODULE_ID,STORED_TOOLS_KEY)===true;}catch{return false;}}
  get itemDetails(){try{return this.game.settings?.get(MODULE_ID,ITEM_DETAILS_KEY)===true;}catch{return false;}}
  /** Ferramentas de manutenção que saíram da tela (T29): só aparecem depois do ⋯ da barra.
   *  Reindexar imagens e o foco da campanha não têm outro botão — por isso ficam guardados, não apagados. */
  storedToolsStrip(){
    if(!this.game.user?.isGM||!this.showStoredTools)return '';
    const focus=this.campaignFocus,region=this.catalogRegions.find(entry=>entry.id===focus.regionId)?.name??focus.regionId;
    const foco=focus.enabled?button('campaign-focus','off',`Foco em ${region}: ligado · mostrar tudo`):button('campaign-focus','on',`Foco desligado · retomar ${region}`);
    return `<div class="sy-stored-tools" role="group" aria-label="Ferramentas guardadas"><span>Guardado</span>${button('images-reindex','','Reindexar imagens')}${foco}</div>`;
  }
  /** Liga/desliga que abre todos os cartões de item de uma vez. */
  itemDetailsSwitch(){
    const on=this.itemDetails;
    return `<button class="sy-switch ${on?'is-on':''}" data-op="lib-items-details" role="switch" aria-checked="${on}" title="Mostrar ou esconder os detalhes de todos os itens"><span class="sy-switch-track" aria-hidden="true"><i></i></span>Detalhes dos itens</button>`;
  }
  render(area,readonly=false){
    if(!readonly)this.assertGM();
    else if(area!=='quests'&&!this.shared.areas.includes(area))return `<main class="sy-library"><small>CONSULTA DA CAMPANHA</small><h2>${area}</h2><p class="sy-library-deferred">O mestre ainda não liberou este conteúdo.</p></main>`;
    const titles={npcs:'NPCs',guilds:'Guildas e Hansas',map:'Mapa',monsters:'Monstros',items:'Itens',imbue:'Imbuir',quests:'Quests'};
    const body=area==='npcs'?this.renderNpcs(readonly):area==='guilds'?this.renderGuilds(readonly):area==='map'?this.renderMap(readonly):area==='monsters'?this.renderMonsters(readonly):area==='imbue'?this.renderImbue(readonly):area==='quests'?this.renderQuests(readonly):this.renderItems(readonly);
    // T29: o painel é só da Mestra — a tela começa no título e vai direto ao conteúdo.
    return `<main class="sy-library">${readonly?'<small>LIBERADO PELO MESTRE</small>':''}<h2>${titles[area]}</h2>${body}</main>`;
  }
  renderQuests(readonly=false){
    if(!this.quests.available)return `<p class="sy-library-deferred"><strong>Forien's Quest Log não está disponível.</strong><br>Ative o módulo nesta mesa e abra novamente o QUEDAÇO.</p>`;
    if(readonly&&this.quests.hiddenFromPlayers)return `<p class="sy-library-deferred">A área de Quests está disponível, mas o Forien's Quest Log está configurado para ocultar suas quests dos jogadores.</p>`;
    const all=this.quests.quests(),counts=questCounts(all);
    const allowedStatuses=readonly&&counts.inactive===0?QUEST_STATUSES.filter(([status])=>status!=='inactive'):QUEST_STATUSES;
    if(!allowedStatuses.some(([status])=>status===this.state.questStatus))this.state.questStatus='all';
    const visible=this.state.questStatus==='all'?all:all.filter(quest=>quest.status===this.state.questStatus);
    const tabs=allowedStatuses.map(([status,label])=>`<button data-op="lib-quest-filter" data-id="${status}" aria-current="${this.state.questStatus===status?'page':'false'}">${label} <span class="sy-quest-count">${counts[status]??0}</span></button>`).join('');
    const cards=visible.map(quest=>{
      const taskSummary=quest.tasks.length?`${quest.completed} de ${quest.tasks.length} objetivos concluídos${quest.failed?` · ${quest.failed} falharam`:''}`:'Sem objetivos visíveis';
      const badges=[quest.statusLabel,quest.primary?'Principal':'',quest.personal?'Pessoal':'',quest.location,quest.giver?`Por ${quest.giver}`:''].filter(Boolean);
      const objectives=quest.tasks.length?`<ul class="sy-quest-objectives">${quest.tasks.slice(0,4).map(task=>`<li class="${task.completed?'is-complete':task.failed?'is-failed':''}"><span>${task.completed?'✓':task.failed?'×':'○'}</span>${e(task.name)}</li>`).join('')}${quest.tasks.length>4?`<li>+ ${quest.tasks.length-4} objetivo(s)</li>`:''}</ul>`:'';
      const giver=Array.from(this.game.actors??[]).find(actor=>nameKey(actor.name)===nameKey(quest.giver)),drag=giver?` draggable="true" data-drag-actor="${e(giver.uuid??`Actor.${giver.id}`)}" title="Arraste o contratante para a cena ou diálogo"`:'';
      return `<article class="sy-library-card sy-quest-card"${drag} data-search="${e(nameKey([quest.name,quest.description,quest.giver,quest.location,quest.statusLabel].join(' ')))}" data-category="${e(quest.status)}">${(()=>{const image=this.image('quest',quest.name,quest.image,'icons/svg/book.svg');return cardFigure(image.src,quest.name,'full',image.fallbacks);})()}<div class="sy-library-card-content">${chips(badges)}<h3>${e(quest.name)}</h3>${quest.description?`<p>${e(quest.description)}</p>`:''}${objectives}<small>${e(taskSummary)} · ${quest.rewardCount} recompensa(s)${quest.subquestCount?` · ${quest.subquestCount} subquest(s)`:''}</small><div class="sy-library-tabs">${button('quest-open',quest.id,'Abrir quest')}</div></div></article>`;
    }).join('');
    return `<p>Quests sincronizadas com o Forien's Quest Log. Cada jogador vê somente o que o Forien permite para seu usuário.</p>${readonly?'':`<div class="sy-library-share-row">${button('quest-create','','Nova quest')}</div>`}<nav class="sy-library-tabs sy-quest-tabs" aria-label="Estados das quests">${tabs}</nav>${this.filters([],'Buscar quest por nome, local ou contratante')}<div class="sy-library-grid sy-quest-grid">${cards||'<p class="sy-library-deferred">Nenhuma quest corresponde a este filtro.</p>'}</div>`;
  }
  /** A mesma checagem do botão Comprar: a loja só abre se o NPC é mercador e está
   *  liberado (ou se quem olha é o mestre). */
  openShop(actorId){
    const actor=this.actorById(actorId);
    const flag=actor?(npcFlag(actor)??adoptNpcFlag(actor)):null;
    // liberado por localidade conta como liberado: é assim que o cartão da loja chega
    // ao jogador. Checar só `shared.npcs` mostrava a loja e recusava a compra depois.
    const shared=Boolean(actor&&this.npcOpenToPlayers(actor,flag));
    if(!actor||npcVisibility({...flag,shared,gm:this.game.user?.isGM})!=='shop')throw Error('Esta loja não está disponível.');
    return {actor,flag};
  }
  /** Carrinho da visita atual. Trocar de mercador zera o que estava montado —
   *  a cotação (atitude, condição, pechincha) é de uma loja só. */
  cartFor(actorId){
    const cart=this.state.cart??{actorId:'',lines:[]};
    return cart.actorId===actorId?{actorId,lines:[...cart.lines]}:{actorId,lines:[]};
  }
  /** Preço de uma linha de estoque com a conta da visita já aplicada. */
  shopLineQuote(actor,flag,item,qty=1){
    const entry=this.catalog?.entry?.(item.uuid)??this.catalog?.items?.find(row=>row.uuid===item.uuid);
    const markup=Number(flag.shop?.markup),tabela=Number(entry?.system?.price??0);
    const unitBase=item.price==null?Math.round(tabela*(Number.isFinite(markup)&&markup>0?markup:1)):Number(item.price);
    const buyer=this.game.user?.character;
    const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
    const conta=priceQuote({unitBase:Math.max(0,Number(unitBase)||0),attitude:flag.shop?.attitude??DEFAULT_ATTITUDE,attitudeOverride:flag.shop?.attitudeOverride,
      conditions:buyer?buyerConditions(buyer):[],kind:itemKind({type:entry?.type,system:entry?.system??{}}),haggleWon:Boolean(pechincha?.won),qty});
    return {entry,name:entry?.name??String(item.uuid).split('.').pop(),quote:conta};
  }
  anunciarCarrinho(compra){
    const linhas=compra?.lines??[];if(!linhas.length)return;
    const brittle=linhas.some(item=>item.quote?.brittle);
    globalThis.ui?.notifications?.info?.(`${linhas.length} linha(s) fechada(s) por ${currency(compra.total)}. Restam ${currency(compra.remaining)}.${brittle?' Parte do lote veio QUEBRADIÇO.':''}`);
  }
  anunciarVenda(item,venda){
    const conta=venda?.quote;if(!conta)return;
    const partes=conta.linhas.map(linha=>linha.label).filter(Boolean);
    globalThis.ui?.notifications?.info?.(`${item.name} vendido por ${currency(venda.total)}${partes.length?` (${partes.join(', ')})`:''}. Bolsa: ${currency(venda.remaining)}.`);
  }
  /** Sabor da Tabela 3-2 (p. 219): o valor da moeda é o mesmo em toda Opath, o que
   *  muda de região para região é só o desenho de uma das faces. Não entra em conta. */
  coinNote(actor,flag){
    const regionId=flag.regionId||this.catalogPlaces.find(place=>place.id===flag.placeId)?.regionId||inferRegionId(actor);
    const faces=coinFaces(regionId);if(!faces.length)return '';
    const nome=this.catalogRegions.find(region=>region.id===regionId)?.name||BEYOND.find(entry=>entry.id===regionId)?.name||'';
    const verso=`O verso é comum a toda Opath: a Pila traz ${COIN_COMMON.p}; o Kurmac, ${COIN_COMMON.k}.`;
    return `<p class="sy-coin-note" title="O valor é o mesmo em toda Opath; só o desenho de uma das faces muda (Tabela 3-2, p. 219). ${e(verso)}"><i class="fa-solid fa-coins" aria-hidden="true"></i> Moeda ${nome?`de ${e(nome)}`:'daqui'}: ${faces.map(item=>`<span>${e(item.moeda)} ${e(item.face)}</span>`).join(' · ')}</p>`;
  }
  /** Resumo do carrinho: o que entrou, o total já cotado e se a bolsa cobre. */
  cartBlock(actor,flag){
    const cart=this.state.cart;
    if(cart?.actorId!==actor.id||!cart.lines.length)return '';
    let total=0;
    const linhas=cart.lines.map(linha=>{
      const item=flag.shop?.stock?.find(entry=>entry.uuid===linha.uuid);
      if(!item)return `<div class="sy-cart-line is-gone"><span>Saiu do estoque</span>${button('cart-remove',`${actor.id}|${linha.uuid}`,'×')}</div>`;
      const {name,quote:conta}=this.shopLineQuote(actor,flag,item,linha.qty);
      total+=conta.total;
      return `<div class="sy-cart-line"><span>${e(name)} ×${e(linha.qty)}</span><b>${e(currency(conta.total))}</b>${button('cart-remove',`${actor.id}|${linha.uuid}`,'×')}</div>`;
    }).join('');
    const buyer=this.game.user?.character,saldo=buyer?walletTotal(buyer.system?.currency??{}):null;
    const paga=saldo!=null&&saldo>=total;
    return `<section class="sy-cart"><h5><i class="fa-solid fa-basket-shopping" aria-hidden="true"></i> Carrinho · ${cart.lines.length} linha(s)</h5>${linhas}<div class="sy-cart-total"><span>Total</span><strong>${e(currency(total))}</strong>${saldo==null?'':`<small>bolsa ${e(currency(saldo))}</small>`}</div>${saldo!=null&&!paga?'<p class="sy-alert">Falta moeda para fechar este carrinho.</p>':''}<p class="sy-note">Atitude, condição da ficha e a pechincha desta visita já entram em cada linha.</p><div class="sy-cart-actions"><button class="sy-primary" data-op="lib-cart-buy" data-id="${e(actor.id)}" ${paga?'':'disabled'}>Fechar compra</button>${button('cart-clear','','Esvaziar')}</div></section>`;
  }
  npcStockCard(actor,flag,player){
    const stock=flag.shop?.stock??[];if(flag.role!=='merchant')return '';
    // pechincha: um teste por cena, e a conta aparece aberta antes de comprar
    const buyer=this.game.user?.character;
    const conds=buyer?buyerConditions(buyer):[];
    const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
    const podePechinchar=conds.some(cond=>cond.roll)&&!pechincha;
    const atitude=flag.shop?.attitude??DEFAULT_ATTITUDE,estilo=ATTITUDES[atitude]??ATTITUDES[DEFAULT_ATTITUDE];
    const barra=`<div class="sy-shop-bar"><span class="sy-shop-attitude" style="--sy-att:${e(estilo.color)}" title="${e(estilo.hint)}">${e(estilo.label)}</span>${conds.length?`<span class="sy-shop-conds">${conds.map(cond=>`<em title="${e(cond.note)}">${e(cond.label)}</em>`).join('')}</span>`:''}${podePechinchar?button('npc-haggle',actor.id,'🎲 Pechinchar'):''}${pechincha?`<span class="sy-shop-haggle ${pechincha.won?'is-won':'is-lost'}">${pechincha.won?`Pechincha aceita (${e(pechincha.total)} × ${e(pechincha.alvo)})`:`Pechincha recusada (${e(pechincha.total)} × ${e(pechincha.alvo)})`}</span>`:''}</div>`;
    // "Adicionar" em vez de "Comprar": o total da visita inteira aparece antes de pagar
    const linhas=stock.map(item=>{
      const {name,quote:conta}=this.shopLineQuote(actor,flag,item,1);
      const drag=String(item.uuid).startsWith('Compendium.')?` draggable="true" data-drag-item="${e(item.uuid)}" title="Arraste para uma ficha ou diálogo"`:'';
      const preco=conta.unit!==conta.unitBase?`<s>${e(currency(conta.unitBase))}</s> <b>${e(currency(conta.unit))}</b>`:`<b>${e(currency(conta.unit))}</b>`;
      const esgotado=item.qty!=null&&Number(item.qty)<=0;
      const controles=player?`<input type="number" min="1" ${item.qty==null?'':`max="${e(item.qty)}"`} value="1" aria-label="Quantidade"><button data-op="lib-cart-add" data-id="${e(actor.id)}|${e(item.uuid)}" ${esgotado?'disabled':''}>${esgotado?'Esgotado':'Adicionar'}</button>`:'';
      return `<article${drag}><span><strong>${e(name)}</strong><small>${preco}${item.qty==null?'':` · ${e(item.qty)} restantes`}</small></span>${controles}</article>`;
    }).join('')||'<small>Estoque vazio.</small>';
    return `<div class="sy-shop-stock">${barra}${this.coinNote(actor,flag)}${flag.shop?.note?`<p>${e(flag.shop.note)}</p>`:''}${player?this.cartBlock(actor,flag):''}${linhas}</div>`;
  }
  /** Retrato do cartão: coluna à esquerda em 3:4, preenchida por inteiro. */
  npcPortrait(actor){
    const img=this.image('npc',actor.name,actor.img,'icons/svg/mystery-man.svg');
    return `<img class="sy-npc-portrait-card" src="${e(img.src)}" alt="" loading="lazy"${img.fallbacks.length?` data-fallback-srcs="${e(img.fallbacks.join('||'))}"`:''}>`;
  }
  npcCard(actor,{readonly=false,compact=false}={}){
    const shared=this.shared.npcs,flag=npcFlag(actor)??adoptNpcFlag(actor);
    const mode=npcVisibility({...flag,shared:shared.includes(actor.uuid),gm:!readonly});
    const editing=this.state.npcActor===actor.id,outline=npcCardOutline(flag);
    const regionId=flag.regionId||this.catalogPlaces.find(place=>place.id===flag.placeId)?.regionId,color=this.regionColor(regionId),live=shared.includes(actor.uuid);
    const placeName=id=>this.catalogPlaces.find(place=>place.id===id)?.name||'Sem local';
    const location=flag.placeId?placeName(flag.placeId):regionId?this.catalogRegions.find(region=>region.id===regionId)?.name||'Região':'Sem local';
    const level=actor?.system?.level?.value;
    const remove=readonly||actor.hasPlayerOwner?'':`<button class="sy-danger sy-npc-delete" data-op="lib-npc-delete" data-id="${e(actor.id)}" aria-label="Excluir NPC" title="Excluir NPC"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>`;
    const shareIcon='';
    const actions=readonly?'':`<div class="sy-npc-actions">${button('npc-edit',actor.id,editing?'Editando':'Editar')}${button('npc-table-card',actor.id,'Cartão de mesa')}${remove}</div>`;
    // loja/forja só abrem inteiras na visão do jogador; pro mestre ficam atrás do Editar,
    // senão um punhado de mercadores estica o card na largura toda da grade.
    const body=compact||!readonly?'':(mode==='shop'?this.npcStockCard(actor,flag,true):mode==='forge'?this.renderForge(actor):'');
    const dragonBadge=flag.dragon?tagChip('fa-dragon','#d4372c','Dragão'):'';
    const militarBadge=flag.militar?tagChip('fa-shield-halved','#7a8f52','Militar'):'';
    const legacyBadge=this.npcLegacyBadges(actor);
    const classBadge=this.npcClassBadge(actor);
    const levelBadge=level!=null?`<span class="sy-npc-level" title="Nível">NV ${e(level)}</span>`:'';
    const locationBadge=`<span class="sy-npc-location-badge" style="--sy-region:${e(color)}">${e(location)}${outline==='itinerant'?' · errante':''}</span>`;
    const {legacy,heritage,melancolia}=this.npcLegacy(actor);
    const search=nameKey([actor.name,NPC_ROLES[flag.role],location,legacy,melancolia||heritage,flag.guild].filter(Boolean).join(' '));
    return `<article class="sy-library-card sy-npc-card sy-npc-outline-${outline} ${editing?'is-editing':''} ${live?'is-live':''} ${flag.dragon?'sy-npc-is-dragon':''} ${body?'sy-npc-card-full':''}" style="--sy-region:${e(color)}" data-search="${e(search)}" draggable="true" data-drag-actor="${e(actor.uuid)}" title="Arraste para a cena ou diálogo">${shareIcon}<div class="sy-library-card-content"><div class="sy-npc-card-grid">${this.npcPortrait(actor)}<div class="sy-npc-identity"><div class="sy-npc-identity-top"><strong>${e(actor.name)}</strong>${levelBadge}${locationBadge}</div><div class="sy-npc-tags">${npcRoleChip(flag.role)}${this.vendorBadge(actor)}${classBadge}${legacyBadge}${dragonBadge}${militarBadge}</div>${actions}</div></div>${body}</div></article>`;
  }
  /** Banner da guilda do grupo: logo, nome e atalho pra ficha. */
  playerGuildBanner(){
    const guild=this.playerGuild();
    if(!guild)return '';
    const img=this.image('guild',guild.name,guild.img,'icons/svg/village.svg');
    const motto=stripTags(guild.system?.motto??'');
    return `<section class="sy-player-guild"><img src="${e(img.src)}" alt="" loading="lazy"${img.fallbacks.length?` data-fallback-srcs="${e(img.fallbacks.join('||'))}"`:''}><div><small>SUA GUILDA</small><strong>${e(guild.name)}</strong>${motto?`<p>${e(motto)}</p>`:''}</div><button data-op="lib-guild-open" data-id="${e(guild.uuid)}">Abrir ficha da guilda</button></section>`;
  }
  /** Quem o grupo achou que essa pessoa é — qualquer jogador pode marcar. */
  npcRoleSecondaryPicker(actor,atual){
    const opcoes=Object.entries(NPC_ROLES).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,label])=>`<option value="${id}" ${atual===id?'selected':''}>${e(label)}</option>`).join('');
    return `<div class="sy-npc-role2"><select name="npcRole2" data-id="${e(actor.uuid)}"><option value="">— o que essa pessoa é? —</option>${opcoes}</select>${button('npc-role2',actor.uuid,'Marcar')}</div>`;
  }
  /** Área de venda: o grupo oferece itens da própria ficha. Vale para QUALQUER NPC —
   *  quem compra do grupo não precisa ter estoque montado para vender. */
  npcSellCard(actor){
    const aberto=this.state.sellActorId===actor.id;
    const abrir=`<button class="sy-sell-toggle" data-op="lib-npc-sell-open" data-id="${e(actor.id)}" aria-expanded="${aberto?'true':'false'}"><i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i> ${aberto?'Fechar venda':'Vender pra ele'}</button>`;
    if(!aberto)return `<div class="sy-sell-row">${abrir}</div>`;
    const seller=this.game.user?.character;
    if(!seller)return `<section class="sy-sell"><div class="sy-sell-row">${abrir}</div><p class="sy-note">Associe um personagem ao seu usuário para oferecer itens da ficha.</p></section>`;
    const pechincha=this.state.haggle?.actorId===actor.id?this.state.haggle:null;
    const conds=buyerConditions(seller);
    const vendavel=new Set(['weapon','armor','clothing','equipment','consumable','loot']);
    const itens=sortByName(Array.from(seller.items??[]).filter(item=>vendavel.has(item.type)&&item.name!=='Ataque desarmado'&&item.system?.natural!==true&&Number(item.system?.price)>0));
    const linhas=itens.map(item=>{
      const disponivel=Math.max(1,Math.floor(Number(item.system?.quantity)||1));
      const conta=sellQuote({unitBase:Number(item.system.price),conditions:conds,haggleWon:Boolean(pechincha?.won)});
      return `<article><span><strong>${e(item.name)}</strong><small>tabela ${e(currency(Number(item.system.price)))} → <b>${e(currency(conta.unit))}</b> cada${disponivel>1?` · você tem ${disponivel}`:''}</small></span><input type="number" min="1" max="${e(disponivel)}" value="1" aria-label="Quantidade a vender"><button data-op="lib-npc-sell" data-id="${e(actor.id)}|${e(item.id)}">Vender</button></article>`;
    }).join('')||'<small>Nada na ficha com preço de tabela para revender.</small>';
    const regra=sellQuote({unitBase:100,conditions:conds,haggleWon:Boolean(pechincha?.won)}).linhas.map(linha=>linha.label).join(' · ');
    return `<section class="sy-sell"><div class="sy-sell-row">${abrir}</div><p class="sy-note">${e(regra)}. O livro trata o que sai da mão do grupo como equipamento usado (Cap. 3).</p><div class="sy-shop-stock">${linhas}</div></section>`;
  }
  /** Painel só do mestre dentro do cartão do jogador: troca a atitude na hora, vendo a
   *  mesma tela que o grupo vê, e relembra a bio (o porquê) sem abrir a ficha inteira. */
  npcGmStrip(actor,flag){
    const atual=ATTITUDES[flag.shop?.attitude]?flag.shop.attitude:DEFAULT_ATTITUDE;
    const opcoes=Object.entries(ATTITUDES).map(([id,estilo])=>`<option value="${e(id)}" ${atual===id?'selected':''}>${e(estilo.label)} (${estilo.modifier>0?'+':''}${Math.round(estilo.modifier*100)}%)</option>`).join('');
    const bio=stripTags(actor?.system?.biography??actor?.system?.details?.description??'').trim();
    return `<div class="sy-gm-strip"><label class="sy-attitude-pick" style="--sy-att:${e(ATTITUDES[atual].color)}"><span>Atitude</span><select name="npcAttitudeLive" data-id="${e(actor.id)}">${opcoes}</select></label>${bio?`<details class="sy-gm-bio"><summary>Bio · só o mestre</summary><p>${e(bio)}</p></details>`:'<small class="sy-gm-bio-empty">Sem biografia na ficha.</small>'}</div>`;
  }
  npcNoteBlock(actor){
    const {mine,others}=this.npcNotes(actor.uuid);
    const grupo=others.length?`<div class="sy-npc-note-others">${others.map(note=>`<p><b>${e(note.user)}</b>${note.shared?'':' <em>(privada)</em>'} — ${e(note.text)}</p>`).join('')}</div>`:'';
    return `<details class="sy-npc-note"><summary>Anotações${others.length?` · ${others.length} do grupo`:''}${mine.text?' · ✎':''}</summary><textarea name="npcNoteText" data-id="${e(actor.uuid)}" rows="3" placeholder="O que você sabe sobre esta pessoa…">${e(mine.text??'')}</textarea><label class="sy-inline-check"><input type="checkbox" name="npcNoteShared" data-id="${e(actor.uuid)}" ${mine.shared?'checked':''}> Dividir com o grupo</label>${button('npc-note-save',actor.uuid,'Salvar anotação')}${grupo}</details>`;
  }
  /** Cartão de NPC para o jogador: sem nível, sem excluir, sem papel do mestre. */
  playerNpcCard(actor,flag,gm=false,knownOnly=false){
    const color=this.regionColor(flag.regionId||this.catalogPlaces.find(place=>place.id===flag.placeId)?.regionId);
    const place=this.catalogPlaces.find(p=>p.id===flag.placeId);
    if(knownOnly){
      const role2=this.npcRoleSecondary(actor.uuid);
      return `<article class="sy-library-card sy-npc-card sy-player-npc is-known-npc" style="--sy-region:${e(color)}" data-search="${e(nameKey(actor.name))}"><div class="sy-library-card-content"><div class="sy-npc-card-grid">${this.npcPortrait(actor)}<div class="sy-npc-identity"><div class="sy-npc-identity-top"><strong>${e(actor.name)}</strong></div><div class="sy-npc-tags">${role2?npcRoleChip(role2):''}<span class="sy-npc-known-label">Conhecido · fora de alcance</span></div></div></div></div></article>`;
    }
    const mode=npcVisibility({...flag,shared:true});
    const loja=mode==='shop'?this.npcStockCard(actor,flag,true):mode==='forge'?this.renderForge(actor):'';
    // qualquer NPC compra do grupo, tenha ou não loja: só a barra de venda basta
    const venda=this.npcSellCard(actor);
    const {legacy,heritage,melancolia}=this.npcLegacy(actor);
    const heritageLabel=melancolia||heritage;
    const legacyBadge=this.npcLegacyBadges(actor);
    const role2=this.npcRoleSecondary(actor.uuid);
    // o mestre pode tirar alguém de cena sem fechar a localidade inteira
    const escondido=this.npcHidden.has(actor.uuid);
    const ocultar=gm?`<button class="sy-npc-live-dot ${escondido?'':'is-live'}" data-op="lib-npc-hide" data-id="${e(actor.uuid)}" title="${escondido?'Escondido dos jogadores — clique para mostrar':'Visível aos jogadores — clique para esconder'}"><i class="fa-solid ${escondido?'fa-eye-slash':'fa-eye'}" aria-hidden="true"></i></button>`:'';
    return `<article class="sy-library-card sy-npc-card sy-player-npc ${escondido?'is-hidden-npc':''} ${loja||venda?'sy-npc-card-full':''}" style="--sy-region:${e(color)}" data-search="${e(nameKey(`${actor.name} ${NPC_ROLES[role2]??''} ${legacy} ${heritageLabel} ${place?.name??''}`))}">${ocultar}<div class="sy-library-card-content"><div class="sy-npc-card-grid">${this.npcPortrait(actor)}<div class="sy-npc-identity"><div class="sy-npc-identity-top"><strong>${e(actor.name)}</strong>${place?`<span class="sy-npc-location-badge" style="--sy-region:${e(color)}">${e(place.name)}</span>`:''}</div><div class="sy-npc-tags">${role2?npcRoleChip(role2):''}${legacyBadge}</div>${gm?this.npcGmStrip(actor,flag):''}${gm?'':this.npcRoleSecondaryPicker(actor,role2)}${this.npcNoteBlock(actor)}</div></div>${loja}${venda}</div></article>`;
  }
  /** Aba NPCs do jogador: entra por região liberada, depois lista quem mora lá. */
  renderNpcsPlayer(preview=false){
    const localities=this.npcLocalities,shared=this.shared.npcs,hidden=this.npcHidden,known=this.npcKnown;
    // no modo espiar, o mestre continua vendo quem ele escondeu (marcado), pra poder desfazer
    const visiveis=this.npcActors().map(actor=>({actor,flag:npcFlag(actor)??adoptNpcFlag(actor)}))
      .map(item=>({...item,accessible:this.npcOpenToPlayers(item.actor,item.flag,localities,shared,hidden)}))
      .filter(({actor,flag,accessible})=>flag.role&&(accessible||known.has(actor.uuid)||(preview&&hidden.has(actor.uuid)&&this.npcOpenToPlayers(actor,flag,localities,shared,new Set()))));
    const aviso=preview?`<p class="sy-note">Você está vendo a aba como um jogador vê. ${button('npc-as-player','','Voltar à visão do mestre')}</p>`:'';
    const banner=this.playerGuildBanner();
    if(!visiveis.length)return `${aviso}${banner}<p class="sy-library-deferred">Nenhuma região foi liberada ainda. Conforme o grupo circular por Opath, o mestre abre as localidades aqui.</p>`;

    const porRegiao=new Map();
    for(const item of visiveis){
      const regionId=item.flag.regionId||this.catalogPlaces.find(place=>place.id===item.flag.placeId)?.regionId||'';
      if(!porRegiao.has(regionId))porRegiao.set(regionId,[]);
      porRegiao.get(regionId).push(item);
    }
    const atual=this.state.npcPlayerRegion;
    if(atual===null||atual===undefined||!porRegiao.has(atual)){
      const cards=[...porRegiao.entries()].map(([regionId,lista])=>{
        const region=this.catalogRegions.find(r=>r.id===regionId);
        const nome=region?.name??'Sem região definida';
        const resolved=this.image('region',regionId,'','icons/svg/mountain.svg');
        const img=this.regionImages[regionId]||resolved.src;
        return `<article class="sy-library-card sy-region-card" style="--sy-region:${e(this.regionColor(regionId))}">${cardFigure(img,nome,'wide',resolved.fallbacks)}<div class="sy-library-card-content"><small>${lista.length} pessoa(s) conhecida(s)</small><h3>${e(nome)}</h3>${button('npc-player-region',regionId||'sem-regiao',`Ver quem você conhece`)}</div></article>`;
      }).join('');
      return `${aviso}${banner}<p>As pessoas que o grupo já conheceu, organizadas pelo lugar onde vivem.</p><div class="sy-library-grid">${cards}</div>`;
    }

    const region=this.catalogRegions.find(r=>r.id===atual);
    const lista=porRegiao.get(atual);
    const porLocal=new Map();
    for(const item of lista){
      const chave=item.flag.placeId||'';
      if(!porLocal.has(chave))porLocal.set(chave,[]);
      porLocal.get(chave).push(item);
    }
    const blocos=[...porLocal.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).map(([placeId,itens])=>{
      const place=this.catalogPlaces.find(p=>p.id===placeId);
      const titulo=place?place.name:'Pela região';
      return `<section class="sy-player-place"><h4>${e(titulo)}</h4><div class="sy-library-grid sy-npc-grid" ${this.gridStyle('npc')}>${itens.map(({actor,flag,accessible})=>this.playerNpcCard(actor,flag,preview,!accessible&&(!preview||!this.npcHidden.has(actor.uuid)))).join('')}</div></section>`;
    }).join('');
    return `${aviso}${banner}<div class="sy-library-breadcrumb">${button('npc-player-region','','← Todas as regiões')}</div><h3 style="color:${e(this.regionColor(atual))}">${e(region?.name??'Sem região definida')}</h3>${this.filters([],'Buscar pessoa')}${this.sizeControl('npc')}${blocos}`;
  }
  renderNpcs(readonly=false){
    // o mestre pode espiar a visão do jogador sem sair da conta dele
    if(readonly)return this.renderNpcsPlayer(false);
    const all=this.npcActors(),shared=this.shared.npcs;
    const flagFor=actor=>npcFlag(actor)??adoptNpcFlag(actor);
    const actorPlace=actor=>flagFor(actor).placeId||inferPlaceId(actor)||'';
    const availablePlaceIds=new Set(all.map(actorPlace).filter(Boolean));
    const placeFilter=availablePlaceIds.has(this.state.npcPlaceFilter)?this.state.npcPlaceFilter:'all';
    const matchesPlace=actor=>placeFilter==='all'||actorPlace(actor)===placeFilter;
    const linkedKeys=type=>new Set(this.npcLinks.filter(link=>type==='all'||link.type===type).flatMap(link=>[link.from,link.to]));
    const keys=linkedKeys(this.state.npcLink);
    const lvMin=Number(this.state.npcLevelMin)||0,lvMax=Number.isFinite(Number(this.state.npcLevelMax))?Number(this.state.npcLevelMax):12;
    const matchesLevel=actor=>{const lv=Number(actor?.system?.level?.value)||0;return lv>=lvMin&&lv<=lvMax;};
    const matchesDragon=actor=>!this.state.npcDragonOnly||Boolean(flagFor(actor).dragon);
    const matchesMilitar=actor=>!this.state.npcMilitarOnly||Boolean(flagFor(actor).militar);
    const matchesVendor=actor=>!this.state.npcVendorOnly||isVendor(actor);
    const legacyFilter=this.state.npcLegacyFilter??'all',heritageFilter=this.state.npcHeritageFilter??'all';
    const matchesLegacy=actor=>{
      if(legacyFilter==='all'&&heritageFilter==='all')return true;
      const {legacy,heritage}=this.npcLegacy(actor);
      if(legacyFilter!=='all'&&legacy!==legacyFilter)return false;
      return heritageFilter==='all'||heritage===heritageFilter;
    };
    // T7: guilda como eixo de filtro. Vale tanto a ficha vinculada (guildUuid) quanto o
    // nome livre digitado no editor, porque nem toda hansa da mesa virou Actor.
    const guildFilter=this.state.npcGuildFilter??'all';
    const guildKeyOf=actor=>{
      const flag=flagFor(actor);
      if(flag.guildUuid)return flag.guildUuid;
      const livre=String(flag.guild??'').trim();
      return livre?`txt:${nameKey(livre)}`:'';
    };
    const matchesGuild=actor=>guildFilter==='all'||(guildFilter==='none'?!guildKeyOf(actor):guildKeyOf(actor)===guildFilter);
    const visible=all.filter(actor=>this.state.npcRole==='all'||flagFor(actor).role===this.state.npcRole).filter(actor=>(this.state.npcLink==='all'||keys.has(actor.uuid))&&matchesPlace(actor)&&matchesLevel(actor)&&matchesDragon(actor)&&matchesMilitar(actor)&&matchesVendor(actor)&&matchesLegacy(actor)&&matchesGuild(actor));
    const placeName=id=>this.catalogPlaces.find(place=>place.id===id)?.name||'Sem local';
    // só as guildas que aparecem em algum NPC — listar as 200 do apêndice seria inútil
    const guildAtores=this.guildActors();
    const guildUsadas=new Map();
    for(const actor of all){
      const chave=guildKeyOf(actor);if(!chave||guildUsadas.has(chave))continue;
      const ficha=guildAtores.find(guild=>guild.uuid===chave);
      guildUsadas.set(chave,ficha?.name||npcGuildLabel(flagFor(actor),guildAtores)||chave.replace(/^txt:/,''));
    }
    const guildOptions=[...guildUsadas.entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR'))
      .map(([chave,nome])=>`<option value="${e(chave)}" ${guildFilter===chave?'selected':''}>${e(nome)}</option>`).join('');
    const placeRegion=id=>this.catalogPlaces.find(place=>place.id===id)?.regionId;
    const nameFor=key=>key.startsWith('txt:')?key.slice(4):this.actorById(key)?.name??key;
    // o editor entra logo depois do cartão que está sendo editado, ocupando a linha inteira:
    // jogado no fim da página o mestre tinha que rolar por centenas de NPCs pra achá-lo.
    const editorHtml=this.renderNpcEditor(this.actorById(this.state.npcActor));
    const cards=visible.map(actor=>`${this.npcCard(actor,{readonly})}${this.state.npcActor===actor.id?editorHtml:''}`).join('');
    const tagFilterBtn=(op,on,icon,color,label)=>`<button data-op="${op}" aria-current="${on?'page':'false'}">${tagChip(icon,color,label)}</button>`;
    // T27 (revisão de design, 23/09/2026): o papel é um filtro rápido tipo aba — mora no
    // topo do painel (mesmo slot que Guildas/Monstros/Itens já usam pra abas), separado
    // da grade "Filtrar por". Antes, tudo isso vinha junto sob um único rótulo e virava
    // uma sopa de 19 botões coloridos + seletores + campo de nível.
    const roleTabs=`<div class="sy-npc-role-tabs"><label class="sy-npc-rolepick"><span>Tipo de pessoa</span><select name="npcRoleFilter">${[['all','Todos'],...Object.entries(NPC_ROLES)].map(([id,label])=>`<option value="${e(id)}" ${this.state.npcRole===id?'selected':''}>${e(label)}</option>`).join('')}</select></label>${tagFilterBtn('lib-npc-dragon-filter',this.state.npcDragonOnly,'fa-dragon','#d4372c','Dragão')}${tagFilterBtn('lib-npc-militar-filter',this.state.npcMilitarOnly,'fa-shield-halved','#7a8f52','Militar')}${tagFilterBtn('lib-npc-vendor-filter',this.state.npcVendorOnly,'fa-store','#4fb5c9','Vendedor')}</div>`;
    const filters=`<div class="sy-npc-filters"><label>Local<select name="npcPlaceFilter"><option value="all">Todos os locais</option>${sortByName(this.catalogPlaces.filter(place=>availablePlaceIds.has(place.id))).map(place=>`<option value="${e(place.id)}" ${placeFilter===place.id?'selected':''}>${e(place.name)}</option>`).join('')}</select></label><label>Vínculo<select name="npcLinkFilter"><option value="all">Todos</option>${Object.entries(NPC_LINK_TYPES).map(([id,label])=>`<option value="${id}" ${this.state.npcLink===id?'selected':''}>${label}</option>`).join('')}</select></label><label>Legado<select name="npcLegacyFilter"><option value="all">Todos os legados</option>${this.campaignLegacies().map(name=>`<option value="${e(name)}" ${legacyFilter===name?'selected':''}>${e(name)}</option>`).join('')}</select></label><label>Herança<select name="npcHeritageFilter"><option value="all">Todas</option>${(legacyFilter==='all'?[...new Set(Object.values(HERITAGES).flat())]:heritagesOf(legacyFilter)).map(name=>`<option value="${e(name)}" ${heritageFilter===name?'selected':''}>${e(name)}</option>`).join('')}</select></label><label>Guilda<select name="npcGuildFilter"><option value="all">Todas</option><option value="none" ${guildFilter==='none'?'selected':''}>Sem guilda</option>${guildOptions}</select></label><span class="sy-npc-level-range"><label>Nível de<input type="number" name="npcLevelMin" min="0" max="12" value="${e(this.state.npcLevelMin)}"></label><label>até<input type="number" name="npcLevelMax" min="0" max="12" value="${e(this.state.npcLevelMax)}"></label></span><details class="sy-npc-bulk-menu"><summary><i class="fa-solid fa-ellipsis" aria-hidden="true"></i> Ações em lote</summary><div class="sy-npc-bulk-menu-body">${button('npc-audit','','Auditar NPCs (só leitura)')}${button('npc-folders','','Organizar em pastas')}${button('npc-links-clean','','Limpar vínculos órfãos')}${button('npc-undo','','Desfazer um lote (arquivo)')}<button data-op="lib-npc-roll-levels">Sortear níveis ausentes</button>${button('npc-roll-levels','force','Sortear todos')}${button('npc-autotag','','Taguear tudo (papel/região/local)')}<label>Gerar avulsos<input type="number" name="npcGenCount" min="1" max="20" value="5"></label><button data-op="lib-generate-npc-bulk">Gerar NPCs</button></div></details></div>`;
    // se o NPC em edição caiu fora do filtro atual, o editor ainda aparece no fim pra não sumir
    const editorSolto=editorHtml&&!visible.some(actor=>actor.id===this.state.npcActor)?editorHtml:'';
    const header=this.panelHeader({tabs:roleTabs,search:this.searchControl('Buscar NPC por nome, papel ou local'),filters});
    const vendorSummaryHtml=this.state.npcVendorOnly?vendorPanel.vendorSummary(this,vendorDistribution(all.map(actor=>({shop:vendorShop(actor),placeId:actorPlace(actor)})).filter(row=>row.shop).map(row=>({placeId:row.placeId,open:row.shop.public})),{regions:this.campaignRegions(),places:this.campaignPlaces()}),placeFilter):'';
    const auditHtml=this.state.npcAudit?npcAuditPanel.renderNpcAudit(this.npcAuditReport(),{filter:this.state.npcAuditFilter}):'';
    return `${header}${auditHtml}${vendorSummaryHtml}${this.sizeControl('npc')}<div class="sy-library-grid sy-npc-grid" ${this.gridStyle('npc')}>${cards||'<p class="sy-library-deferred">Nenhum NPC encontrado nesta seção.</p>'}</div>${editorSolto}`;
  }
  guildFacets(guild){
    const ap=guild.flags?.[MODULE_ID]?.appendix??guild.flags?.quedaco?.appendix??{};
    const gp=guild.flags?.[MODULE_ID]?.guild??{};
    const clean=value=>{const s=cleanSeal(value);return s&&s.length<=42?s:'';};
    const kind=ap.kind==='hansa'?'hansa':'guilda';
    const seals=(Array.isArray(ap.seals)?ap.seals:[]).map(clean).filter(Boolean);
    const patron=clean(ap.patron);
    const text=`${stripTags(guild.system?.motto||'')} ${ap.description||''} ${ap.focus||''} ${ap.truths||''}`;
    return {ap,gp,kind,tipo:kind,seals,patron,tema:guildThemes(text),stance:GUILD_STANCES[gp.stance]?gp.stance:'desconhecida'};
  }
  resolveActor(uuid){try{return globalThis.fromUuidSync?.(uuid)??this.actorById(uuid);}catch{return this.actorById(uuid);}}
  get archivedGuilds(){try{return new Set(this.game.settings?.get(MODULE_ID,GUILD_ARCHIVED_KEY)||[]);}catch{return new Set();}}
  async setGuildArchived(uuid,on){
    this.assertGM();if(!uuid)return;
    const guild=this.guildActors().find(entry=>entry.uuid===uuid||entry.id===uuid);
    if(on&&guild){
      const reasons=guildProtectionReasons(guild,id=>this.resolveActor(id));
      if(reasons.length)throw Error(`${guild.name} é a guilda da mesa e não pode ser guardada (${reasons.join(' + ')}).`);
    }
    const set=this.archivedGuilds;if(on)set.add(uuid);else set.delete(uuid);
    await this.game.settings.set(MODULE_ID,GUILD_ARCHIVED_KEY,[...set]);
  }
  async archiveEmptyGuilds(){
    this.assertGM();const resolve=uuid=>this.resolveActor(uuid);
    const set=this.archivedGuilds,protectedIds=this.tableGuildIds();let n=0;
    for(const guild of this.guildActors()){if(!protectedIds.has(guild.uuid)&&guildMembers(guild,resolve).length===0&&!set.has(guild.uuid)){set.add(guild.uuid);n++;}}
    await this.game.settings.set(MODULE_ID,GUILD_ARCHIVED_KEY,[...set]);
    globalThis.ui?.notifications?.info?.(`${n} guilda(s)/hansa(s) sem membro guardada(s). Reative pela lista quando forem receber gente.`);
    return n;
  }
  async redistributeGuildMembers(){
    this.assertGM();
    const guilds=this.guildActors(),protectedIds=this.tableGuildIds();
    if(!protectedIds.size)throw Error('Não achei a guilda da mesa por nome, ficha de jogador nem selo Dragão prateado. Nada foi alterado.');
    const plan=planGuildRedistribution({guilds,npcs:this.npcActors(),archived:this.archivedGuilds,protectedIds,parts:{guild:.6,hansa:.2}});
    const counts=plan?.counts??{},protections=guilds.filter(guild=>protectedIds.has(guild.uuid)).map(guild=>{
      const reasons=guildProtectionReasons(guild,id=>this.resolveActor(id));
      return `<li><strong>${e(guild.name)}</strong> — ${e(reasons.join(' + ')||'protegida')}</li>`;
    }).join('');
    const content=`<p><strong>${e(counts.changedNpcs??0)}</strong> NPC(s) mudam de vínculo: <strong>${e(counts.inGuild??0)}</strong> em guilda, <strong>${e(counts.inHansa??0)}</strong> em hansa e <strong>${e(counts.unassigned??0)}</strong> sem nenhuma.</p><p>Depois: ${e(counts.activeGuilds??0)} guilda(s) e ${e(counts.activeHansas??0)} hansa(s) em jogo; ${e(counts.archivedGuilds??0)} guardada(s). ${e(counts.changedGuilds??0)} ficha(s) de guilda mudam.</p><p><strong>Guilda(s) protegida(s), intocada(s):</strong></p><ul>${protections}</ul><p>Nenhuma ficha será criada ou apagada. Redistribuir agora?</p>`;
    const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:'Redistribuir membros das guildas'},content,yes:{label:'Redistribuir'},no:{label:'Cancelar'}});
    if(!confirmed)return null;
    const npcUpdates=(plan.npcPlans??[]).filter(entry=>entry.changed).map(entry=>({_id:entry.actor.id,[`flags.${MODULE_ID}.npc`]:{...entry.flag,guildUuid:entry.newGuildUuid??'',guild:''}}));
    const guildUpdates=(plan.guildPlans??[]).filter(entry=>entry.membersChanged&&!protectedIds.has(entry.guild.uuid)).map(entry=>({_id:entry.guild.id,'system.members':entry.afterMembers,...(entry.levelAfter==null?{}:{'system.level':entry.levelAfter})}));
    const writeBatches=async updates=>{for(let index=0;index<updates.length;index+=50)await Actor.updateDocuments(updates.slice(index,index+50));};
    await writeBatches(npcUpdates);
    await writeBatches(guildUpdates);
    await this.game.settings.set(MODULE_ID,GUILD_ARCHIVED_KEY,Array.from(plan.archivedAfter??[]));
    globalThis.ui?.notifications?.info?.(`Redistribuição concluída: ${counts.changedNpcs??npcUpdates.length} NPC(s) mudaram; ${counts.archivedGuilds??0} guilda(s)/hansa(s) guardada(s).`);
    return plan;
  }
  findSealImage(name){
    const key=nameKey(name),map=this._sealImages||{};
    if(!key)return '';
    if(map[key])return map[key];
    for(const [k,img] of Object.entries(map))if(k&&(k.includes(key)||key.includes(k)))return img;
    return '';
  }
  renderGuilds(readonly=false){
    const shared=this.shared.guilds,archived=this.archivedGuilds;
    const allGuilds=this.guildActors().filter(guild=>!readonly||shared.includes(guild.uuid));
    const aba=this.state.guildTab==='guardadas'?'guardadas':'ativas',mesa=this.tableGuildIds();
    const guilds=sortByName(readonly?allGuilds:allGuilds.filter(guild=>aba==='guardadas'?archived.has(guild.uuid):!archived.has(guild.uuid)));
    const archivedCount=allGuilds.filter(guild=>archived.has(guild.uuid)).length;
    const abilityLabels={cunning:'Astúcia',knowledge:'Conhecimento',crafting:'Ofício',reputation:'Reputação'};
    const resolve=uuid=>this.resolveActor(uuid);
    const facets=guilds.map(g=>this.guildFacets(g));
    const sealSet=new Map();for(const f of facets)for(const s of f.seals)sealSet.set(nameKey(s),s);
    // T15: no filtro, um ícone colorido lê melhor que a miniatura da arte — dragão para
    // as Dragonesas (mesma forma, cor por Corte), gema para os Necários, e assim por diante.
    const sealChip=name=>{
      const style=sealStyle(name);
      const marca=style.homebrew?'<span class="sy-seal-homebrew" title="Selo exclusivo desta mesa; não existe no Livro Básico">caseiro</span>':'';
      return `<span class="sy-seal-chip"><i class="fa-solid ${e(style.icon)}" style="color:${e(style.color)}" aria-hidden="true"></i>${e(name)}${marca}</span>`;
    };
    const sel=this.state.guildFacets??{};
    const TEMA_ICON={comercio:'fa-scale-balanced',contrabando:'fa-mask',informacao:'fa-eye',militar:'fa-shield-halved',arcano:'fa-wand-sparkles',maritimo:'fa-anchor'};
    const facetGroups=[
      {facet:'tipo',label:'Tipo',items:[['guilda','<i class="fa-solid fa-landmark"></i> Guilda'],['hansa','<i class="fa-solid fa-flag"></i> Hansa']]},
      ...(sealSet.size?[{facet:'selo',label:'Selo de Aprovação',items:[...sealSet.entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([key,name])=>[key,sealChip(name)])}]:[]),
      {facet:'tema',label:'Campo de atuação',items:[['comercio','Comércio'],['contrabando','Contrabando'],['informacao','Informação'],['militar','Militar'],['arcano','Arcano'],['maritimo','Marítimo']].map(([k,l])=>[k,`<i class="fa-solid ${TEMA_ICON[k]}"></i> ${l}`])},
      {facet:'relacao',label:'Relação com o grupo',items:Object.entries(GUILD_STANCES).map(([k,v])=>[k,`<span class="sy-stance-dot" style="--sy-role:${v.color}"></span>${v.label}`])},
    ];
    const facetsHtml=filterPopover({id:'guilds',count:facetGroups.reduce((sum,group)=>sum+(sel[group.facet]??[]).length,0),clear:'<button type="button" class="sy-fpop-clear" data-fpop-clear>Limpar filtros</button>',body:facetGroups.map(group=>{const chosen=sel[group.facet]??[];return `<fieldset><legend>${e(group.label)}</legend><div class="sy-fpop-grid">${group.items.map(([value,label])=>`<label><input type="checkbox" name="guildFacet" data-guild-facet="${e(group.facet)}" value="${e(value)}" ${chosen.includes(value)?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>`;}).join('')});
    const sealImg=name=>{
      const compendio=this.findSealImage(name);
      const img=this.image('seal',name,compendio||'','icons/svg/dice-target.svg');
      return `<img class="sy-guild-seal" src="${e(img.src)}" alt="" title="${e(name)}" loading="lazy"${img.fallbacks.length?` data-fallback-srcs="${e(img.fallbacks.join('||'))}"`:''}>`;
    };
    const emJogoCount=allGuilds.length-archivedCount;
    const archiveTabs=readonly?'':`<nav class="sy-library-tabs sy-guild-tabs" aria-label="Guildas em jogo ou guardadas"><button data-op="lib-guild-tab" data-id="ativas" aria-current="${aba==='ativas'?'page':'false'}">Em jogo · ${emJogoCount}</button><button data-op="lib-guild-tab" data-id="guardadas" aria-current="${aba==='guardadas'?'page':'false'}">Guardadas · ${archivedCount}</button></nav>`;
    const archiveActions=readonly?'':`${button('guild-archive-empty','','📦 Guardar as sem membro','sy-secondary')}${aba==='ativas'&&this.game.user?.isGM?button('guild-redistribute','','Redistribuir membros'):''}`;
    const cards=guilds.map((guild,idx)=>{
      const system=guild.system??{},f=facets[idx],motto=stripTags(system.motto??'');
      const membros=guildMembers(guild,resolve).length,nivel=guildLevel(guild,resolve);
      const abilities=Object.entries(abilityLabels).map(([key,label])=>`${label} ${system.abilities?.[key]?.value??'—'}`);
      const st=GUILD_STANCES[f.stance];
      const kindColor=f.kind==='hansa'?'#d95858':'#5a9fd0';
      const selosCard=[...f.seals,...(f.patron?[f.patron]:[])];
      const tokens=[`tipo:${f.tipo}`,...f.seals.map(s=>`selo:${nameKey(s)}`),...f.tema.map(t=>`tema:${t}`),`relacao:${f.stance}`,`liberada:${shared.includes(guild.uuid)?'sim':'nao'}`].join('|');
      const stancePick=readonly?'':`<select class="sy-guild-stance" name="guildStance" data-id="${e(guild.uuid)}" style="--sy-stance:${e(st.color)}" title="Relação com o grupo">${Object.entries(GUILD_STANCES).map(([k,v])=>`<option value="${k}" ${f.stance===k?'selected':''}>${v.label}</option>`).join('')}</select>`;
      const abilChips=`<div class="sy-guild-abils">${Object.entries(abilityLabels).map(([key,label])=>`<span class="sy-guild-abil sy-abil-${key}"><b>${e(label)}</b>${e(system.abilities?.[key]?.value??'—')}</span>`).join('')}</div>`;
      const isArchived=archived.has(guild.uuid);
      const protection=guildProtectionReasons(guild,resolve),daMesa=mesa.has(guild.uuid);
      // a guilda do grupo não se guarda por engano: nem aparece o botão
      const archiveBtn=readonly?'':(daMesa?`<span class="sy-guild-mesa" title="${e(protection.join(' + '))}">★ da mesa</span>`:button('guild-archive',`${guild.uuid}|${isArchived?'off':'on'}`,isArchived?'↩ Pôr em jogo':'📦 Guardar'));
      return `<article class="sy-library-card sy-guild-card sy-guild-${f.kind} ${isArchived?'is-archived':''}" style="--sy-stance:${e(st.color)};--sy-kind:${e(kindColor)}" data-search="${e(nameKey(`${guild.name} ${motto} ${f.ap.creator??''} ${f.ap.description??''}`))}" data-category="${e(tokens)}"><div class="sy-library-card-content"><div class="sy-guild-head"><i class="fa-solid ${f.kind==='hansa'?'fa-flag':'fa-landmark'} sy-guild-icon" title="${f.kind==='hansa'?'Hansa (independente)':'Guilda (oficial)'}" aria-hidden="true"></i><div class="sy-guild-head-txt"><small><span class="sy-guild-kind">${f.kind==='hansa'?'Hansa':'Guilda'}</span> · Nível ${e(nivel)} · ${membros} membro(s) · <span class="sy-guild-rel" style="--sy-stance:${e(st.color)}">${e(st.label)}</span>${isArchived?' · <span class="sy-guild-archived-tag">arquivada</span>':''}</small><h3>${e(guild.name)}</h3></div>${selosCard.length?`<div class="sy-guild-seals">${selosCard.map(sealImg).join('')}</div>`:''}</div>${f.ap.symbol?`<p class="sy-guild-symbol"><i class="fa-solid fa-stamp"></i> ${e(f.ap.symbol)}</p>`:''}${motto?`<p class="sy-guild-motto">${e(motto)}</p>`:''}${f.tema.length?`<div class="sy-guild-temas">${f.tema.map(t=>`<span class="sy-guild-tema sy-tema-${t}">${e(({comercio:'Comércio',contrabando:'Contrabando',informacao:'Informação',militar:'Militar',arcano:'Arcano',maritimo:'Marítimo'})[t]||t)}</span>`).join('')}</div>`:''}${abilChips}<div class="sy-library-tabs">${stancePick}${button('guild-open',guild.uuid,'Abrir ficha')}${archiveBtn}</div></div></article>`;
    }).join('');
    const header=this.panelHeader({tabs:archiveTabs,actions:archiveActions,search:this.searchControl('Buscar por nome, criador ou descrição'),filters:facetsHtml});
    return `<p>Guildas e Hansas registradas como fichas nativas do Skyfall.</p>${aba==='guardadas'?'<p class="sy-note">Guardadas ficam fora do caminho, com membros e ficha intactos. "↩ Pôr em jogo" traz de volta.</p>':''}${header}${this.sizeControl('guild')}<div class="sy-library-grid sy-guild-grid" ${this.gridStyle('guild')}>${cards||'<p class="sy-library-deferred">Nenhuma guilda disponível.</p>'}</div>`;
  }
  /** O que o NPC carrega de fato na ficha — itens e dinheiro — pra não precisar abrir a ficha só pra ver. */
  npcInventory(actor){
    const TIPOS={weapon:'Arma',armor:'Armadura',clothing:'Vestimenta',equipment:'Equipamento',consumable:'Consumível',loot:'Item',sigil:'Sigilo',seal:'Selo'};
    const itens=Array.from(actor?.items??[]).filter(item=>TIPOS[item.type]&&item.name!=='Ataque desarmado'&&item.system?.natural!==true);
    const bolsa=actor?.system?.currency??{},moeda=walletTotal(bolsa);
    const linhas=sortByName(itens).map(item=>{
      const qtd=Number(item.system?.quantity)||1;
      return `<div><span>${item.img&&!/mystery-man|svg\/(item|blank)/.test(String(item.img))?`<img class="sy-inv-img" src="${e(item.img)}" alt="" loading="lazy">`:''}<b>${e(item.name)}</b>${qtd>1?` ×${qtd}`:''}</span><small>${e(TIPOS[item.type])}</small></div>`;
    }).join('');
    const dinheiro=moeda?`<div class="sy-npc-money"><span><i class="fa-solid fa-coins" aria-hidden="true"></i><b>Dinheiro na ficha</b></span><small>${e(Number(bolsa.k)||0)} K$ · ${e(Number(bolsa.p)||0)} P$ · ${e(Number(bolsa.t)||0)} T$</small></div>`:'';
    return `<div class="sy-npc-inventory">${linhas}${dinheiro}${!linhas&&!dinheiro?'<small>Nada na ficha.</small>':''}</div><p class="sy-note">Itens e dinheiro são lidos da ficha do Skyfall; para mudar as posses, abra a ficha.</p>`;
  }
  renderNpcEditor(actor){
    if(!actor)return '';const flag=npcFlag(actor)??adoptNpcFlag(actor);
    const role=NPC_ROLES[this.state.npcEditRole]?this.state.npcEditRole:flag.role;
    const suggested=!flag.placeId?inferPlaceId(actor):null,suggestedPlace=this.catalogPlaces.find(place=>place.id===suggested);
    const stock=flag.shop?.stock??[],compendium=String(this.game.settings?.get?.(MODULE_ID,ITEM_COMPENDIUM_KEY)||'');
    const catalogItems=sortByName((this.catalog?.items??[]).filter(item=>String(item.uuid).startsWith('Compendium.')&&['weapon','armor','clothing','equipment','consumable','loot'].includes(item.type)));
    const marked=sortByName(this.npcActors().filter(item=>item.uuid!==actor.uuid)),links=this.npcLinks;
    const linkRows=links.map((link,index)=>({link,index})).filter(({link})=>link.from===actor.uuid||link.to===actor.uuid).map(({link,index})=>`<div><span>${e(NPC_LINK_TYPES[link.type])} · ${e(link.from===actor.uuid?link.to:link.from)}${link.note?` · ${e(link.note)}`:''}</span>${button('npc-link-remove',String(index),'Remover')}</div>`).join('');
    const suggestions=linksFromBio(actor,marked).filter(suggestion=>!links.some(link=>link.from===actor.uuid&&link.type===suggestion.type&&(link.to===suggestion.to||suggestion.ambiguous?.some(item=>item.uuid===link.to))));
    const suggestionRows=suggestions.map((suggestion,index)=>`<div class="sy-npc-suggestion" data-link-type="${e(suggestion.type)}"><span>${suggestion.ambiguous?`⚠ Vários NPCs chamados “${e(suggestion.targetName)}”: escolha qual`:`${e(NPC_LINK_TYPES[suggestion.type])} ${e(suggestion.targetName)}`} <small>· detectado na bio</small></span>${suggestion.ambiguous?`<select name="npcLinkSuggestion">${suggestion.ambiguous.map(item=>`<option value="${e(item.uuid)}">${e(item.name)} · ${e(item.folder?.name??item.id)}</option>`).join('')}</select>`:`<input type="hidden" name="npcLinkSuggestion" value="${e(suggestion.to)}">`}${button('npc-link-suggest',actor.id,'Confirmar')}</div>`).join('');
    const roleOptions=Object.entries(NPC_ROLES).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,label])=>`<option value="${id}" ${role===id?'selected':''}>${label}</option>`).join('');
    const placeId=this.state.npcEditPlace!=null?this.state.npcEditPlace:flag.placeId;
    const placeRegionId=this.catalogPlaces.find(place=>place.id===placeId)?.regionId;
    const regionId=placeRegionId||(this.state.npcEditRegion!=null?this.state.npcEditRegion:flag.regionId);
    const regionOptions=sortByName(this.catalogRegions).map(region=>`<option value="${e(region.id)}" ${regionId===region.id?'selected':''}>${e(region.name)}</option>`).join('');
    // com a região escolhida, listar Opath inteira só atrapalha: fica só o que é daquela região
    const placePool=regionId?this.catalogPlaces.filter(place=>place.regionId===regionId):this.catalogPlaces;
    const ehCidade=place=>/cidade|capital|vila|porto/i.test(nameKey(place.kind));
    const placeGroup=(label,cidades)=>{const list=sortByName(placePool.filter(place=>ehCidade(place)===cidades));return list.length?`<optgroup label="${e(label)}">${list.map(place=>`<option value="${e(place.id)}" ${placeId===place.id?'selected':''}>${e(place.name)}${cidades?'':` · ${e(place.kind)}`}</option>`).join('')}</optgroup>`:'';};
    const placeOptions=`${placeGroup('Cidades principais',true)}${placeGroup('Outros locais',false)}`;
    // O editor só oferece mapas atribuídos a localidades desta região.
    const mappedPlaces=sortByName(this.catalogPlaces.filter(place=>place.regionId===regionId&&this.placeScenes[place.id]));
    const sceneIds=[...new Set(mappedPlaces.map(place=>this.placeScenes[place.id]))];
    const allScenes=Array.from(this.game.scenes??[]);
    const sceneOptions=sceneIds.map(sid=>allScenes.find(s=>s.id===sid)).filter(Boolean).map(s=>`<option value="${e(s.id)}" ${flag.sceneId===s.id?'selected':''}>${e(mappedPlaces.filter(place=>this.placeScenes[place.id]===s.id).map(place=>place.name).join(', '))} · ${e(s.name)}</option>`).join('');
    const guilds=this.guildActors(),guildLabel=npcGuildLabel(flag,guilds);
    const guildOptions=guilds.map(guild=>`<option value="${e(guild.uuid)}" ${flag.guildUuid===guild.uuid?'selected':''}>${e(guild.name)}</option>`).join('');
    const organizationOptions=this.catalogOrganizations.map(org=>`<option value="${e(org.id)}" ${flag.organizationId===org.id?'selected':''}>${e(org.name)}</option>`).join('');
    const portrait=this.image('npc',actor.name,actor.img,'icons/svg/mystery-man.svg');
    const region=this.catalogRegions.find(entry=>entry.id===regionId),regionImage=region?this.image('region',region.id,'','icons/svg/mountain.svg'):null;
    const regionIcon=region?`<span class="sy-npc-editor-region" style="--sy-region:${e(this.regionColor(regionId))}"><img src="${e(this.regionImages[region.id]||regionImage.src)}" alt="" loading="lazy"><b>${e(region.name)}</b></span>`:'';
    const atitudeAtual=flag.shop?.attitude??DEFAULT_ATTITUDE;
    const atitudeSel=`<label>Atitude com o grupo<select name="npcAttitude">${Object.entries(ATTITUDES).map(([id,estilo])=>`<option value="${e(id)}" ${atitudeAtual===id?'selected':''}>${e(estilo.label)} (${estilo.modifier>0?'+':''}${Math.round(estilo.modifier*100)}%)</option>`).join('')}</select><small class="sy-hint-inline">${e(ATTITUDES[atitudeAtual]?.hint??'')}</small></label><label>Ajuste próprio de preço<input type="number" name="npcAttitudeOverride" step="5" placeholder="use o sugerido" value="${flag.shop?.attitudeOverride==null?'':e(Math.round(Number(flag.shop.attitudeOverride)*100))}"><small class="sy-hint-inline">Em %. O livro diz que a atitude mexe no preço, mas não tabela quanto — aqui você manda.</small></label>`;
    const shopFields=role==='merchant'?`${atitudeSel}<label>Margem da loja<input type="number" name="npcMarkup" min="0.1" step="0.1" value="${e(flag.shop?.markup??1)}"></label><label>Apresentação da loja<textarea name="npcShopNote">${e(flag.shop?.note??'')}</textarea><small class="sy-hint-inline sy-secret-warning">${e(SECRET_WARNING)}</small></label>`:`<input type="hidden" name="npcMarkup" value="${e(flag.shop?.markup??1)}"><input type="hidden" name="npcShopNote" value="${e(flag.shop?.note??'')}">`;
    const forgeFields=role==='smith'?`<label class="sy-inline-check"><input type="checkbox" name="npcForgeEnabled" ${flag.forge?.enabled?'checked':''}> Forja habilitada</label><label>Margem da forja<input type="number" name="npcForgeMarkup" min="0.1" step="0.1" value="${e(flag.forge?.markup??1)}"></label>`:`<input type="hidden" name="npcForgeEnabled" value="${flag.forge?.enabled?'on':''}"><input type="hidden" name="npcForgeMarkup" value="${e(flag.forge?.markup??1)}">`;
    return `<section class="sy-library-detail sy-npc-editor" data-npc-editor="${e(actor.id)}"><img class="sy-npc-editor-portrait" src="${e(portrait.src)}" alt="" loading="lazy"${portrait.fallbacks.length?` data-fallback-srcs="${e(portrait.fallbacks.join('||'))}"`:''}><div class="sy-npc-editor-head">${regionIcon}<h3>Editar · ${e(actor.name)}</h3><span class="sy-npc-saved" ${this.state.npcSaved===actor.id?'':'hidden'}>✓ salvo</span>${button('npc-open',actor.id,'Abrir ficha')}${button('npc-close',actor.id,'Fechar edição')}</div>${(npcStatBadges(actor)||npcAspectChips(actor)||guildLabel)?`<div class="sy-npc-editor-summary">${npcStatBadges(actor)}<div class="sy-npc-tags">${this.npcClassBadge(actor)}${this.npcLegacyBadges(actor)}</div><div class="sy-npc-chip-row">${npcAspectChips(actor)}${guildLabel?`<span class="sy-npc-chip sy-npc-chip-guild" title="Guilda / Hansa"><b>Guilda</b>${e(guildLabel)}</span>`:''}</div></div>`:''}${suggestedPlace?`<p class="sy-hint"><span>Local sugerido: <strong>${e(suggestedPlace.name)}</strong></span>${button('npc-place-accept',`${actor.id}:${suggestedPlace.id}`,'Usar local sugerido')}</p>`:''}<div class="sy-npc-form"><label>Nome<input name="npcName" value="${e(actor.name)}"></label><label>Papel<select name="npcRole">${roleOptions}</select></label><label>Organização<select name="npcOrganization"><option value="">Nenhuma</option>${organizationOptions}</select><small class="sy-hint-inline">O vínculo só cataloga esta ficha nativa; não copia dados para o QUEDAÇO.</small></label><div class="sy-npc-role2-editor"><span>Papel secundário · jogadores</span>${this.npcRoleSecondaryPicker(actor,this.npcRoleSecondary(actor.uuid))}<small>Você pode corrigir aqui; a marcação mais recente dos jogadores aparece para todos.</small></div><label>Região<select name="npcRegion" ${placeId?'disabled':''}><option value="">Sem região</option>${regionOptions}</select>${placeId?`<small class="sy-hint-inline">Definida pelo local: ${e(this.catalogPlaces.find(p=>p.id===placeId)?.name??'')}</small>`:''}</label><label>Local<select name="npcPlace"><option value="">Sem local</option>${placeOptions}</select>${placeId?'':'<small class="sy-hint-inline">Ao escolher o local, a região é preenchida sozinha.</small>'}</label>${sceneOptions?`<label>Mapa / cena<select name="npcScene"><option value="">— toda a região —</option>${sceneOptions}</select></label>`:`<input type="hidden" name="npcScene" value="${e(flag.sceneId??'')}">`}<label>Guilda / Hansa da mesa<select name="npcGuildUuid"><option value="">Nenhuma ficha vinculada</option>${guildOptions}</select></label><label>Outra Guilda / Hansa<input name="npcGuild" value="${e(flag.guild??'')}" placeholder="Nome livre"></label><label>Nota<textarea name="npcNote">${e(flag.note??'')}</textarea><small class="sy-hint-inline sy-secret-warning">${e(SECRET_WARNING)}</small></label><label>Falas do NPC (uma por linha, até 3)<textarea name="npcDialogue" rows="3" placeholder="Vazio: usa o texto padrão da atitude">${e((flag.dialogue?.lines??[]).join('\n'))}</textarea><small class="sy-hint-inline sy-secret-warning">As falas chegam ao navegador de todos os jogadores. ${e(SECRET_WARNING)}</small></label><label class="sy-inline-check"><input type="checkbox" name="npcDialogueEnabled" ${flag.dialogue?.enabled?'checked':''}> Conversa ao clicar no token (jogadores)</label>${shopFields}${forgeFields}</div>${button('npc-save',actor.id,'Salvar NPC')}${this.npcInventory(actor)}<details class="sy-library-guide"><summary>Loja${stock.length?` · ${stock.length} linha(s)`:''}${(()=>{const f=stock.filter(it=>it.qtyMax!=null&&Number(it.qty||0)<it.qtyMax).length;return f?` · ${f} em falta`:'';})()}</summary><div class="sy-library-share-row">${button('npc-shop-refill',actor.id,'Repor tudo até a capacidade')}${button('npc-shop-stock-locality',actor.id,'Sugerir estoque pela localidade')}</div><table class="sy-shop-table"><thead><tr><th>Item</th><th>Preço</th><th>Tem</th><th>Cap.</th><th>Falta</th><th></th></tr></thead><tbody>${stock.map(item=>{const entry=this.catalog?.entry?.(item.uuid)??this.catalog?.items?.find(i=>i.uuid===item.uuid);const nome=entry?.name??String(item.uuid).split('.').pop();const falta=item.qtyMax!=null?Math.max(0,item.qtyMax-Number(item.qty||0)):null;const id=`${actor.id}|${item.uuid}`;return `<tr class="${falta?'is-falta':''}"><td title="${e(item.uuid)}">${e(nome)}</td><td><input type="number" min="0" name="shopPrice" data-id="${e(id)}" value="${item.price==null?'':e(item.price)}" placeholder="tabela"></td><td class="sy-shop-qty">${item.qty==null?'<small>∞</small>':`${button('npc-stock-minus',id,'−')}<input type="number" min="0" name="shopQty" data-id="${e(id)}" value="${e(item.qty)}">${button('npc-stock-plus',id,'+')}`}</td><td><input type="number" min="0" name="shopQtyMax" data-id="${e(id)}" value="${item.qtyMax==null?'':e(item.qtyMax)}" placeholder="∞"></td><td>${falta?`<b class="sy-shop-falta">${falta}</b>`:'<small>—</small>'}</td><td>${button('npc-stock-save',id,'✓')}${button('npc-stock-remove',id,'×')}</td></tr>`;}).join('')||'<tr><td colspan="6"><small>Loja vazia. Use "Sugerir estoque pela localidade" ou adicione abaixo.</small></td></tr>'}</tbody></table><p class="sy-note">Preço vazio usa o da tabela do livro. Capacidade vazia = estoque sem limite. "Falta" é o que sumiu desde a última reposição.</p><div class="sy-npc-stock-add"><select name="npcStockUuid"><option value="">Adicionar item…</option>${catalogItems.map(item=>`<option value="${e(item.uuid)}">${e(item.name)} · ${e(item.source)}</option>`).join('')}</select><input name="npcStockPrice" type="number" min="0" placeholder="Preço opcional"><input name="npcStockQty" type="number" min="0" placeholder="Qtd. vazia = infinita">${button('npc-stock-add',actor.id,'Adicionar')}</div></details><details class="sy-library-guide"><summary>Criar item tabelado</summary>${compendium?`<div class="sy-npc-new-item"><input name="npcItemName" placeholder="Nome"><select name="npcItemCategory">${[...new Set(BOOK_ITEMS.map(item=>item.category))].map(category=>`<option>${e(category)}</option>`).join('')}</select><input name="npcItemPrice" type="number" min="0" placeholder="Preço em T$"><input name="npcItemVolume" type="number" min="0" step="0.1" placeholder="Volume">${button('npc-create-item',actor.id,'Criar no compêndio e adicionar')}</div>`:'<p class="sy-alert">Configure “Compêndio de itens do QUEDAÇO” para criar itens tabelados. Nenhum item solto de Mundo será criado.</p>'}</details><details class="sy-library-guide"><summary>Vínculos${linkRows?'':' · nenhum'}</summary>${suggestionRows?`<div class="sy-npc-suggestions"><strong>Detectados na bio</strong>${suggestionRows}</div>`:''}<div class="sy-npc-stock">${linkRows||'<small>Nenhum vínculo.</small>'}</div><div class="sy-npc-link-add"><select name="npcLinkType">${Object.entries(NPC_LINK_TYPES).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select><select name="npcLinkTarget"><option value="">Outro NPC…</option>${marked.map(item=>`<option value="${e(item.uuid)}">${e(item.name)}</option>`).join('')}</select><input name="npcLinkText" placeholder="Ou nome fora da mesa"><input name="npcLinkNote" placeholder="Nota opcional">${button('npc-link-add',actor.id,'Adicionar vínculo')}</div></details></section>`;
  }
  /**
   * T11: a aba Mapas passa a usar o MESMO cartão das outras abas. Antes esta lista era
   * uma terceira renderização — botão com avatar pequeno e só o papel —, então o NPC
   * aparecia com menos informação e em outro tamanho dependendo de onde se olhava.
   * T6: com o cartão de verdade vieram também os filtros de papel e legado.
   */
  npcsForLocation(regionId,placeId=null,readonly=false){
    const shared=this.shared.npcs;
    const matches=this.npcActors().filter(actor=>{const flag=npcFlag(actor)??adoptNpcFlag(actor),actorRegion=flag.regionId||this.catalogPlaces.find(place=>place.id===flag.placeId)?.regionId||inferRegionId(actor);return placeId?flag.placeId===placeId:actorRegion===regionId;}).filter(actor=>!readonly||shared.includes(actor.uuid));
    if(!matches.length)return '';
    const papelFiltro=NPC_ROLES[this.state.localNpcRole]?this.state.localNpcRole:'all';
    const legadoFiltro=this.state.localNpcLegacy??'all';
    const legadoDe=actor=>this.npcLegacy(actor).legacy||'';
    const visiveis=matches.filter(actor=>{
      const flag=npcFlag(actor)??adoptNpcFlag(actor);
      if(papelFiltro!=='all'&&flag.role!==papelFiltro)return false;
      return legadoFiltro==='all'||legadoDe(actor)===legadoFiltro;
    });
    // as opções saem de quem está neste lugar; filtro que não filtra nada só atrapalha
    const papeis=[...new Set(matches.map(actor=>(npcFlag(actor)??adoptNpcFlag(actor)).role).filter(role=>NPC_ROLES[role]))].sort((a,b)=>NPC_ROLES[a].localeCompare(NPC_ROLES[b],'pt-BR'));
    const legados=[...new Set(matches.map(legadoDe).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const opcao=(valor,rotulo,atual)=>`<option value="${e(valor)}" ${atual===valor?'selected':''}>${e(rotulo)}</option>`;
    const selPapel=`<label>Papel<select name="localNpcRole"><option value="all">Todos</option>${papeis.map(role=>opcao(role,NPC_ROLES[role],papelFiltro)).join('')}</select></label>`;
    const selLegado=legados.length>1?`<label>Legado<select name="localNpcLegacy"><option value="all">Todos</option>${legados.map(nome=>opcao(nome,nome,legadoFiltro)).join('')}</select></label>`:'';
    const filtros=(papeis.length>1||legados.length>1)?`<div class="sy-location-npc-filters">${selPapel}${selLegado}</div>`:'';
    const cartoes=visiveis.map(actor=>this.npcCard(actor,{readonly,compact:true})).join('')||'<p class="sy-library-deferred">Nenhum NPC com esse filtro neste local.</p>';
    const contagem=visiveis.length!==matches.length?` ${visiveis.length} de ${matches.length}`:` ${matches.length}`;
    return `<section class="sy-location-npcs"><h4>NPCs ·${contagem}</h4>${filtros}<div class="sy-library-grid sy-npc-grid" ${this.gridStyle('npc')}>${cartoes}</div></section>`;
  }
  card(entry,op,share=null){
    const kind=op==='region'?'region':'place',explicit=op==='region'?this.regionImages[entry.id]:this.placeImages[entry.id],resolved=this.image(kind,entry.id,'',kind==='region'?'icons/svg/mountain.svg':'icons/svg/village.svg'),image=explicit||resolved.src,fallBacks=explicit?[resolved.src,...resolved.fallbacks]:resolved.fallbacks;
    const regionId=op==='region'?entry.id:entry.regionId;
    return `<article class="sy-library-card sy-region-card" style="--sy-region:${e(this.regionColor(regionId))}" data-search="${e(nameKey([entry.name,entry.kind,entry.summary,...(entry.highlights??[])].join(' ')))}" data-category="${e(entry.regionId??'')}">${cardFigure(image,entry.name,'wide',fallBacks)}<div class="sy-library-card-content"><small>${e(entry.kind??'Região')} · p. ${entry.page}</small><h3>${e(entry.name)}</h3><p>${e(entry.summary)}</p>${button(op,entry.id,op==='region'?'Explorar região':'Abrir local')}</div></article>`;
  }
  scenePicker(place){
    const linked=this.placeScenes[place.id],scenes=Array.from(this.game.scenes??[]);
    const actions=linked?`<div class="sy-library-share-row">${button('open-scene',linked,'Abrir cena')}${button('activate-scene',linked,'Ativar para os jogadores')}${button('scene',`${place.id}:`,'Desvincular')}</div>`:'';
    const grid=scenes.length?`<div class="sy-scene-grid">${scenes.map(s=>`<button class="sy-scene-pick ${linked===s.id?'is-on':''}" data-op="lib-scene" data-id="${e(place.id)}:${e(s.id)}"><img src="${e(s.thumb||s.background?.src||'')}" alt="" loading="lazy"><span>${e(s.name)}</span></button>`).join('')}</div>`:'<small>Nenhuma cena criada na mesa.</small>';
    return `<details class="sy-library-guide"><summary>Mapa/cena vinculada${linked?` — ${e(scenes.find(s=>s.id===linked)?.name??'cena')}`:''}</summary>${actions}${grid}</details>`;
  }
  regionScenePicker(region,gm=false){
    const linked=Array.isArray(this.regionScenes[region.id])?this.regionScenes[region.id]:[];
    const scenes=Array.from(this.game.scenes??[]),named=linked.map(id=>scenes.find(scene=>scene.id===id)).filter(Boolean);
    if(!gm)return named.length?`<section class="sy-region-scenes"><h4>Mapas desta região</h4><div class="sy-region-carousel">${named.map(scene=>`<button class="sy-region-slide" data-op="lib-open-scene" data-id="${e(scene.id)}" title="${e(scene.name)}"><img src="${e(scene.thumb||scene.background?.src||'')}" alt="" loading="lazy"><span>${e(scene.name)}</span></button>`).join('')}</div></section>`:'';
    const rows=named.length?`<div class="sy-region-scene-list">${named.map(scene=>`<div><strong>${e(scene.name)}</strong>${button('open-scene',scene.id,'Abrir')}${button('activate-scene',scene.id,'Ativar p/ jogadores')}${button('region-scene',`${region.id}:${scene.id}`,'Desvincular')}</div>`).join('')}</div>`:'<small>Nenhuma cena vinculada a esta região.</small>';
    const grid=scenes.length?`<div class="sy-scene-grid">${scenes.map(scene=>`<button class="sy-scene-pick ${linked.includes(scene.id)?'is-on':''}" data-op="lib-region-scene" data-id="${e(region.id)}:${e(scene.id)}"><img src="${e(scene.thumb||scene.background?.src||'')}" alt="" loading="lazy"><span>${e(scene.name)}</span></button>`).join('')}</div>`:'<small>Nenhuma cena criada na mesa.</small>';
    return `<details class="sy-library-guide"><summary>Cenas da região${named.length?` — ${named.length} vinculada(s)`:''}</summary><p class="sy-note">Vincule quantas cenas quiser a uma região; os jogadores veem os botões de abrir quando a região está liberada.</p>${rows}${grid}</details>`;
  }
  mapIndexBanner(interactive){
    const pins=interactive?this.campaignRegions().filter(r=>Array.isArray(r.hotspot)).map(r=>`<button class="sy-map-pin" data-op="lib-region" data-id="${e(r.id)}" style="left:${r.hotspot[0]}%;top:${r.hotspot[1]}%"><span>${e(r.name)}</span></button>`).join(''):'';
    return `<div class="sy-map-wrap"><img class="sy-map-banner" src="${e(this.resolvedMapImage)}" alt="Mapa de Opath" loading="lazy">${pins}</div>`;
  }
  placeMarkerPosition(place,index,total){
    if(Array.isArray(place.hotspot))return place.hotspot;
    const region=this.catalogRegions.find(entry=>entry.id===place.regionId);if(region?.capital===place.id)return [50,50];
    const siblings=this.catalogPlaces.filter(entry=>entry.regionId===place.regionId&&entry.id!==region?.capital),position=Math.max(0,siblings.findIndex(entry=>entry.id===place.id)),count=Math.max(1,siblings.length);
    const angle=-Math.PI*.9+(Math.PI*1.8*(count===1?.5:position/(count-1))),radius=count<=4?24:34;
    return [50+Math.cos(angle)*radius,52+Math.sin(angle)*radius*.68];
  }
  renderDynamicMap(readonly=false){
    const state=this.state.map??{scale:1,tx:0,ty:0,focus:null},shared=this.shared.map,placeIds=this.sharedPlaceIds();
    const campaignRegions=this.campaignRegions(),campaignPlaces=this.campaignPlaces();
    const focus=campaignRegions.find(region=>region.id===state.focus),place=campaignPlaces.find(entry=>entry.id===this.state.place);
    const regions=(readonly?campaignRegions.filter(region=>shared.includes(region.id)):campaignRegions).filter(region=>Array.isArray(region.hotspot));
    const layer=state.layer??'auto',hidden=this.mapHidden;
    const layerLets=kind=>{const l=placeLayer(kind);if(layer==='all'||layer==='auto')return true;if(layer==='cities')return l==='cidade';if(layer==='marks')return l==='marco';if(layer==='falls')return l==='queda';return false;};
    // mapHidden (Quedas nascem ocultas) só vale nas vistas auto/tudo. Ao escolher uma
    // camada de propósito (Cidades/Marcos/Quedas) os pinos daquela camada aparecem mesmo ocultos.
    const respectHidden=layer==='auto'||layer==='all';
    const placeVisible=entry=>layerLets(entry.kind)&&(!respectHidden||!hidden.has(entry.id))&&(!readonly||placeIds.has(entry.id));
    const places=focus?campaignPlaces.filter(entry=>entry.regionId===focus.id&&placeVisible(entry)):[];
    const showRegions=!focus&&(layer==='regions'||layer==='all'||(layer==='auto'&&state.scale<1.6)),showCities=!focus&&layer!=='regions'&&(layer!=='auto'||state.scale>=1.6);
    const globalPlaces=showCities?campaignPlaces.filter(placeVisible):[];
    const regionPins=showRegions?regions.map(region=>{const point=resolveHotspot(this.mapHotspots,'regions',region.id,region.hotspot);return `<button class="sy-map-marker ${state.movingPins?'is-movable':''}" data-pin-kind="regions" data-pin-id="${e(region.id)}" data-op="lib-map-focus" data-id="${e(region.id)}" style="--sy-region:${e(this.regionColor(region.id))};left:${point[0]}%;top:${point[1]}%" title="${state.movingPins?'Arraste para reposicionar':`Explorar ${e(region.name)}`}"><span>${e(region.name)}</span></button>`;}).join(''):'';
    const shownPlaces=focus?places:globalPlaces;
    const placePins=shownPlaces.map((entry,index)=>{let fallback;if(focus)fallback=this.placeMarkerPosition(entry,index,shownPlaces.length);else{const region=this.catalogRegions.find(item=>item.id===entry.regionId),siblings=this.catalogPlaces.filter(item=>item.regionId===entry.regionId),local=this.placeMarkerPosition(entry,siblings.indexOf(entry),siblings.length),base=region?.hotspot??[50,50];fallback=[Math.max(1,Math.min(99,base[0]+(local[0]-50)*.18)),Math.max(1,Math.min(99,base[1]+(local[1]-50)*.18))];}const [x,y]=resolveHotspot(this.mapHotspots,'places',entry.id,fallback);return `<button class="sy-map-marker sy-map-marker-place ${state.movingPins?'is-movable':''} ${this.state.place===entry.id?'is-current':''}" data-pin-kind="places" data-pin-id="${e(entry.id)}" data-op="lib-place" data-id="${e(entry.id)}" style="--sy-region:${e(this.regionColor(entry.regionId))};left:${x}%;top:${y}%" title="Abrir ${e(entry.name)}"><span>${e(entry.name)}</span></button>`;}).join('');
    const regionImage=focus?(this.regionImages[focus.id]||this.image('region',focus.id,'','').src):null;
    const images=`<img class="sy-map-image sy-map-image-base ${regionImage?'is-faded':''}" src="${e(this.resolvedMapImage)}" alt="Mapa de Opath" draggable="false">${regionImage?`<img class="sy-map-image sy-map-image-region" src="${e(regionImage)}" alt="Mapa de ${e(focus.name)}" draggable="false">`:''}`;
    const transform=`translate(${Number(state.tx)||0}px,${Number(state.ty)||0}px) scale(${Number(state.scale)||1})`;
    const controls=`<div class="sy-map-controls"><div class="sy-map-zoom" aria-label="Controles do mapa">${button('map-zoom','in','+')} ${button('map-zoom','out','−')} ${button('map-reset','','Reenquadrar')}${readonly?'':button('map-pins','',state.movingPins?'✓ Movendo pinos':'Mover pinos')}</div><div class="sy-map-layers" aria-label="Camadas">${[['auto','Automático'],['regions','Regiões'],['cities','Cidades'],['marks','Marcos'],['falls','Quedas'],['all','Tudo']].map(([id,label])=>`<button data-op="lib-map-layer" data-id="${id}" aria-current="${layer===id?'page':'false'}">${label}</button>`).join('')}</div><div class="sy-map-breadcrumb" aria-label="Localização no mapa">${button('map-reset','','Opath')}${focus?`<span aria-hidden="true">›</span><strong>${e(focus.name)}</strong>`:''}${place?`<span aria-hidden="true">›</span><strong>${e(place.name)}</strong>`:''}</div></div>`;
    const viewport=`<div class="sy-map-viewport" data-map-viewport><div class="sy-map-world" style="transform:${e(transform)}">${images}${regionPins}${placePins}</div>${controls}</div>`;
    let detail='';
    if(place&&(!readonly||placeIds.has(place.id))){const scene=this.placeScenes[place.id];detail=`<div class="sy-map-drawer">${this.placeDetail(place,!readonly)}${readonly?(scene?`<div class="sy-library-share-row">${button('open-scene',scene,'Abrir cena vinculada')}</div>`:''):this.scenePicker(place)}</div>`;}
    else if(focus&&(!readonly||shared.includes(focus.id)))detail=`<div class="sy-map-drawer">${this.regionDetail(focus,!readonly)}${places.length?'<p class="sy-note">Escolha um pino de local no mapa para abrir seus detalhes.</p>':''}</div>`;
    const atlas=readonly?'':this.renderAtlas();
    const solo=!detail&&!atlas;
    return `<div class="sy-map-layout ${solo?'sy-map-layout-solo':''}">${viewport}${solo?'':`<div class="sy-map-side">${atlas}${detail||''}</div>`}</div>`;
  }
  atlasPinIcon(id){const off=this.mapHidden.has(id);return `<button class="sy-atlas-icon" data-op="lib-map-hide" data-id="${e(id)}:${off?'show':'hide'}" title="${off?'Mostrar o pino no mapa':'Ocultar o pino do mapa'}"><i class="fa-solid ${off?'fa-location-dot-slash':'fa-location-dot'}" aria-hidden="true"></i></button>`;}
  renderAtlas(){
    const places=this.campaignPlaces();
    const tree=this.campaignRegions().map(region=>{
      const groups=[['cidade','Cidades'],['marco','Marcos'],['queda','Quedas']].map(([k,label])=>{
        const list=places.filter(p=>p.regionId===region.id&&placeLayer(p.kind)===k);
        return list.length?`<div class="sy-atlas-group"><h6>${label}</h6>${list.map(p=>`<div class="sy-atlas-place"><button data-op="lib-place" data-id="${e(p.id)}">${e(p.name)}</button>${this.atlasPinIcon(p.id)}</div>`).join('')}</div>`:'';
      }).join('');
      return `<details class="sy-atlas-region" style="--sy-region:${e(this.regionColor(region.id))}"><summary><span class="sy-atlas-dot"></span>${e(region.name)}</summary><div class="sy-atlas-region-body"><div class="sy-atlas-row">${button('region-view',region.id,'▶ Abrir região')}${button('map-focus',region.id,'⌖ Focar')}<span class="sy-atlas-hint">alfinete = pino</span></div>${groups||'<small>Sem locais.</small>'}</div></details>`;
    }).join('');
    return `<aside class="sy-atlas">${tree}</aside>`;
  }
  sceneAtlasParentOptions(...args){return immersive.sceneAtlasParentOptions(this,...args);}
  sceneAtlasAddForm(...args){return immersive.sceneAtlasAddForm(this,...args);}
  sceneAtlasFirstScene(...args){return immersive.sceneAtlasFirstScene(this,...args);}
  renderSceneAtlasScene(...args){return immersive.renderSceneAtlasScene(this,...args);}
  renderSceneAtlasPlace(...args){return immersive.renderSceneAtlasPlace(this,...args);}
  renderSceneAtlasEdge(...args){return immersive.renderSceneAtlasEdge(this,...args);}
  renderSceneAtlas(...args){return immersive.renderSceneAtlas(this,...args);}
  explorationButton(...args){return immersive.explorationButton(this,...args);}
  puzzleBoard(...args){return immersive.puzzleBoard(this,...args);}
  renderAtlasPuzzle(...args){return immersive.renderAtlasPuzzle(this,...args);}
  /** O mestre tem duas vistas do Mapa: o mapa de Opath de sempre e o atlas de cenas.
   *  O jogador continua vendo só o mapa. */
  renderMap(readonly=false){
    const focus=this.campaignFocus;if(focus.enabled){this.state.atlasRegion=focus.regionId;this.state.region=focus.regionId;if(this.state.place&&!this.campaignPlaces().some(place=>place.id===this.state.place))this.state.place=null;this.state.map={...this.state.map,focus:focus.regionId};}
    if(readonly)return this.renderMapGeographic(true);
    const atlas=this.state.mapDisplay==='atlas';
    const vista=`<nav class="sy-library-tabs sy-map-display" aria-label="Vista do mapa"><button data-op="lib-map-display" data-id="atlas" aria-current="${atlas?'page':'false'}"><i class="fa-solid fa-sitemap" aria-hidden="true"></i> Mapa Imersivo</button><button data-op="lib-map-display" data-id="geographic" aria-current="${atlas?'false':'page'}"><i class="fa-solid fa-map" aria-hidden="true"></i> Mapa de Opath</button></nav>`;
    return `${vista}${atlas?this.renderSceneAtlas():this.renderMapGeographic(false)}`;
  }
  renderMapGeographic(readonly=false){
    const {mapView,region:regionId,place:placeId}=this.state;
    const region=this.catalogRegions.find(i=>i.id===regionId),place=[...this.catalogPlaces,...BEYOND].find(i=>i.id===placeId);
    if(!readonly&&this.state.regionTakeover&&region&&!place)return this.renderRegionView(region);
    const banner=this.resolvedMapImage&&!regionId&&!placeId?this.mapIndexBanner(!readonly):'';
    if(this.resolvedMapImage){const shareArea='';return `${shareArea}${this.renderDynamicMap(readonly)}`;}
    const fallback=`<p class="${readonly?'sy-library-deferred':'sy-alert'}">${readonly?'O mestre ainda não configurou a imagem do mapa de Opath.':'Configure “Imagem do mapa de Opath” para ativar o visor com pan e zoom. A lista continua disponível abaixo.'}</p>`;
    if(readonly){
      const sharedRegions=this.shared.map,placeIds=this.sharedPlaceIds();
      const visibleRegions=this.catalogRegions.filter(r=>sharedRegions.includes(r.id));
      const loosePlaces=[...this.catalogPlaces,...BEYOND].filter(p=>placeIds.has(p.id)&&(!p.regionId||!sharedRegions.includes(p.regionId))&&!p.parentId);
      if(place&&placeIds.has(place.id)){
        const parent=[...this.catalogPlaces,...BEYOND].find(i=>i.id===place.parentId&&placeIds.has(i.id));
        const scene=this.placeScenes[place.id]?`<div class="sy-library-share-row">${button('open-scene',this.placeScenes[place.id],'Abrir cena vinculada')}</div>`:'';
        return `${fallback}<div class="sy-library-breadcrumb">${button('map','regions','← Voltar')}${region&&sharedRegions.includes(region.id)?button('region',region.id,region.name):''}${parent?button('place',parent.id,parent.name):''}</div>${this.placeDetail(place)}${scene}<div class="sy-library-grid">${[...this.catalogPlaces,...BEYOND].filter(i=>i.parentId===place.id&&placeIds.has(i.id)).map(i=>this.card(i,'place')).join('')}</div>`;
      }
      if(region&&sharedRegions.includes(region.id)){
        const capital=this.catalogPlaces.find(i=>i.id===region.capital);
        const locais=this.catalogPlaces.filter(i=>i.regionId===region.id&&placeIds.has(i.id));
        return `${fallback}${visibleRegions.length+loosePlaces.length>1?button('map','regions','← Tudo que foi liberado'):''}${this.regionDetail(region,false)}${locais.length?`<h3>Cidades e locais</h3><div class="sy-library-grid">${locais.map(i=>this.card(i,'place')).join('')}</div>`:''}`;
      }
      const cards=[...visibleRegions.map(i=>this.card(i,'region')),...loosePlaces.map(i=>this.card(i,'place'))].join('');
      return `${fallback}${banner}<div class="sy-library-grid">${cards||'<p class="sy-library-deferred">O mestre ainda não liberou nenhuma região.</p>'}</div>`;
    }
    const tabs=[['regions','Regiões'],['places','Cidades e locais'],['beyond','Além de Opath'],['scenes','Mapas e cenas'],['encounters','Encontros da região']];
    const shareArea='';
    let body='';
    if(place){
      const parent=[...this.catalogPlaces,...BEYOND].find(i=>i.id===place.parentId);
      body=`<div class="sy-library-breadcrumb">${button('map',mapView,'← Voltar ao índice')}${region?button('region',region.id,region.name):''}${parent?button('place',parent.id,parent.name):''}</div>${this.placeDetail(place,true)}${this.scenePicker(place)}<div class="sy-library-grid">${[...this.catalogPlaces,...BEYOND].filter(i=>i.parentId===place.id).map(i=>this.card(i,'place','map')).join('')}</div>`;
    }else if(region){
      const capital=this.catalogPlaces.find(i=>i.id===region.capital);
      body=`${button('map','regions','← Todas as regiões')}${this.regionDetail(region,true)}<h3>Cidades e locais da região</h3><div class="sy-library-grid">${this.catalogPlaces.filter(i=>i.regionId===region.id).map(i=>this.card(i,'place','map')).join('')}</div><section class="sy-library-deferred"><h4>Mapas, cenas e encontros</h4><p>Reservados para seleção manual do mestre.</p></section>`;
    }else if(mapView==='scenes'||mapView==='encounters')body='<p class="sy-library-deferred">Aguardando a seleção manual do mestre.</p>';
    else{const entries=mapView==='places'?this.catalogPlaces:mapView==='beyond'?BEYOND:this.catalogRegions;body=`${this.filters(mapView==='places'?this.catalogRegions.map(i=>[i.id,i.name]):[],`Buscar ${mapView==='regions'?'região':'local'}`)}<div class="sy-library-grid">${entries.map(i=>this.card(i,mapView==='regions'?'region':'place',mapView==='beyond'?null:'map')).join('')}</div>`;}
    return `${fallback}${banner}<div class="sy-library-share-row">${shareArea}</div><nav class="sy-library-tabs" aria-label="Mapa">${tabs.map(([id,label])=>`<button data-op="lib-map" data-id="${id}" aria-current="${mapView===id?'page':'false'}">${label}</button>`).join('')}</nav>${body}`;
  }
  /** Conferência somente-leitura para fechar uma região antes de usá-la como modelo.
   * Cada lista contém o documento que a Mestra deve completar; nunca cria ou atualiza nada. */
  regionReadiness(region){
    const regionId=region?.id??'';
    const places=this.catalogPlaces.filter(place=>place.regionId===regionId);
    const placeIds=new Set(places.map(place=>place.id));
    const npcs=this.npcActors().map(actor=>({actor,flag:npcFlag(actor)??adoptNpcFlag(actor)})).filter(({actor,flag})=>{
      const actorRegion=flag.regionId||this.catalogPlaces.find(place=>place.id===flag.placeId)?.regionId||inferRegionId(actor);
      return actorRegion===regionId;
    });
    const guilds=this.guildActors();
    const scenes=Array.from(this.game.scenes??[]);
    const scenesById=new Map(scenes.map(scene=>[scene.id,scene]));
    const sceneFor=value=>typeof value==='string'?value:Array.isArray(value)?value[0]:'';
    const missingScenePlaces=places.filter(place=>!scenesById.has(sceneFor(this.placeScenes[place.id])));
    const regionSceneIds=Array.isArray(this.regionScenes[regionId])?this.regionScenes[regionId]:[];
    const scenesOutsideAtlas=[...new Set(regionSceneIds)].filter(id=>{
      const locality=resolveSceneLocality(this.sceneAtlas,id,{includeLegacy:false});
      return locality?.regionId!==regionId;
    }).map(id=>({id,name:scenesById.get(id)?.name??`Cena removida (${id})`}));
    const seedPlaces=new Set(this.rumorSeeds(regionId).map(seed=>seed.placeId).filter(Boolean));
    const writtenPlaces=new Set((this.regionRumors[regionId]??[]).map(rumor=>rumor.placeId).filter(Boolean));
    const localitiesWithoutRumor=places.filter(place=>npcs.some(({flag})=>flag.placeId===place.id)&&!seedPlaces.has(place.id)&&!writtenPlaces.has(place.id));
    const list=predicate=>npcs.filter(predicate).map(row=>row.actor);
    return {
      noLegacy:list(({actor})=>!this.npcLegacy(actor).legacy),
      noHeritage:list(({actor})=>!this.npcLegacy(actor).heritage),
      noPlace:list(({flag})=>!placeIds.has(flag.placeId)),
      noGuild:list(({flag})=>!npcGuildLabel(flag,guilds).trim()),
      placeholderPortrait:list(({actor})=>/mystery-man(?:\.svg)?(?:$|[?#])/i.test(String(actor.img??''))),
      merchantEmptyStock:list(({flag})=>flag.role==='merchant'&&!(Array.isArray(flag.shop?.stock)&&flag.shop.stock.length)),
      missingScenePlaces,
      scenesOutsideAtlas,
      localitiesWithoutRumor
    };
  }
  renderRegionReadiness(region){
    const report=this.regionReadiness(region);
    const npcLinks=actors=>actors.map(actor=>button('npc-edit',actor.id,actor.name)).join('');
    const placeLinks=places=>places.map(place=>button('place',place.id,place.name)).join('');
    const sceneLinks=scenes=>scenes.map(scene=>button('open-scene',scene.id,scene.name)).join('');
    const rows=[
      ['NPC sem legado',report.noLegacy,npcLinks],['NPC sem herança',report.noHeritage,npcLinks],
      ['NPC sem local',report.noPlace,npcLinks],['NPC sem guilda',report.noGuild,npcLinks],
      ['NPC com retrato provisório',report.placeholderPortrait,npcLinks],['Mercador com estoque vazio',report.merchantEmptyStock,npcLinks],
      ['Localidade sem cena',report.missingScenePlaces,placeLinks],['Cena regional fora do Mapa Imersivo',report.scenesOutsideAtlas,sceneLinks],
      ['Localidade com NPC sem rumor possível',report.localitiesWithoutRumor,placeLinks]
    ];
    const pending=rows.reduce((total,[,entries])=>total+entries.length,0);
    const row=([label,entries,links])=>`<li class="sy-region-readiness-row ${entries.length?'is-pending':'is-ready'}"><strong>${e(label)}</strong><span>${entries.length}</span>${entries.length?`<div>${links(entries)}</div>`:'<small>pronto</small>'}</li>`;
    return `<section class="sy-region-readiness"><header><div><small>CONFERÊNCIA DA REGIÃO</small><h3>${pending?'Pendências para o modelo':'Região pronta para servir de modelo'}</h3></div><span class="sy-region-readiness-badge ${pending?'is-pending':'is-ready'}">${pending?`${pending} pendência${pending===1?'':'s'}`:'✓ pronta'}</span></header><p>Listas de leitura: clique num NPC para editar a ficha, numa localidade para abri-la ou numa cena para conferi-la.</p><ul>${rows.map(row).join('')}</ul></section>`;
  }
  renderRegionView(region){
    const resolved=this.image('region',region.id,'','icons/svg/mountain.svg');
    const heroImg=this.regionImages[region.id]||resolved.src;
    const scenes=Array.from(this.game.scenes??[]);
    const linkedIds=Array.isArray(this.regionScenes[region.id])?this.regionScenes[region.id]:[];
    const linked=linkedIds.map(id=>scenes.find(s=>s.id===id)).filter(Boolean);
    const mainId=this.regionMainScene[region.id]&&linkedIds.includes(this.regionMainScene[region.id])?this.regionMainScene[region.id]:(linkedIds[0]||null);
    const sel=this.state.regionScene;
    const selId=sel&&sel!=='__none__'&&linkedIds.includes(sel)?sel:null;
    const selNone=sel==='__none__';
    const selScene=selId?scenes.find(s=>s.id===selId):null;
    const color=this.regionColor(region.id);
    const heroSrc=(selScene&&(selScene.thumb||selScene.background?.src))||(mainId&&(scenes.find(s=>s.id===mainId)?.thumb||scenes.find(s=>s.id===mainId)?.background?.src))||heroImg;
    // NPCs da região (ou do mapa selecionado / sem cena)
    const regionNpcs=this.npcActors().filter(a=>{const f=npcFlag(a)??adoptNpcFlag(a);const rid=f.regionId||this.catalogPlaces.find(p=>p.id===f.placeId)?.regionId||inferRegionId(a);return rid===region.id;});
    const bySceneNpcs=selId?regionNpcs.filter(a=>(npcFlag(a)??adoptNpcFlag(a)).sceneId===selId)
      :selNone?regionNpcs.filter(a=>!(npcFlag(a)??adoptNpcFlag(a)).sceneId)
      :regionNpcs;
    const roleFilter=this.state.regionNpcRoleFilter||'all';
    const listNpcs=roleFilter==='all'?bySceneNpcs:bySceneNpcs.filter(a=>(npcFlag(a)??adoptNpcFlag(a)).role===roleFilter);
    const npcRows=listNpcs.map(a=>this.regionNpcCard(a,region)).join('')||'<p class="sy-library-deferred">Nenhum NPC nesta seleção.</p>';
    const semCena=regionNpcs.filter(a=>!(npcFlag(a)??adoptNpcFlag(a)).sceneId).length;
    const roleOptions=Object.entries(NPC_ROLES).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,label])=>`<option value="${e(id)}" ${roleFilter===id?'selected':''}>${label}</option>`).join('');
    const npcRoleFilter=bySceneNpcs.length>4?`<select class="sy-region-npc-rolefilter" name="regionNpcRole"><option value="all">Todos os papéis</option>${roleOptions}</select>`:'';
    // carrossel de mapas: [Todos] [cenas…] [Sem cena]
    const slideScene=s=>`<button class="sy-region-slide ${selId===s.id?'is-sel':''} ${mainId===s.id?'is-main':''}" data-op="lib-region-scene-sel" data-id="${e(region.id)}:${e(s.id)}" title="${e(s.name)}"><img src="${e(s.thumb||s.background?.src||'')}" alt="" loading="lazy"><span>${mainId===s.id?'★ ':''}${e(s.name)}</span></button>`;
    const slidePseudo=(id,label,on)=>`<button class="sy-region-slide sy-slide-pseudo ${on?'is-sel':''}" data-op="lib-region-scene-sel" data-id="${e(region.id)}:${id}"><span>${e(label)}</span></button>`;
    const carousel=linked.length?`<div class="sy-region-carousel-wrap">${button('region-carousel','prev','‹','sy-carousel-arrow')}<div class="sy-region-carousel">${slidePseudo('__all__','Todos',!selId&&!selNone)}${linked.map(slideScene).join('')}${slidePseudo('__none__',`Sem cena${semCena?` (${semCena})`:''}`,selNone)}</div>${button('region-carousel','next','›','sy-carousel-arrow')}</div>`:'<p class="sy-note">Nenhum mapa vinculado ainda. Use a aba “Mapas e cenas” abaixo.</p>';
    // aba inferior: rumores
    const rumors=this.regionRumors[region.id]||[];
    const roll=this.state.regionRumorRoll&&this.state.regionRumorRoll.regionId===region.id?this.state.regionRumorRoll:null;
    const rumorRow=r=>this.state.regionRumorEdit===r.id
      ?`<div class="sy-rumor sy-rumor-editing"><textarea name="rumorEditText" data-id="${e(region.id)}|${e(r.id)}" rows="2">${e(r.text)}</textarea><div class="sy-library-share-row">${button('region-rumor-edit-save',`${region.id}|${r.id}`,'Salvar')}${button('region-rumor-edit',r.id,'Cancelar')}</div></div>`
      :`<p class="sy-rumor ${r.shared?'is-shared':''} ${roll&&roll.ids.includes(r.id)?'is-rolled':''}">${e(r.text)} ${button('region-rumor-edit',r.id,'editar')} ${button('region-rumor',`${region.id}|${r.id}|share`,r.shared?'✓ liberado':'liberar')} ${button('region-rumor',`${region.id}|${r.id}|remove`,'×')}</p>`;
    // ganchos montados com os NPCs da região: entram só no sorteio, não viram rumor gravado
    const seeds=this.rumorSeeds(region.id);
    const sorteados=roll?[...rumors,...seeds].filter(r=>roll.ids.includes(r.id)):[];
    const sorteioHtml=roll?`<div class="sy-rumor-roll">${sorteados.length?sorteados.map(r=>`<p class="sy-rumor is-rolled${r.auto?' is-auto':''}">${e(r.text)}${r.auto?`<small> · gancho gerado ${button('region-rumor-keep',`${e(region.id)}|${e(r.id)}`,'guardar como rumor')}</small>`:''}</p>`).join(''):'<small>Nada saiu.</small>'}</div>`:'';
    const rumoresHtml=`<section class="sy-dossier-rumors"><div class="sy-library-share-row">${button('region-rumor-roll',region.id,'🎲 Sortear 1d4 rumores')}${roll?`<small>Saíram ${roll.count} de ${rumors.length+seeds.length} (${rumors.length} seus + ${seeds.length} ganchos)</small>`:''}</div>${sorteioHtml}${rumors.map(rumorRow).join('')||'<small>Nenhum rumor escrito ainda — o sorteio usa os ganchos gerados com os NPCs daqui.</small>'}<div class="sy-dossier-add"><input name="rumorText" placeholder="Novo rumor"><button data-op="lib-region-rumor-add" data-id="${e(region.id)}">Adicionar</button></div></section>`;
    // aba inferior: mapas e cenas
    const sceneFolders=Array.from(this.game.folders??[]).filter(f=>f.type==='Scene');
    const looseScenes=scenes.filter(s=>!s.folder);
    const folderTree=`<details class="sy-library-guide"><summary>Cenas por pasta no Foundry</summary>${sceneFolders.map(f=>`<div class="sy-scene-folder"><strong>${e(f.name)}</strong>${scenes.filter(s=>s.folder?.id===f.id).map(s=>`<button data-op="lib-open-scene" data-id="${e(s.id)}">${e(s.name)}</button>`).join('')||'<small>vazia</small>'}</div>`).join('')}${looseScenes.length?`<div class="sy-scene-folder"><strong>(sem pasta)</strong>${looseScenes.map(s=>`<button data-op="lib-open-scene" data-id="${e(s.id)}">${e(s.name)}</button>`).join('')}</div>`:''}</details>`;
    const grid=scenes.length?`<div class="sy-scene-grid">${scenes.map(s=>`<button class="sy-scene-pick ${linkedIds.includes(s.id)?'is-on':''}" data-op="lib-region-scene" data-id="${e(region.id)}:${e(s.id)}"><img src="${e(s.thumb||s.background?.src||'')}" alt="" loading="lazy"><span>${e(s.name)}</span></button>`).join('')}</div>`:'<small>Nenhuma cena criada na mesa.</small>';
    const mapasHtml=`<section><p class="sy-note">Clique numa cena para vincular/desvincular esta região. “Tornar principal” define a foto grande.</p>${grid}${folderTree}</section>`;
    const tab=this.state.regionTab==='mapas'?'mapas':'rumores';
    const sceneActions=selScene?`<div class="sy-library-share-row">${button('open-scene',selScene.id,`Abrir ${selScene.name}`)}${button('activate-scene',selScene.id,'Ativar p/ jogadores')}${button('region-main-scene',`${region.id}:${selScene.id}`,mainId===selScene.id?'★ Já é o principal':'Tornar principal')}${button('region-scene',`${region.id}:${selScene.id}`,'Desvincular')}</div><div class="sy-region-scene-info"><label>Anotações deste mapa<textarea name="regionSceneInfo" data-id="${e(selScene.id)}" rows="3">${e(this.regionSceneInfo[selScene.id]??'')}</textarea></label>${button('region-scene-info',selScene.id,'Salvar anotação')}</div>`:(mainId?`<div class="sy-library-share-row">${button('open-scene',mainId,'Abrir mapa principal')}</div>`:'');
    const heroSceneId=selScene?.id||mainId||null;
    const heroFigure=`<div class="sy-region-hero">${cardFigure(heroSrc,region.name,'wide',resolved.fallbacks,{op:'region-img',id:region.id})}${heroSceneId?`<button class="sy-region-hero-open" data-op="lib-open-scene" data-id="${e(heroSceneId)}" title="Abrir esta cena"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Abrir</button>`:''}</div>`;
    return `<div class="sy-region-view" style="--sy-region:${e(color)}"><div class="sy-region-top">${button('region-back','','← Voltar')}<h2>${e(region.name)}</h2>${button('region-img',region.id,this.regionImages[region.id]?'Trocar imagem':'Definir imagem')}${this.regionImages[region.id]?button('region-img',`${region.id}:`,'Remover imagem'):''}${button('map-focus',region.id,'⌖ Ver no mapa de Opath')}</div>${this.renderRegionReadiness(region)}<div class="sy-region-body"><div class="sy-region-main">${heroFigure}${sceneActions}<h4>Mapas da região ${selScene?`· ${e(selScene.name)}`:'· principal'}</h4>${carousel}<nav class="sy-library-tabs" aria-label="Detalhe da região">${[['rumores','Rumores'],['mapas','Mapas e cenas']].map(([id,l])=>`<button data-op="lib-region-tab" data-id="${id}" aria-current="${tab===id?'page':'false'}">${l}</button>`).join('')}</nav>${tab==='rumores'?rumoresHtml:mapasHtml}</div><aside class="sy-region-npcs"><h4>NPCs ${selScene?`· ${e(selScene.name)}`:selNone?'· sem cena':'· toda a região'} <span class="sy-region-npc-count">${listNpcs.length}</span></h4>${npcRoleFilter}<p class="sy-note">Use o seletor de cada linha para pôr o NPC num mapa. “Sem cena” lista quem falta.</p><div class="sy-region-npc-list">${npcRows}</div>${this.renderNpcEditor(this.actorById(this.state.npcActor))}</aside></div></div>`;
  }
  regionNpcCard(actor,region){
    const flag=npcFlag(actor)??adoptNpcFlag(actor);
    const sceneIds=Array.isArray(this.regionScenes[region.id])?this.regionScenes[region.id]:[];
    const scenes=Array.from(this.game.scenes??[]);
    const sceneSel=sceneIds.length?`<select class="sy-npc-row-scene" name="npcSceneQuick" data-id="${e(actor.id)}" title="Mapa / cena deste NPC"><option value="">— toda a região —</option>${sceneIds.map(id=>scenes.find(s=>s.id===id)).filter(Boolean).map(s=>`<option value="${e(s.id)}" ${flag.sceneId===s.id?'selected':''}>${e(s.name)}</option>`).join('')}</select>`:'';
    return `<div class="sy-region-npc-item">${this.npcCard(actor,{readonly:false})}${sceneSel}</div>`;
  }
  regionDetail(region,gm=false){
    const resolved=this.image('region',region.id,'','icons/svg/mountain.svg'),img=this.regionImages[region.id]||resolved.src,capital=this.catalogPlaces.find(i=>i.id===region.capital);
    if(!gm)return `<section class="sy-library-detail">${cardFigure(img,region.name,'wide',resolved.fallbacks)}<h3>${e(region.name)}</h3><p class="sy-note">O grupo conhece esta região. Cidades, locais e pessoas aparecem quando a Mestra os libera.</p></section>`;
    const controls=gm?`<div class="sy-library-share-row">${button('region-img',region.id,this.regionImages[region.id]?'Trocar imagem':'Definir imagem')}${this.regionImages[region.id]?button('region-img',`${region.id}:`,'Remover imagem'):''}</div>`:'';
    return `<section class="sy-library-detail">${cardFigure(img,region.name,'wide',resolved.fallbacks,gm?{op:'region-img',id:region.id}:null)}<small>${page(region)}</small><h3>${e(region.name)}</h3><p>${e(region.summary)}</p><h4>Governo</h4><p>${e(region.government)}</p><h4>Comércio</h4><p>${e(region.trade)}</p><h4>Destaques</h4>${chips(region.highlights)}${capital&&(gm||this.sharedPlaceIds().has(capital.id))?button('place',capital.id,`Ir à capital: ${capital.name}`):''}${gm?button('create-merchant',`region:${region.id}`,'Criar mercador itinerante'):''}${this.renderDossier(region,gm)}${this.regionScenePicker(region,gm)}${gm&&this.mapHotspots.regions?.[region.id]?button('map-hotspot-reset',`regions:${region.id}`,'Voltar ao padrão do livro'):''}${controls}</section>`;
  }
  renderDossier(region,gm=false){
    const readonly=!gm,sharedNpcs=this.shared.npcs,sharedMonsters=this.shared.monsters;
    const npcs=this.npcActors().map(a=>{const f=npcFlag(a)??adoptNpcFlag(a);return {id:a.id,name:a.name,img:a.img,uuid:a.uuid,role:f.role,placeId:f.placeId,regionId:f.regionId||this.catalogPlaces.find(p=>p.id===f.placeId)?.regionId||inferRegionId(a),guildUuid:f.guildUuid,guild:f.guild,shared:sharedNpcs.includes(a.uuid)};});
    const quests=this.quests?.available?this.quests.quests():[];
    const monsterCatalog=this.monsterCatalog();
    const {blocks}=regionDossier(region.id,{regions:this.catalogRegions,places:this.catalogPlaces,npcs,monsters:monsterCatalog,quests,monsterHabitats:this.monsterHabitats,rumors:this.regionRumors});
    const audit=[...monsterAudit(this.actors,this.failures,this.loaded),...this.customMonsterAudit()];
    const npcBtn=n=>`<button class="sy-location-npc" data-op="lib-npc-open" data-id="${e(n.id)}" draggable="true" data-drag-actor="${e(n.uuid)}" title="Abrir ficha ou arrastar">${avatarFor(this.image('npc',n.name,n.img,'icons/svg/mystery-man.svg'))}<span><strong>${e(n.name)}</strong>${npcRoleChip(n.role)}</span></button>`;
    const knownNpcs=blocks.knownNpcs.filter(n=>!readonly||n.shared),territoryNpcs=blocks.territoryNpcs.filter(n=>!readonly||n.shared);
    const guilds=guildsForPlace({npcs,guilds:this.guildActors(),regionId:region.id,places:this.catalogPlaces}).filter(guild=>!readonly||this.shared.guilds.includes(guild.uuid));
    const placesHtml=[['cidade','Cidades'],['marco','Marcos'],['queda','Quedas']].map(([k,label])=>{const list=(blocks.places[k]||[]).filter(p=>gm||this.sharedPlaceIds().has(p.id));return list.length?`<div class="sy-dossier-places"><h5>${label}</h5>${list.map(p=>button('place',p.id,p.name)).join('')}</div>`:'';}).join('');
    const anywhere=monsterCatalog.filter(m=>this.monsterAnywhere.has(m.id)&&!blocks.threats.some(t=>t.id===m.id));
    const threats=[...blocks.threats,...anywhere].filter(m=>!readonly||sharedMonsters.includes(m.id));
    const threatCard=m=>{const row=audit.find(a=>a.id===m.id),uuid=row?.matches?.[0]?.uuid,img=this.image('monster',m.name,row?.matches?.[0]?.img,'icons/svg/mystery-man.svg');return `<span class="sy-dossier-threat">${uuid?`<button class="sy-location-npc" data-op="lib-open" data-id="${e(uuid)}" draggable="true" data-drag-actor="${e(uuid)}" title="Abrir ou arrastar">`:'<span class="sy-location-npc">'}${avatarFor(img)}<span><strong>${e(m.name)}</strong><small>ND ${e(m.nd)} · ${e(m.creatureType)}</small></span>${uuid?'</button>':'</span>'}${gm?button('monster-habitat',`${m.id}|${region.id}|off`,'×'):''}</span>`;};
    const addThreat=gm?`<div class="sy-dossier-add"><select name="habitatMonster"><option value="">Adicionar ameaça…</option>${monsterCatalog.filter(m=>!(this.monsterHabitats[m.id]||[]).includes(region.id)).map(m=>`<option value="${e(m.id)}">${e(m.name)} · ND ${e(m.nd)}</option>`).join('')}</select><button data-op="lib-monster-habitat-add" data-id="${e(region.id)}">Incluir</button></div>`:'';
    const rumors=(blocks.rumors||[]).filter(r=>!readonly||r.shared);
    const rumorsHtml=(rumors.length||gm)?`<section class="sy-dossier-rumors"><h4>Rumores</h4>${rumors.map(r=>`<p class="sy-rumor ${r.shared?'is-shared':''}">${e(r.text)}${gm?` ${button('region-rumor',`${region.id}|${r.id}|share`,r.shared?'✓ liberado':'liberar')} ${button('region-rumor',`${region.id}|${r.id}|remove`,'×')}`:''}</p>`).join('')||'<small>Nenhum rumor ainda.</small>'}${gm?`<div class="sy-dossier-add"><input name="rumorText" placeholder="Novo rumor"><button data-op="lib-region-rumor-add" data-id="${e(region.id)}">Adicionar</button></div>`:''}</section>`:'';
    const questsHtml=blocks.quests.length?`<section><h4>Missões abertas</h4><div class="sy-location-npc-list">${blocks.quests.map(q=>`<button data-op="lib-quest-open" data-id="${e(q.id)}" class="sy-dossier-quest">${e(q.name)}</button>`).join('')}</div></section>`:'';
    const faunaHtml=(blocks.fauna||[]).length?`<section><h4>Fauna</h4>${chips(blocks.fauna)}</section>`:'';
    return `<div class="sy-dossier">${placesHtml?`<section><h4>Cidades e locais</h4>${placesHtml}</section>`:''}${faunaHtml}${(threats.length||gm)?`<section><h4>Ameaças</h4><div class="sy-location-npc-list">${threats.map(threatCard).join('')||'<small>Nenhuma ameaça marcada.</small>'}</div>${addThreat}</section>`:''}${questsHtml}${knownNpcs.length?`<section><h4>NPCs conhecidos</h4><div class="sy-location-npc-list">${knownNpcs.map(npcBtn).join('')}</div></section>`:''}${territoryNpcs.length?`<section><h4>NPCs pelo território</h4><div class="sy-location-npc-list">${territoryNpcs.map(npcBtn).join('')}</div></section>`:''}${guilds.length?`<section><h4>Guildas presentes</h4><div class="sy-location-npc-list">${guilds.map(guild=>`<button class="sy-location-npc" data-op="lib-open" data-id="${e(guild.uuid)}">${avatarThumb(guild.img,'icons/svg/village.svg')}<span><strong>${e(guild.name)}</strong><small>Abrir ficha</small></span></button>`).join('')}</div></section>`:''}${rumorsHtml}</div>`;
  }
  placeDetail(place,gm=false){
    const resolved=this.image('place',place.id,'','icons/svg/village.svg'),img=this.placeImages[place.id]||resolved.src;
    const onMap=!this.mapHidden.has(place.id);
    const controls=gm?`<div class="sy-library-share-row">${button('place-img',place.id,this.placeImages[place.id]?'Trocar imagem':'Definir imagem')}${this.placeImages[place.id]?button('place-img',`${place.id}:`,'Remover imagem'):''}${button('map-hide',`${place.id}:${onMap?'hide':'show'}`,onMap?'Ocultar do mapa':'Mostrar no mapa')}</div>`:'';
    return `<section class="sy-library-detail sy-place-detail">${cardFigure(img,place.name,'wide',resolved.fallbacks,gm?{op:'place-img',id:place.id}:null)}<small>${page(place)} · ${e(place.kind??'Local')}</small><h3>${e(place.name)}</h3><p>${e(place.summary)}</p>${place.highlights?.length?`<h4>Destaques</h4>${chips(place.highlights)}`:''}${gm?button('create-merchant',place.id,'Criar mercador típico'):''}${this.npcsForLocation(place.regionId,place.id,!gm)}${gm&&this.mapHotspots.places?.[place.id]?button('map-hotspot-reset',`places:${place.id}`,'Voltar ao padrão do livro'):''}${controls}</section>`;
  }
  searchControl(label='Buscar por nome ou descrição'){
    return `<label class="sy-panel-search-input"><span class="sy-visually-hidden">${e(label)}</span><input name="libraryQuery" type="search" autocomplete="off" placeholder="${e(label)}"></label><small class="sy-library-count" role="status"></small>`;
  }
  panelHeader({tabs='',actions='',search='',filters=''}){
    const top=tabs||actions?`<div class="sy-panel-header-top">${tabs}<div class="sy-panel-header-actions">${actions}</div></div>`:'';
    const searchRow=search?`<div class="sy-panel-search"><strong>Pesquisar</strong><div>${search}</div></div>`:'';
    const filterRow=filters?`<div class="sy-panel-filter"><strong>Filtrar por</strong><div>${filters}</div></div>`:'';
    return `<section class="sy-panel-header">${top}${searchRow}${filterRow}</section>`;
  }
  filters(categories,label='Buscar por nome ou descrição',groups=null){
    const opts=groups?groups.filter(g=>g.items.length).map(g=>`<optgroup label="${e(g.label)}">${g.items.map(([id,name])=>`<option value="${e(id)}">${e(name)}</option>`).join('')}</optgroup>`).join(''):categories.map(([id,name])=>`<option value="${e(id)}">${e(name)}</option>`).join('');
    const hasSelect=groups?groups.some(g=>g.items.length):categories.length;
    const select=hasSelect?`<label class="sy-panel-filter-select"><span class="sy-visually-hidden">${groups?'Filtro':'Categoria'}</span><select name="libraryCategory"><option value="">${groups?'Todos':'Todas'}</option>${opts}</select></label>`:'';
    return `${this.panelHeader({search:this.searchControl(label),filters:select})}<p class="sy-library-no-results" hidden>Nenhuma entrada corresponde aos filtros.</p>`;
  }
  monsterFilters(groups){
    const facets=filterPopover({id:'monsters',count:groups.reduce((sum,group)=>sum+(this.state.monsterFacets[group.facet]??[]).length,0),clear:'<button type="button" class="sy-fpop-clear" data-fpop-clear>Limpar filtros</button>',body:groups.map(group=>{const selected=this.state.monsterFacets[group.facet]??[];return `<fieldset data-monster-facet-group="${e(group.facet)}"><legend>${e(group.label)}</legend><div class="sy-fpop-grid">${group.items.map(([value,label])=>`<label><input type="checkbox" name="monsterFacet" data-monster-facet="${e(group.facet)}" value="${e(value)}" ${selected.includes(value)?'checked':''}>${e(label)}</label>`).join('')}</div></fieldset>`;}).join('')});
    return `${this.panelHeader({search:this.searchControl('Buscar monstro por nome, tipo ou papel'),filters:facets})}<section class="sy-library-no-results sy-generate-monster" hidden><p>Nenhuma ameaça do livro combina com esses filtros.</p>${button('generate-monster','','Gerar um monstro assim')}<small>Depois de gerar, clique em Conferir Foundry novamente.</small></section>`;
  }
  filter(root){
    const query=nameKey(root.querySelector('[name="libraryQuery"]')?.value),category=root.querySelector('[name="libraryCategory"]')?.value??'';
    const facets={};for(const input of root.querySelectorAll('[data-monster-facet]:checked'))(facets[input.dataset.monsterFacet]??=[]).push(input.value);for(const input of root.querySelectorAll('[data-guild-facet]:checked'))(facets[input.dataset.guildFacet]??=[]).push(input.value);
    // "P.I.P.I." vira "p i p i" na normalização; comparar também sem espaço nenhum
    // faz "pipi" achar a guilda, que era o caso que não funcionava.
    const colado=query.replace(/\s+/g,'');
    let count=0;for(const card of root.querySelectorAll('[data-search]')){const tokens=(card.dataset.category??'').split('|'),facetMatch=Object.entries(facets).every(([facet,selected])=>selected.some(value=>tokens.includes(`${facet}:${value}`)));const alvo=card.dataset.search,bate=!query||alvo.includes(query)||alvo.replace(/\s+/g,'').includes(colado);card.hidden=!(bate&&(!category||tokens.includes(category))&&facetMatch);if(!card.hidden)count++;}
    const label=root.querySelector('.sy-library-count');if(label)label.textContent=`${count} entradas`;
    const empty=root.querySelector('.sy-library-no-results');if(empty)empty.hidden=count!==0;
  }
  /** Um botão só, no documento principal. O mesmo monstro costuma existir no Mundo e
   *  no compêndio de Ameaças, e dois "Abrir no Foundry" lado a lado só confundem —
   *  os outros viram uma nota, para a informação não se perder. */
  links(matches){
    if(!matches.length)return '<small>Sem correspondência exata no catálogo acessível.</small>';
    const principal=matches.find(match=>match.source==='Mundo')??matches[0];
    const outros=matches.filter(match=>match!==principal);
    return `<div class="sy-library-links">${button('open',principal.uuid,`Abrir no Foundry · ${principal.source}`)}${outros.length?`<small>Também existe em ${e(outros.map(match=>match.source).join(', '))}.</small>`:''}</div>`;
  }
  /** Regulador de tamanho das miniaturas de uma grade (monstros/itens/guildas/NPCs), com valor lembrado por área. */
  cardSize(area){return Math.min(420,Math.max(140,Number(this.state[`${area}CardSize`])||270));}
  /** Regulador de miniatura: encostado à direita, compacto e sem número de pixel
   *  cru na tela — quem olha pensa em "quantos cabem por linha", não em 270px. */
  sizeControl(area){
    const size=this.cardSize(area);
    return `<div class="sy-card-size"><label title="Tamanho dos cartões"><i class="fa-solid fa-table-cells" aria-hidden="true"></i><span class="sy-card-size-label">Miniaturas</span><input type="range" name="${area}CardSize" min="140" max="420" step="10" value="${size}"></label></div>`;
  }
  gridStyle(area){return `style="--sy-card:${this.cardSize(area)}px"`;}
  renderEnrich(){
    return `<details class="sy-library-guide sy-monster-steps"><summary>Completar monstros (todas as etapas)</summary><p class="sy-note">Cada etapa tem ensaio (não grava), piloto em 3 fichas, aplicar nas restantes e desfazer. Ordem sugerida: hierarquia, tamanho, resistências, nomes, curas, textos, ficha de campo, história, espólio e região; a conferência de completude mostra o que falta.</p>${this.monsterStepsHtml()}</details>`;
  }
  monsterStepsHtml(){
    const st=this.state.enrich,s=st?.summary;
    const report=s?`<p class="sy-note">Ensaio: ${s.total} ficha(s) de monstro; <strong>${s.faltando}</strong> sem item de hierarquia, ${s.ok} já com, ${s.erro} com erro.</p><ul style="max-height:16rem;overflow:auto">${st.rows.filter(r=>r.status!=='ok').map(r=>`<li>${e(r.name)} — ${e(r.note)} ${r.status==='faltando'?button('monster-enrich',`one:${r.actorId}`,'Aplicar só esta'):''}</li>`).join('')}</ul>`:'';
    const hierarchy=`<details class="sy-library-guide"><summary>Completar monstros (hierarquia)</summary><p class="sy-note">Passo a passo, sem apagar nada: 1) <em>Salvar snapshot</em> (cópia das fichas no seu computador); 2) <em>Ensaio</em> (mostra a lista inteira, não altera); 3) <em>Piloto</em> em 3 fichas, que você confere; 4) só então aplicar nas restantes. Também dá para aplicar ficha por ficha. O item de hierarquia não muda PV, RD nem tamanho. Toda ficha tratada fica marcada (<code>flags.quedaco.${ENRICH_FLAG}</code>) e dá para desfazer.</p><div class="sy-library-tabs">${button('monster-enrich','snapshot','1 · Salvar snapshot')}${button('monster-enrich','tag','Marcar todas as fichas')}${button('monster-enrich','plan','2 · Ensaio')}${s?.faltando?button('monster-enrich','pilot',`3 · Piloto: aplicar em ${Math.min(PILOT_SIZE,s.faltando)} ficha(s)`)+(pilotDone(this.game)?button('monster-enrich','apply',`4 · Aplicar nas ${s.faltando} restantes`):''):''}${s?button('monster-enrich','list','Exportar lista (CSV)'):''}${button('monster-enrich','undo','Desfazer tudo')}</div>${st?.message?`<p class="sy-alert" role="status">${e(st.message)}</p>`:''}${report}</details>`;
    return `${hierarchy}${this.renderEnrichSize()}${renderStages(this.state,this.game,{button,e})}`;
  }
  renderEnrichSize(){
    const st=this.state.enrichSize,s=st?.summary;
    const report=s?`<p class="sy-note">Ensaio: ${s.total} ficha(s) de D&amp;D; <strong>${s.ajustar}</strong> com tamanho a ajustar, ${s.token} só com token absurdo, ${s.ok} já certas, ${s.editado} editadas por você (não serão tocadas), ${s.semFonte} sem fonte.</p><ul style="max-height:16rem;overflow:auto">${st.rows.filter(r=>r.status!=='ok').map(r=>`<li>${e(r.name)} — ${e(r.note)} ${['ajustar','token'].includes(r.status)?button('monster-enrich',`size-one:${r.actorId}`,'Aplicar só esta'):''}</li>`).join('')}</ul>`:'';
    return `<details class="sy-library-guide"><summary>Completar monstros (tamanho e token)</summary><p class="sy-note">Usa o tamanho do SRD 5.1. Só muda ficha de D&amp;D que ainda está em "médio" (ou que o próprio módulo ajustou antes); tamanho que você editou não é tocado. O Skyfall ajusta o token do personagem pelo tamanho; tokens já colocados em cenas não mudam. Faça o snapshot antes e o piloto em 3 fichas.</p><label>Outra fonte (JSON, opcional: o SRD já vem no módulo)<input type="file" name="monsterSrdFile" accept=".json,application/json"></label><div class="sy-library-tabs">${button('monster-enrich','size-plan','2 · Ensaio de tamanho')}${s?.faltando?button('monster-enrich','size-pilot',`3 · Piloto: ${Math.min(PILOT_SIZE,s.faltando)} ficha(s)`)+(sizePilotDone(this.game)?button('monster-enrich','size-apply',`4 · Aplicar nas ${s.faltando} restantes`):''):''}${s?button('monster-enrich','size-list','Exportar lista (CSV)'):''}${button('monster-enrich','size-undo','Desfazer tamanho')}</div>${st?.message?`<p class="sy-alert" role="status">${e(st.message)}</p>`:''}${report}</details>`;
  }
  monsterSizeControl(){return this.sizeControl('monster');}
  monsterLocationChip(entry){
    const location=monsterLocation(entry),place=this.catalogPlaces.find(item=>item.id===location.placeId),region=this.catalogRegions.find(item=>item.id===location.regionId),beyond=BEYOND.find(item=>item.id===location.beyondId);
    if(place)return `<span class="sy-locality-chip" style="--sy-region:${e(this.regionColor(place.regionId))}">${e(place.name)} · ${e(region?.name??'')}</span>`;
    if(region)return `<span class="sy-locality-chip" style="--sy-region:${e(this.regionColor(region.id))}">${e(region.name)}</span>`;
    return beyond?`<span class="sy-locality-chip">Além de Opath · ${e(beyond.name)}</span>`:'<span class="sy-locality-chip sy-monster-no-region">Sem região</span>';
  }
  monsterHabitatLine(entry){
    const location=monsterLocation(entry),place=this.catalogPlaces.find(item=>item.id===location.placeId),region=this.catalogRegions.find(item=>item.id===location.regionId),beyond=BEYOND.find(item=>item.id===location.beyondId);
    const where=location.habitat||[place?.name,region?.name,beyond?.name].filter(Boolean).join(' · ');
    return `<p class="sy-monster-habitat"><b>Habitat:</b> ${e(where||'Sem região definida')}</p>`;
  }
  renderMonsters(readonly=false){
    const gridStyle=this.gridStyle('monster');
    const monsterCatalog=this.monsterCatalog();
    if(readonly){
      const shared=this.shared.monsters,list=monsterCatalog.filter(m=>shared.includes(m.id));
      return `${this.filters([],'Buscar ameaça liberada')}${this.monsterSizeControl()}<div class="sy-library-grid sy-monster-grid" ${gridStyle}>${list.map(entry=>`<details class="sy-library-card" data-search="${e(nameKey(`${entry.name} ${entry.creatureType} ${entry.role} ${entry.summary}`))}" data-category="${e(monsterCategory(entry))}"><summary><div class="sy-card-heading"><span><small>ND ${entry.nd} · ${e(entry.creatureType)}</small><strong>${e(entry.name)}</strong>${originBadge(entry)}${this.monsterLocationChip(entry)}</span><span class="sy-library-question" aria-hidden="true">?</span></div></summary><div class="sy-library-body"><p>${e(entry.summary)}</p>${this.monsterHabitatLine(entry)}${chips([monsterTier(entry),...monsterRoles(entry),monsterNdBand(entry.nd),page(entry)])}</div></details>`).join('')||'<p class="sy-library-deferred">O mestre ainda não liberou nenhuma ameaça.</p>'}</div>`;
    }
    // Uma lista alfabética só: antes os do livro vinham todos primeiro e os convertidos
    // depois, então procurar "Serpe" dependia de saber de onde a criatura veio.
    const report=this.report();
    const audit=[...monsterAudit(this.actors,this.failures,this.loaded),...this.customMonsterAudit()]
      .sort((a,b)=>String(a.name??'').localeCompare(String(b.name??''),'pt-BR'));
    const types=[...new Set(monsterCatalog.map(m=>m.creatureType))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const roles=[...new Set(monsterCatalog.flatMap(monsterRoles))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const tiers=[...new Set(monsterCatalog.map(monsterTier))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const filterGroups=[
      {facet:'tipo',label:'Tipo de criatura',items:types.map(t=>[t,t])},
      {facet:'papel',label:'Papel',items:roles.map(r=>[r,r])},
      {facet:'porte',label:'Hierarquia',items:tiers.map(t=>[t,t])},
      {facet:'desloc',label:'Deslocamento',items:Object.entries(MOVEMENT_LABEL).map(([k,v])=>[k,v])},
      {facet:'nd',label:'Nível de Desafio',items:['ND 1–4','ND 5–8','ND 9–12','ND 13+'].map(b=>[b,b])},
      {facet:'conf',label:'Conferência na mesa',items:[['missing','Ficha pendente'],['found','Encontrado'],['unverified','A conferir']]},
      {facet:'regiao',label:'Região',items:[...this.catalogRegions.map(region=>[region.id,region.name]),['none','Sem região']]},
      {facet:'alem',label:'Além de Opath',items:BEYOND.filter(place=>!place.parentId).map(place=>[place.id,place.name])}
    ];
    return `<p class="sy-note">Encontrar o nome não confirma os valores da ficha. As fichas pendentes aguardam sua revisão antes de serem criadas. Os filtros usam as classificações do livro: tipo de criatura, papel, porte, deslocamento e Nível de Desafio.</p><div class="sy-library-toolbar">${button('refresh','','Conferir Foundry novamente')}${button('report','','Exportar conferência')}${button('export-tokens','monsters','Exportar fichas para casar tokens')}${this.renderEnrich()}<details class="sy-library-guide"><summary>Importar criatura de D&amp;D 5e (uma ou em lote)</summary><p class="sy-note">Cole <strong>um objeto</strong> <code>{ ... }</code>, <strong>uma lista inteira</strong> <code>[ { ... }, { ... } ]</code> (do 5e.tools / Open5e / repositórios de bestiário) ou o texto do bloco de status. O QUEDAÇO cria fichas <code>npc</code> do Skyfall na escala de ND (máx. 12 ≈ CR 20): atributos e deslocamento convertidos; PV, RD e ataques estimados e anotados na biografia. Em lote: vai para a pasta "Monstros convertidos (D&amp;D 5e)", pula nomes que já existem, cria em blocos. Monstros criados aqui já aparecem nesta lista abaixo (ao lado dos do livro) e podem ser tagueados por região/local como qualquer outro. Pra uma criatura sua (não é conversão de D&amp;D), inclua <code>"source": "homebrew"</code> no objeto colado — ela aparece como "Monstro personalizado da mesa" em vez de "Convertido de D&amp;D 5e".</p><textarea name="monsterImport" rows="6" placeholder='{ "name": "..." }  ·  [ { ... }, { ... } ]  ·  ou o texto do statblock'></textarea><div class="sy-library-tabs">${button('monster-import','','Converter e criar')}</div></details></div>${this.failures.length?`<p class="sy-alert">${this.failures.length} compêndio(s) não puderam ser consultados; ausências ainda não confirmadas.</p>`:''}${this.monsterFilters(filterGroups)}${this.monsterSizeControl()}<div class="sy-library-grid sy-monster-grid" ${gridStyle}>${audit.map(entry=>{const uuid=entry.matches[0]?.uuid,drag=uuid?` draggable="true" data-drag-actor="${e(uuid)}" title="Arraste para a cena para colocar o token"`:'';return `<details class="sy-library-card"${drag} data-search="${e(nameKey(`${entry.name} ${entry.creatureType} ${entry.role} ND ${entry.nd} ${entry.summary}`))}" data-category="${e(monsterCategory(entry))}"><summary>${(()=>{const image=this.image('monster',entry.name,entry.matches[0]?.img,'icons/svg/mystery-man.svg');return cardFigure(image.src,entry.name,'full',image.fallbacks);})()}<div class="sy-card-heading"><span><small>ND ${entry.nd} · ${e(entry.creatureType)}</small><strong>${e(entry.name)}</strong>${originBadge(entry)}${this.monsterLocationChip(entry)}</span><span class="sy-library-status ${entry.status==='found'?'sy-library-found':''}" title="${entry.status==='found'?'Correspondência por nome e tipo':'Aguardando revisão'}">${entry.status==='found'?'✓ Encontrado':entry.status==='missing'?'Ficha pendente':'A conferir'}</span></div></summary><div class="sy-library-body"><p>${e(entry.summary)}</p>${this.monsterHabitatLine(entry)}${chips([monsterTier(entry),...monsterRoles(entry),monsterNdBand(entry.nd),page(entry)])}${this.links(entry.matches)}${entry.candidates.length?'<p class="sy-note">Há documento com esse nome, mas de outro tipo de ficha. Não contado como ameaça.</p>':''}${this.monsterLocalityBlock(entry)}</div></details>`;}).join('')}</div>`;
  }
  monsterLocalityBlock(entry){
    const habitatRegions=this.monsterHabitats[entry.id]||[],habitatPlaces=this.monsterPlaces[entry.id]||[],anywhere=this.monsterAnywhere.has(entry.id);
    const regionChips=habitatRegions.map(rid=>{const region=this.catalogRegions.find(r=>r.id===rid);return region?`<span class="sy-locality-chip" style="--sy-region:${e(this.regionColor(rid))}">${e(region.name)}${button('monster-habitat',`${entry.id}|${rid}|off`,'×')}</span>`:'';}).join('');
    const placeChips=habitatPlaces.map(pid=>{const place=this.catalogPlaces.find(p=>p.id===pid);return place?`<span class="sy-locality-chip">${e(place.name)}${button('monster-place',`${entry.id}|${pid}|off`,'×')}</span>`:'';}).join('');
    const regionAdd=`<select name="monsterHabitatAdd" data-monster="${e(entry.id)}"><option value="">+ região…</option>${sortByName(this.catalogRegions).filter(r=>!habitatRegions.includes(r.id)).map(r=>`<option value="${e(r.id)}">${e(r.name)}</option>`).join('')}</select>`;
    const placeAdd=`<select name="monsterPlaceAdd" data-monster="${e(entry.id)}"><option value="">+ local…</option>${sortByName(this.catalogPlaces).filter(p=>!habitatPlaces.includes(p.id)).map(p=>`<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select>`;
    const count=habitatRegions.length+habitatPlaces.length;
    return `<details class="sy-library-guide sy-monster-locality"><summary>Onde aparece${count?` · ${count}`:''}${anywhere?' · 🌐 qualquer lugar':''}</summary><label class="sy-inline-check"><input type="checkbox" name="monsterAnywhere" data-id="${e(entry.id)}" ${anywhere?'checked':''}> Aparece em qualquer lugar (bandidos, animais comuns…)</label>${anywhere?'<p class="sy-note">Marcado como "qualquer lugar": não precisa taguear região/local.</p>':`<div class="sy-locality-chips">${regionChips||'<small>Nenhuma região marcada.</small>'}</div>${regionAdd}<div class="sy-locality-chips">${placeChips||'<small>Nenhum local específico.</small>'}</div>${placeAdd}`}</details>`;
  }
  itemCard(entry,readonly){
    const style=itemCategoryStyle(entry.category);
    const matches=findMatches(entry,this.catalog?.items??[],typesFor(entry));
    const uuid=matches.find(match=>String(match.uuid).startsWith('Compendium.'))?.uuid,drag=uuid?` draggable="true" data-drag-item="${e(uuid)}" title="Arraste para uma ficha ou diálogo"`:'';
    // grade em vez de fileira de chips: só as propriedades que o item tem, uma por linha
    const props=itemProperties(entry);
    const grade=props.length?`<dl class="sy-item-props">${props.map(row=>`<div><dt>${e(row.label)}</dt><dd>${e(row.value)}</dd></div>`).join('')}</dl>`:'';
    const descritores=itemDescriptors(entry);
    const selos=descritores.length?`<div class="sy-item-descriptors">${descritores.map(item=>`<span class="sy-item-descriptor ${item.tone}">${e(item.label)}</span>`).join('')}</div>`:'';
    const preco=entry.price!=null?`<span class="sy-item-price">${e(currency(entry.price))}</span>`:'';
    return `<details class="sy-library-card sy-item-card" style="--sy-item:${e(style.color)}"${drag}${!readonly&&this.itemDetails?' open':''} data-search="${e(nameKey(`${entry.name} ${entry.category} ${entry.equipment??''} ${entry.summary} ${(entry.aliases??[]).join(' ')}`))}" data-category="${e(entry.category)}"><summary><div class="sy-card-heading">${thumb(this.image('item',entry.name,matches[0]?.img,itemFallback(entry)))}<span><small><i class="fa-solid ${e(style.icon)}" aria-hidden="true"></i> ${e(entry.category)}${entry.equipment?` · ${e(entry.equipment)}`:''}</small><strong>${e(entry.name)}</strong></span>${preco}<span class="sy-library-question" title="Abrir consulta" aria-hidden="true">?</span></div></summary><div class="sy-library-body">${selos}${grade}<p>${e(entry.summary)}</p>${entry.imbued?`<p><b>Imbuído:</b> ${e(entry.imbued)}</p>`:''}${entry.note?`<p class="sy-alert">${e(entry.note)}</p>`:''}<small>${page(entry)}</small>${entry.referenceOnly?'<p class="sy-note">Entrada de referência; não é uma compra automática.</p>':''}${readonly?'':this.links(matches)}</div></details>`;
  }
  renderItems(readonly=false){
    if(readonly){
      const shared=this.shared.items,list=BOOK_ITEMS.filter(i=>i.name!=='Ataque desarmado'&&shared.includes(i.id));
      return `${this.filters([],'Buscar item liberado')}${this.sizeControl('item')}<div class="sy-library-grid sy-item-grid" ${this.gridStyle('item')}>${list.map(entry=>this.itemCard(entry,true)).join('')||'<p class="sy-library-deferred">O mestre ainda não liberou nenhum item.</p>'}</div>`;
    }
    const visibleItems=BOOK_ITEMS.filter(i=>i.name!=='Ataque desarmado');
    const categories=[...new Set(visibleItems.map(i=>i.category))];
    const importer=`<details class="sy-library-guide"><summary>Importar item de D&amp;D 5e (um ou em lote)</summary><p class="sy-note">Cole <strong>um objeto</strong> <code>{ ... }</code> ou <strong>uma lista inteira</strong> <code>[ { ... }, { ... } ]</code> do 5e.tools / Open5e. O QUEDAÇO cria um Item de Mundo com nome, categoria e imagem padrão; preço e capacidade ficam estimados (0 T$ / volume pelo peso) porque a economia do Skyfall não corresponde direto à de D&amp;D. O texto original (dano, propriedades, raridade…) fica salvo para você revisar. Vai para a pasta "Itens convertidos (D&amp;D 5e)"; pula nomes que já existem.</p><textarea name="itemImport" rows="6" placeholder='{ "name": "..." }  ·  [ { ... }, { ... } ]'></textarea><div class="sy-library-tabs">${button('item-import','','Converter e criar')}</div></details>`;
    return `<p>Equipamentos, serviços e modificações do livro, com preços, volume e referências. Abra um cartão para consultar; vínculos abrem documentos existentes da mesa.</p><div class="sy-library-toolbar">${this.itemDetailsSwitch()}${importer}</div>${this.filters(categories.map(c=>[c,c]))}${this.sizeControl('item')}<div class="sy-library-grid sy-item-grid" ${this.gridStyle('item')}>${visibleItems.map(entry=>this.itemCard(entry,false)).join('')}</div>`;
  }
  async executeImbue(){
    const buyer=this.forgeBuyer(),base=this.forgeBase();
    if(!buyer?.isOwner)throw Error('Associe um personagem próprio para imbuir.');
    if(!base)throw Error('Escolha um equipamento da ficha para imbuir.');
    if(!this.forgeBuilder.sigils.length)throw Error('Adicione ao menos um sigilo.');
    const result=await purchaseForgedItem({buyer,base,material:this.forgeMaterial(),sigils:this.forgeBuilder.sigils,markup:1,consumeOriginal:false});
    this.forgeBuilder={smithId:'',baseUuid:'',materialId:'',sigils:[],tab:'prefixo'};
    globalThis.ui?.notifications?.info?.(`Item imbuído por ${currency(result.quote.total)}.`);
    return result;
  }
  renderImbueBench(){
    const buyer=this.forgeBuyer();
    if(!buyer)return '<p class="sy-note">Associe um personagem ao seu usuário (ou selecione um token na cena) para imbuir um equipamento da própria ficha aqui, sem precisar de um Ferreiro.</p>';
    const base=this.forgeBase(),material=this.forgeMaterial(),chosen=this.forgeBuilder.sigils,tab=this.forgeBuilder.tab==='sufixo'?'sufixo':'prefixo';
    const items=Array.from(buyer.items??[]).filter(item=>['weapon','armor','clothing'].includes(item.type)&&item.name!=='Ataque desarmado'&&item.system?.natural!==true);
    const available=base?SIGILS.filter(sigil=>sigilCompatible(base,sigil)&&String(sigil.slot).toLowerCase()===tab&&!chosen.some(item=>item.id===sigil.id)).map(sigil=>({sigil,match:findMatches(sigil,this.catalog?.items??[],['sigil','seal'])[0]})).filter(row=>row.match):[];
    let quote=null,error='';try{if(base)quote=forgeQuote(base,material,chosen,1);}catch(reason){error=reason.message;}
    const balance=walletTotal(buyer?.system?.currency??{}),affordable=Boolean(quote&&!quote.unknown&&balance>=quote.total&&!error&&chosen.length),preview=magicNamePreview(base,chosen);
    const slots=['prefixo','sufixo'].map(slot=>{const entries=chosen.filter(sigil=>String(sigil.slot).toLowerCase()===slot);return `<section class="sy-forge-slot-group"><h5>${slot==='prefixo'?'Prefixos':'Sufixos'} ${entries.length}/2</h5><div class="sy-forge-slots">${[0,1].map(position=>{const sigil=entries[position],index=sigil?chosen.indexOf(sigil):-1;return sigil?`<article class="sy-forge-slot is-filled"><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<p>${e(sigil.summary)}</p>`:''}<div>${button('forge-imbue',String(index),sigil.infused?'✓ Imbuído':'Imbuir')}${button('forge-remove',String(index),'×')}</div></article>`:`<article class="sy-forge-slot is-empty"><b>+</b><small>${slot}</small></article>`;}).join('')}</div></section>`;}).join('');
    const costs=quote?`<div class="sy-forge-cost ${affordable?'is-affordable':'is-unaffordable'}"><span>Saldo: ${currency(balance)}</span><strong>Total: ${currency(quote.total)}</strong></div><details><summary>Ver quebra do custo (por sigilo)</summary><pre class="sy-mod-sheet">${e(quote.lines.map((line,i)=>`${i+1}. ${line.label}: ${line.cost==null?'a conferir':currency(line.cost)}`).join('\n'))}</pre><p class="sy-note">Paga-se por sigilo; cada sigilo a mais no mesmo item custa mais caro (prefixo e sufixo contam juntos). Imbuir cada sigilo tem custo próprio por grau.</p></details>`:'';
    return `<section class="sy-forge sy-imbue-bench"><h4><i class="fa-solid fa-wand-sparkles"></i> Imbuir na sua ficha — ${e(buyer.name)}</h4><div class="sy-forge-bench"><div class="sy-forge-inventory"><span>Seu equipamento</span>${items.map(item=>`<button data-op="lib-forge-base" data-id="|${e(item.uuid)}" class="sy-forge-inv-item ${base&&(base.uuid===item.uuid||base.id===item.id)?'is-active':''}">${avatarThumb(item.img)}<span>${e(item.name)}</span></button>`).join('')||'<small>Nenhuma arma, armadura ou vestimenta na ficha.</small>'}</div><div class="sy-forge-base"><span>Item base ${base?button('forge-clear','','× remover'):''}</span><div class="sy-forge-drop" data-forge-drop="">${base?`${avatarThumb(base.img)}<strong>${e(base.name)}</strong><small>escolha ou arraste outro</small>`:'<b>+</b><small>Escolha ao lado ou arraste uma arma, armadura ou vestimenta</small>'}</div></div><div class="sy-forge-rack">${slots}</div></div>${base?`<h3 class="sy-magic-name">${e(preview)}</h3><label>Material especial opcional<select name="forgeMaterial"><option value="">Sem material</option>${BOOK_ITEMS.filter(item=>item.category==='Materiais especiais'&&item.price===300).map(item=>`<option value="${item.id}" ${material?.id===item.id?'selected':''}>${e(item.name)} · +${currency(300)}</option>`).join('')}</select></label><div class="sy-library-tabs sy-forge-tabs">${button('forge-tab','prefixo',`Prefixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='prefixo').length}/2`,tab==='prefixo'?'is-active':'')}${button('forge-tab','sufixo',`Sufixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='sufixo').length}/2`,tab==='sufixo'?'is-active':'')}</div><div class="sy-mod-sigils">${available.map(({sigil})=>`<article><span><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<em>${e(sigil.summary)}</em>`:''}</span>${button('forge-add',sigil.id,'Adicionar')}</article>`).join('')||'<small>Nenhum sigilo disponível nesta aba.</small>'}</div>${costs}${error?`<p class="sy-alert">${e(error)}</p>`:''}<button class="sy-primary" data-op="lib-imbue-pay" data-id="" ${affordable?'':'disabled'}>Imbuir por ${quote?currency(quote.total):'—'}</button>${button('forge-clear','','Limpar bancada')}`:''}</section>`;
  }
  renderImbue(readonly=false){
    const imbueHelp=`<section class="sy-note"><strong>O que é imbuir?</strong><p>Imbuir torna o encantamento do sigilo permanente. Em vez de gastar cargas até acabar, o efeito fica sempre disponível ou recarrega no descanso longo, conforme o sigilo. <strong>Paga-se por sigilo</strong>, não um valor único: 1º grau T$ 250 · 2º T$ 1.000 · 3º T$ 5.000 · 4º grau a conferir. Além disso, cada sigilo colocado no item (prefixo ou sufixo, contam juntos) tem um custo que <strong>aumenta conforme quantos já estão no item</strong> — ver a tabela abaixo. A ordem entre eles não muda o preço.</p></section>`;
    if(readonly)return `<p>Regras de imbuir liberadas pelo mestre.</p>${this.renderImbueBench()}${imbueHelp}`;
    const bases=this.modBases(),base=this.modBase(),materials=BOOK_ITEMS.filter(item=>item.category==='Materiais especiais'&&item.price===300),equipment=this.modEquipment(),tab=this.modBuilder.tab==='sufixo'?'sufixo':'prefixo',available=SIGILS.filter(sigil=>equipment&&(sigil.equipment===equipment||(equipment==='Escudo'&&sigil.equipment==='Arma'))&&String(sigil.slot).toLowerCase()===tab&&!this.modBuilder.sigils.some(chosen=>chosen.id===sigil.id));
    let sheet=null,error='';try{sheet=this.modSheet();}catch(reason){error=reason.message;}
    const chosen=this.modBuilder.sigils,preview=magicNamePreview(base,chosen),fragmentUse=chosen.filter(sigil=>!sigil.imbue).reduce((sum,sigil)=>sum+Math.max(0,Number(sigil.fragments)||0),0);
    const slots=['prefixo','sufixo'].map(slot=>{const entries=chosen.filter(sigil=>String(sigil.slot).toLowerCase()===slot);return `<section class="sy-forge-slot-group"><h5>${slot==='prefixo'?'Prefixos':'Sufixos'} ${entries.length}/2</h5><div class="sy-forge-slots">${[0,1].map(position=>{const sigil=entries[position],index=sigil?chosen.indexOf(sigil):-1;return sigil?`<article class="sy-forge-slot is-filled"><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<p>${e(sigil.summary)}</p>`:''}<div>${button('mod-imbue',String(index),sigil.imbue?'✓ Imbuído':'Imbuir')}${button('mod-remove',String(index),'×')}</div></article>`:`<article class="sy-forge-slot is-empty"><b>+</b><small>${slot}</small></article>`;}).join('')}</div></section>`;}).join('');
    const worksheet=sheet?`<div class="sy-forge-cost is-affordable"><span>Calculadora do mestre</span><strong>Total: ${currency(sheet.result.total)}${sheet.result.unknown?' + valor a conferir':''}</strong></div><details><summary>Ver quebra do custo</summary><pre class="sy-mod-sheet">${e(sheet.text)}</pre>${sheet.result.warnings.map(warning=>`<p class="sy-alert">${e(warning)}</p>`).join('')}${button('mod-copy','','Copiar folha')}</details>`:'';
    return `<p>Imbua um equipamento da sua ficha na bancada abaixo, ou use a calculadora para consultar custos sem alterar nada.</p>${this.renderImbueBench()}<details class="sy-library-guide"><summary>Calculadora (não altera Item da mesa)</summary><p>Esta calculadora não cria nem altera Item no Foundry.</p><div class="sy-mod-controls"><label>Item base<select name="modBase"><option value="">Escolha…</option>${bases.map(item=>`<option value="${item.id}" ${this.modBuilder.baseId===item.id?'selected':''}>${e(item.name)} · ${item.price==null?'sem preço':currency(item.price)}</option>`).join('')}</select></label><label>Material especial opcional<select name="modMaterial"><option value="">Sem material</option>${materials.map(item=>`<option value="${item.id}" ${this.modBuilder.materialId===item.id?'selected':''}>${e(item.name)} · +${currency(300)}</option>`).join('')}</select></label></div><div class="sy-forge-bench"><div class="sy-forge-base"><span>Item base</span><div class="sy-forge-drop">${base?`${avatarFor(this.image('item',base.name,'',itemFallback(base)))}<strong>${e(base.name)}</strong><small>${e(equipment)}</small>`:'<b>+</b><small>Escolha o item acima</small>'}</div></div><div class="sy-forge-rack">${slots}</div></div>${base?`<h3 class="sy-magic-name">${e(preview)}</h3><div class="sy-library-tabs sy-forge-tabs">${button('mod-tab','prefixo',`Prefixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='prefixo').length}/2`,tab==='prefixo'?'is-active':'')}${button('mod-tab','sufixo',`Sufixo ${chosen.filter(item=>String(item.slot).toLowerCase()==='sufixo').length}/2`,tab==='sufixo'?'is-active':'')}</div><div class="sy-mod-sigils">${available.map(sigil=>`<article><span><strong>${e(sigil.name)}</strong><small>${sigil.grade}º grau · ${sigil.fragments??0} fragmentos</small>${sigil.summary?`<em>${e(sigil.summary)}</em>`:''}</span>${button('mod-add',sigil.id,'Adicionar')}</article>`).join('')||'<small>Nenhum sigilo disponível nesta aba.</small>'}</div><p class="sy-fragments">Fragmentos Arcanos não imbuídos: usa ${fragmentUse} · compare com o limite da ficha.</p>`:''}${error?`<p class="sy-alert">${e(error)}</p>`:worksheet}${imbueHelp}<details><summary>Consultar regras e tabelas usadas</summary>${MODIFICATION_GUIDES.map(i=>`<h4>${e(i.name)} <small>p. ${i.page}</small></h4><p>${e(i.summary)}</p>`).join('')}<table><thead><tr><th>Sigilo no item</th>${[1,2,3,4].map(n=>`<th>${n}º grau</th>`).join('')}</tr></thead><tbody>${SIGIL_COSTS.map((row,i)=>`<tr><th>${i+1}º sigilo</th>${row.map(v=>`<td>${currency(v)}</td>`).join('')}</tr>`).join('')}<tr><th>Imbuir</th>${IMBUE_COSTS.map(v=>`<td>${v==null?'A conferir*':currency(v)}</td>`).join('')}</tr></tbody></table></details></details>`;
  }
}
