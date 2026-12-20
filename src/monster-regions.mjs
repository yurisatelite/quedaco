// Monstros completos — sugestão de região por ambiente (D7). SÓ SUGERE: quem decide é a Mestra (nunca grava sozinho).
// A sugestão usa o próprio texto dos lugares e regiões do livro já indexados no módulo (book-world.mjs); nada é inventado.
import {PLACES,REGIONS} from './book-world.mjs';

/** Ambiente do SRD → palavras que, num lugar ou região do livro, indicam esse tipo de terreno. */
export const ENV_KEYWORDS={
  forest:/floresta|bosque|mata\b|selva/i,jungle:/selva|tropical|floresta/i,hills:/colina|morro/i,hill:/colina|morro/i,
  mountains:/montanha|cordilheira|pico|serra/i,mountain:/montanha|cordilheira|pico|serra/i,desert:/deserto|dunas?|areia/i,
  swamp:/p[âa]ntano|brejo|atoleiro|lodo/i,coastal:/litoral|costa|praia|porto|costeira|ilha/i,water:/lago|lagoa|rio\b|mar\b|ilha|mares/i,underwater:/mar\b|oceano|submers/i,ocean:/mar\b|oceano|ilha/i,lake:/lago|lagoa/i,
  grassland:/planície|campo|pradaria|savana|fazenda/i,tundra:/gelo|gelad|neve|tundra|frio|glacial/i,arctic:/gelo|gelad|neve|tundra|frio|glacial/i,ice:/gelo|gelad|neve/i,
  underdark:/caverna|subterr|gruta|catacumba|soterrad|abismo/i,caverns:/caverna|gruta|subterr/i,caves:/caverna|gruta/i,
  urban:/cidade|capital|metr[óo]pole|distrito|mercado/i,settlement:/vila|cidade|povoado|fazenda|fronteira/i,sewer:/esgoto|subterr|cidade/i,
  ruin:/ru[íi]na|soterrad|necr[óo]pole|antig/i,ruins:/ru[íi]na|soterrad|necr[óo]pole|antig/i,temple:/templo|santu[áa]rio|ru[íi]na/i,tomb:/tumba|necr[óo]pole|cripta|ru[íi]na/i,
  volcano:/vulc[ãa]o|lava|vulc[âa]nic/i
};
const placeText=p=>`${p.kind} ${p.name} ${p.summary??''}`;
const regionName=id=>REGIONS.find(r=>r.id===id)?.name??id;

/** Até 3 regiões com mais lugares compatíveis com os ambientes, e o motivo (nome do lugar). */
export function suggestRegions(environments=[],{places=PLACES,limit=3}={}){
  const envs=[...new Set((Array.isArray(environments)?environments:String(environments).split(',')).map(e=>String(e).trim().toLowerCase()).filter(e=>ENV_KEYWORDS[e]))];
  if(!envs.length)return [];
  const score=new Map();
  for(const place of places){
    const hits=envs.filter(e=>ENV_KEYWORDS[e].test(placeText(place)));
    if(!hits.length)continue;
    const row=score.get(place.regionId)??{regionId:place.regionId,regionName:regionName(place.regionId),score:0,because:[]};
    row.score+=hits.length;row.because.push(place.name);score.set(place.regionId,row);
  }
  return [...score.values()].sort((a,b)=>b.score-a.score||a.regionName.localeCompare(b.regionName,'pt-BR')).slice(0,limit)
    .map(r=>({regionId:r.regionId,regionName:r.regionName,score:r.score,reason:`lugares compatíveis: ${r.because.slice(0,3).join(', ')}`}));
}
