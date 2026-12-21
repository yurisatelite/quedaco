import {missingKnownModules} from './family.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CAPABILITY_LABELS={calendar:'calendário',currentDate:'data atual',currentTime:'hora atual',advanceTime:'avançar tempo',daylightControl:'luz do dia',mapAtlas:'atlas',sceneLinks:'cenas',npcDatabase:'NPCs',localityDatabase:'localidades',combatMaps:'mapas de combate',newspaper:'jornal',createEdition:'criar edição',characterCreator:'criador',createActor:'cria fichas',tables:'tabelas',merchants:'mercadores'};

/** Aba “Módulos” (só da Mestra): quem da família QUEDAÇO está ativo, o que oferece e como abrir. */
export function renderFamilyArea(registry,game=globalThis.game){
  const modules=registry?.scan?.().list?.()??[];
  const missing=registry?missingKnownModules(registry,game):[];
  const cards=modules.map(m=>`<article class="sy-family-card">
    <div class="sy-family-head"><i class="fa-solid ${esc(m.icon)}" aria-hidden="true"></i><div><h3>${esc(m.title)}</h3><small>v${esc(m.version)}${m.ready?"":" · não está pronto"}</small></div></div>
    ${m.hint?`<p>${esc(m.hint)}</p>`:''}

    <button data-op="family-open" data-module="${esc(m.id)}"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Abrir</button>
  </article>`).join('');
  const absent=missing.length?`<section class="sy-family-missing"><h3>Desligados</h3><ul>${missing.map(m=>`<li><i class="fa-solid ${esc(m.icon)}" aria-hidden="true"></i><span title="${esc(m.id)}">${esc(m.hint)}</span><small>${m.installed?(m.active?'precisa atualizar':'instalado, desativado'):'não instalado'}</small></li>`).join('')}</ul></section>`:'';
  return `<main class="sy-family"><h2 class="sy-visually-hidden">Módulos</h2>
  <button data-op="catalog-edit"><i class="fa-solid fa-database"></i> Cadastros compartilhados</button><div class="sy-family-grid">${cards||'<p class="sy-note">Nenhum módulo da família está ativo e conectado ainda.</p>'}</div>${absent}</main>`;
}
