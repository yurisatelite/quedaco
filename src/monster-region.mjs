// Onde cada monstro aparece: habitat do livro, da ficha adaptada e o que a Mestra marcou.
import { MONSTERS } from './book-monsters.mjs';

const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const byName = new Map(MONSTERS.map(monster => [norm(monster.name), monster]));
export const bookMonster = name => byName.get(norm(name)) ?? null;

/** Regiões (e "além de Opath") de um monstro. `marks` são as settings do QUEDAÇO. */
export function monsterRegions(entry, marks = {}, places = []) {
  const { habitats = {}, spots = {} } = marks, world = entry?.monster ?? {};
  const regionOf = placeId => places.find(place => place.id === placeId)?.regionId;
  const found = [
    world.regionId, entry?.regionId, world.beyondId, entry?.beyondId,
    regionOf(world.placeId), regionOf(entry?.placeId),
    ...(habitats[entry?.id] ?? []), ...(spots[entry?.id] ?? []).map(regionOf)
  ];
  return [...new Set(found.filter(Boolean))];
}
