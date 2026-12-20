// Telas do reconhecimento de vendedores (T30). Só leitura: nada aqui grava em ficha nem em flag.
import {e} from '../library.mjs';
import {vendorLabel,vendorShop} from '../vendors.mjs';

const VENDOR_COLOR='#4fb5c9';

/** Selo "Vendedor" do cartão de NPC; vazio se o ator não é vendedor. */
export function vendorBadge(lib,actor){
  const shop=vendorShop(actor);
  if(!shop)return '';
  const name=shop.public?'Vendedor':'Vendedor · fechada';
  return `<span class="sy-npc-role sy-vendor-badge ${shop.public?'':'is-closed'}" style="--sy-role:${VENDOR_COLOR}" title="${e(vendorLabel(shop))}"><i class="fa-solid fa-store" aria-hidden="true"></i>${e(name)}</span>`;
}

/** Quadro "Vendedores por local" — aparece quando o filtro Vendedor está ligado. */
export function vendorSummary(lib,distribution,placeFilter='all'){
  if(!distribution.total)return `<section class="sy-vendor-summary"><div class="sy-vendor-head"><strong>Vendedores</strong><span>Nenhum NPC com o modo comerciante ligado ainda.</span></div></section>`;
  const resumo=`${distribution.total} no total · ${distribution.open} abertos aos jogadores${distribution.closed?` · ${distribution.closed} fechados`:''}${distribution.unplaced?` · ${distribution.unplaced} sem local`:''}`;
  // Só texto: quem quer filtrar por local usa o menu "Local" da aba. Aqui ficam apenas os locais que têm vendedor.
  const groups=distribution.groups.map(group=>({group,places:group.places.filter(place=>place.count)})).filter(entry=>entry.places.length).map(({group,places})=>`<li style="--sy-region:${e(lib.regionColor(group.regionId))}"><strong>${e(group.name)} · ${group.total}</strong> ${places.map(place=>`${e(place.name)} <b>${place.count}</b>`).join(', ')}</li>`).join('');
  return `<section class="sy-vendor-summary" aria-label="Vendedores por local"><div class="sy-vendor-head"><strong>Vendedores por local</strong><span>${e(resumo)}</span></div><ul class="sy-vendor-groups">${groups}</ul></section>`;
}
