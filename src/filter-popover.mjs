// Botão "Filtros" com painel flutuante. Um componente só para o painel todo e para a calculadora de batalha.
// O estado aberto/fechado mora aqui (por id), então a tela pode ser redesenhada sem fechar o painel.
const OPEN = new Set();
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** HTML do botão e do painel. `count` = quantos filtros estão ativos; `body` = o HTML dos filtros. */
export function filterPopover({ id, count = 0, body, label = 'Filtros', clear = '' }) {
  const open = OPEN.has(id);
  return `<div class="sy-fpop" data-fpop="${esc(id)}">`
    + `<button type="button" class="sy-fpop-btn" data-fpop-toggle="${esc(id)}" aria-haspopup="dialog" aria-expanded="${open}" aria-controls="fpop-${esc(id)}"><i class="fa-solid fa-filter" aria-hidden="true"></i>${esc(label)}${count ? ` <b class="sy-fpop-count" aria-label="${count} ativos">${count}</b>` : ''}</button>`
    + `<div class="sy-fpop-panel" id="fpop-${esc(id)}" role="dialog" aria-label="${esc(label)}" ${open ? '' : 'hidden'}>${body}${clear}</div></div>`;
}

const setOpen = (box, open) => {
  const id = box.dataset.fpop, panel = box.querySelector('.sy-fpop-panel'), toggle = box.querySelector('.sy-fpop-btn');
  if (open) OPEN.add(id); else OPEN.delete(id);
  panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
  return { panel, toggle };
};

const closeAll = (except = null, refocus = false) => {
  for (const box of document.querySelectorAll('.sy-fpop')) {
    if (box === except || !OPEN.has(box.dataset.fpop)) continue;
    const { toggle } = setOpen(box, false);
    if (refocus) toggle.focus();
  }
};

/** Recalcula o número no botão a partir do que está marcado dentro do painel. */
export function refreshFilterCount(box) {
  if (!box) return;
  const panel = box.querySelector('.sy-fpop-panel'), btn = box.querySelector('.sy-fpop-btn');
  const count = panel.querySelectorAll('input:checked').length + [...panel.querySelectorAll('select')].filter(s => s.value).length;
  let badge = btn.querySelector('.sy-fpop-count');
  if (!count) { badge?.remove(); return; }
  if (!badge) { badge = document.createElement('b'); badge.className = 'sy-fpop-count'; btn.append(' ', badge); }
  badge.textContent = String(count); badge.setAttribute('aria-label', `${count} ativos`);
}

/** Guarda onde estava o foco dentro de um painel, para devolvê-lo depois de redesenhar a tela. */
export function captureFilterFocus() {
  const el = document.activeElement;
  const box = el?.closest?.('.sy-fpop');
  if (!box) return null;
  return { id: box.dataset.fpop, toggle: el.classList.contains('sy-fpop-btn'), name: el.name ?? '', value: el.value ?? '', key: el.dataset?.fpopKey ?? '' };
}

/** Devolve o foco e confere o estado aberto depois de redesenhar. */
export function restoreFilterFocus(root, snap) {
  for (const box of root.querySelectorAll('.sy-fpop')) {
    const open = OPEN.has(box.dataset.fpop);
    box.querySelector('.sy-fpop-panel').hidden = !open;
    box.querySelector('.sy-fpop-btn').setAttribute('aria-expanded', String(open));
  }
  if (!snap) return;
  const box = [...root.querySelectorAll('.sy-fpop')].find(b => b.dataset.fpop === snap.id);
  if (!box) return;
  const field = snap.toggle ? box.querySelector('.sy-fpop-btn')
    : [...box.querySelectorAll('input,select,button')].find(x => (snap.key && x.dataset.fpopKey === snap.key) || (x.name === snap.name && (x.type === 'checkbox' || x.type === 'radio' ? x.value === snap.value : true)));
  field?.focus({ preventScroll: true });
}

let installed = false;
/** Liga os cliques e o teclado uma única vez para a página inteira. */
export function installFilterPopovers() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('click', event => {
    const toggle = event.target.closest?.('[data-fpop-toggle]');
    if (toggle) {
      const box = toggle.closest('.sy-fpop'), willOpen = !OPEN.has(box.dataset.fpop);
      closeAll(box);
      const { panel } = setOpen(box, willOpen);
      if (willOpen) panel.querySelector('input:not([type=hidden]),select,button')?.focus({ preventScroll: true });
      return;
    }
    const clear = event.target.closest?.('[data-fpop-clear]');
    if (clear) {
      for (const input of clear.closest('.sy-fpop').querySelectorAll('input:checked')) { input.checked = false; input.dispatchEvent(new Event('change', { bubbles: true })); }
      return;
    }
    if (!event.target.closest?.('.sy-fpop')) closeAll();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const box = event.target.closest?.('.sy-fpop');
    if (box && OPEN.has(box.dataset.fpop)) { event.stopPropagation(); event.preventDefault(); closeAll(null, true); }
  }, true);
  document.addEventListener('focusin', event => {
    // Tab para fora do painel fecha ele; ficar dentro (ou no botão) mantém aberto.
    if (event.target.closest?.('.sy-fpop')) return;
    closeAll();
  });
}
