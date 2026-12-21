// Imagem para monstro sem foto (ícone padrão). Usa só arte que JÁ está no servidor da mesa (nada é baixado nem gerado):
// o módulo `too-many-tokens-dnd`, a arte do `skyfall-core` e os arquivos que a Mestra já subiu em `assets/monstros`.
// Caminhos conferidos no servidor em 21/12/2026. `aprox` = a criatura não é a mesma, é a mais parecida disponível.
const TM='modules/too-many-tokens-dnd';
const tm=(folder,file)=>`${TM}/${encodeURIComponent(folder)}/${encodeURIComponent(file).replace(/%28/g,'(').replace(/%29/g,')')}`;

export const DEFAULT_IMAGE=/^icons\/svg\/|mystery-man/;
export const isDefaultImage=src=>!src||DEFAULT_IMAGE.test(String(src));

const nameKey=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();

/** nome da ficha (PT) → arte. */
const ENTRIES=[
  // oficiais do Skyfall sem arte própria
  ['Alpaca','modules/skyfall-core/assets/bestiary/mountain-llamagoat.webp',true],
  ['Aranha Gigante',tm('Giant Spider','GiantSpider (1).webp')],
  ['Autômato Menor',tm('Animated Armor','AnimatedArmor (1).webp'),true],
  ['Cavalo',tm('Riding Horse','RidingHorse (1).webp')],
  ['Enredador',tm('Shambling Mound','ShamblingMound (1).webp'),true],
  ['Gavião Gigante',tm('Giant Eagle','GiantEagle (1).webp'),true],
  ['Jacaré Salgado',tm('Giant Crocodile','GiantCrocodile (1).webp'),true],
  ['Libélula Gigante',tm('Giant Wasp','GiantWaspBeehive (1).webp'),true],
  ['Lobo',tm('Wolf','Wolf (1).webp')],
  ['Velossauro',tm('Allosaurus','Allosaurus (1).webp'),true],
  // ameaças do pacote Escolas de Magia (privado): arte mais parecida
  ['Parede de Ossos',tm('Skeleton','SkeletonBow (1).webp'),true],
  ['Golem de Livros',tm('Stone Golem','StoneGolem (1).webp'),true],
  ['Ocultista Arrogante',tm('Mage','MageDragonborn (1).webp'),true],
  ['Professor Arcanista',tm('Mage','MageDragonborn (1).webp'),true],
  ['Aluno Irritante',tm('Acolyte','AcolyteDarkDragonborn (1).webp'),true],
  ['Batedor de Varmah',tm('Scout','ScoutDragonbornArctic (1).webp'),true],
  ['Círculo de Fadas',tm('Sprite','SpriteBowFemale (1).webp'),true],
  ['Turbilhão Silencioso',tm('Air Elemental','AirElementalDessert (1).webp'),true],
  ['Ratomba',tm('Giant Rat','GiantRatForest (1).webp'),true],
  ['Ratomba Mamãe',tm('Giant Rat','GiantRatForest (1).webp'),true],
  ['Cuspidora',tm('Awakened Shrub','AwakenedShrub (1).webp'),true],
  ['Burpim',tm('Gray Ooze','GrayOozeDissolving (1).webp'),true],
  ['Constructo de Restos Arcanos',tm('Shambling Mound','ShamblingMound (1).webp'),true],
  ['Lyonce Negro',tm('Panther','Panther (1).webp'),true],
  ['Escorpião das Sombras',tm('Giant Scorpion','GiantScorpion (1).webp'),true],
  ['Gárgula',tm('Gargoyle','Gargoyle (1).webp')]
];
export const MONSTER_ART=new Map(ENTRIES.map(([name,path,aprox])=>[nameKey(name),{path,aprox:Boolean(aprox)}]));

/** O pacote da arte está disponível neste mundo? (`modules/<id>/...` só se o módulo estiver ativo.) */
export function artAvailable(path,game){
  const m=String(path).match(/^modules\/([^/]+)\//);
  return !m||Boolean(game?.modules?.get?.(m[1])?.active);
}
export function artFor(name,game){
  const art=MONSTER_ART.get(nameKey(name));
  return art&&artAvailable(art.path,game)?art:null;
}
/** Imagem a MOSTRAR: a da ficha; se for o ícone padrão, a arte mapeada; se não houver, o token; por último a própria imagem. */
export function displayImage(actor,game=globalThis.game){
  const img=actor?.img;
  if(!isDefaultImage(img))return img;
  const art=artFor(actor?.name,game);
  if(art)return art.path;
  const token=actor?.prototypeToken?.texture?.src;
  return isDefaultImage(token)?img:token;
}
