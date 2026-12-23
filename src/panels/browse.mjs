// Lista de consulta no estilo D&D Beyond: busca, filtros à vista, colunas ordenáveis, páginas.
// Só a página atual vai para a tela e só a linha aberta monta os detalhes — é o que tira o lag.

export const PER_PAGE=30;

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=value=>String(value??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9+]+/g,' ').trim();

export const newBrowseState=(sort='name')=>({query:'',filters:{},sort,dir:1,page:0,open:''});

const values=(row,facet)=>[row.facets?.[facet]].flat().filter(v=>v!==undefined&&v!=='');

export function filterRows(rows,state){
  const query=norm(state.query),glued=query.replace(/ /g,'');
  const found=rows.filter(row=>{
    if(query){const hay=norm(row.search??row.name);if(!hay.includes(query)&&!hay.replace(/ /g,'').includes(glued))return false;}
    return Object.entries(state.filters??{}).every(([key,wanted])=>{
      if(wanted===''||wanted===undefined)return true;
      if(key.endsWith('Min'))return Number(row.facets?.[key.slice(0,-3)])>=Number(wanted);
      if(key.endsWith('Max'))return Number(row.facets?.[key.slice(0,-3)])<=Number(wanted);
      return values(row,key).map(String).includes(String(wanted));
    });
  });
  const by=state.sort,dir=state.dir<0?-1:1;
  return found.sort((a,b)=>{
    const x=a.sort?.[by],y=b.sort?.[by],noX=x===undefined||x===null,noY=y===undefined||y===null;
    if(noX!==noY)return noX?1:-1; // sem valor fica sempre no fim, nos dois sentidos
    const main=typeof x==='number'||typeof y==='number'?(Number(x??Infinity)-Number(y??Infinity)):String(x??'').localeCompare(String(y??''),'pt-BR');
    return (main||0)*dir||String(a.name).localeCompare(String(b.name),'pt-BR');
  });
}

export function pageOf(total,state,perPage=PER_PAGE){
  const pages=Math.max(1,Math.ceil(total/perPage)),page=Math.min(Math.max(0,state.page|0),pages-1);
  return {page,pages,from:page*perPage,to:Math.min(total,(page+1)*perPage)};
}

export function pager(key,total,state,perPage=PER_PAGE,op='lib-browse-page'){
  const {page,pages,from,to}=pageOf(total,state,perPage);
  if(pages<2)return '';
  const go=(to_,label,disabled)=>`<button type="button" data-op="${op}" data-id="${key}|${to_}" ${disabled?'disabled':''}>${label}</button>`;
  return `<nav class="sy-pager" aria-label="Páginas">${go(page-1,'← Anterior',page===0)}<span>${from+1}–${to} de ${total}</span>${go(page+1,'Próxima →',page>=pages-1)}</nav>`;
}

/** Só a parte que muda com a busca: tabela e páginas. */
export function renderResults(config,state){
  const {key,columns,detail,grid,book}=config,rows=filterRows(config.rows,state);
  const {from,to}=pageOf(rows.length,state);
  const arrow=col=>state.sort===col.sort?(state.dir<0?' ▼':' ▲'):book?' <i class="sy-sort-idle" aria-hidden="true">↕</i>':'';
  const head=columns.map(col=>col.sort
    ?`<button type="button" data-op="lib-browse-sort" data-id="${key}|${col.sort}" class="${state.sort===col.sort?'is-sorted':''}">${esc(col.label)}${arrow(col)}</button>`
    :`<span>${esc(col.label)}</span>`).join('');
  const body=rows.slice(from,to).map(row=>{
    const open=state.open===row.id;
    return `<div class="sy-brow ${open?'is-open':''}"${row.color?` style="--sy-item:${esc(row.color)}"`:''}${row.drag?` draggable="true" ${row.drag}`:''}><button type="button" class="sy-brow-main" data-op="lib-browse-open" data-id="${key}|${esc(row.id)}" aria-expanded="${open}">${row.cells.map(cell=>`<span>${cell}</span>`).join('')}${book?'<span class="sy-brow-plus" aria-hidden="true"></span>':''}</button>${open?`<div class="sy-brow-detail">${detail(row)}</div>`:''}</div>`;
  }).join('');
  return `<p class="sy-browse-count" role="status">${rows.length} entradas</p><div class="sy-table" style="--sy-cols:${esc(grid)}"><div class="sy-table-head">${head}</div>${body||'<p class="sy-library-deferred">Nada combina com esses filtros.</p>'}</div>${pager(key,rows.length,state)}`;
}

const option=([value,label],selected)=>`<option value="${esc(value)}" ${String(selected)===String(value)?'selected':''}>${esc(label)}</option>`;

/** Filtros de "Mais filtros" que estão valendo (o número ao lado do botão). */
export const extraCount=(config,state)=>config.selects.filter(sel=>(state.filters[sel.facet]??'')!=='').length;

/** Painel no desenho da página Equipment do D&D Beyond: título, busca, faixas de–até e "Mais filtros". */
function renderBook(config,state,chipRow,controls){
  const {key,title,placeholder,ranges=[]}=config,extra=extraCount(config,state),more=Boolean(state.more);
  const field=(range,end,label)=>`<input type="number" min="0" name="browseRange" data-browse="${key}" data-facet="${esc(range.facet)}${end}" value="${esc(state.filters[range.facet+end]??'')}" placeholder="${label}" aria-label="${esc(range.label)}: ${label}">`;
  const boxes=ranges.map(range=>`<div class="sy-book-field"><span>${esc(range.label)}</span><div class="sy-book-range">${field(range,'Min','Mín.')}${field(range,'Max','Máx.')}</div></div>`).join('');
  return `<div class="sy-browse sy-book" data-browse-root="${key}"><h2 class="sy-book-title">${esc(title)}</h2><div class="sy-book-panel"><div class="sy-book-main"><label class="sy-book-field sy-book-search"><span>Buscar</span><input type="search" name="browseQuery" data-browse="${key}" value="${esc(state.query)}" placeholder="${esc(placeholder)}" autocomplete="off"></label>${boxes}<button type="button" class="sy-book-clear" data-op="lib-browse-clear" data-id="${key}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i>Limpar filtros</button></div>${chipRow}${more?`<div class="sy-browse-filters" id="sy-book-more-${key}">${controls}</div>`:''}</div><button type="button" class="sy-book-more" data-op="lib-browse-more" data-id="${key}" aria-expanded="${more}">${more?'Menos filtros':'Mais filtros'}${extra?` <b aria-label="${extra} ativos">${extra}</b>`:''}<i class="fa-solid fa-chevron-${more?'up':'down'}" aria-hidden="true"></i></button><div data-browse-results="${key}">${renderResults(config,state)}</div></div>`;
}

export function renderBrowse(config,state){
  const {key,selects,placeholder,chips}=config;
  const chipRow=chips?`<div class="sy-browse-chips">${[['','Tudo'],...chips.options].map(([value,label])=>`<button type="button" data-op="lib-browse-chip" data-id="${key}|${chips.facet}|${esc(value)}" aria-pressed="${String(state.filters[chips.facet]??'')===String(value)}">${chips.icons?.[value]?`<i class="fa-solid ${esc(chips.icons[value])}" aria-hidden="true"></i>`:''}${esc(label)}</button>`).join('')}</div>`:'';
  const controls=selects.map(sel=>`<label><span>${esc(sel.label)}</span><select name="browseFilter" data-browse="${key}" data-facet="${esc(sel.facet)}">${[['','Todos'],...sel.options].map(row=>option(row,state.filters[sel.facet]??'')).join('')}</select></label>`).join('');
  if(config.book)return renderBook(config,state,chipRow,controls);
  const dirty=state.query||Object.values(state.filters).some(v=>v!=='');
  return `<div class="sy-browse" data-browse-root="${key}"><input type="search" name="browseQuery" data-browse="${key}" value="${esc(state.query)}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" autocomplete="off">${chipRow}<div class="sy-browse-filters">${controls}${dirty?`<button type="button" data-op="lib-browse-clear" data-id="${key}">Limpar filtros</button>`:''}</div><div data-browse-results="${key}">${renderResults(config,state)}</div></div>`;
}
