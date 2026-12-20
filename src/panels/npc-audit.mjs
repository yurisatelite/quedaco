// Tela da auditoria de NPCs (Etapa 1 do plano). Só leitura: nenhum botão daqui grava em ficha.
import {e,button} from '../library.mjs';
import {AUDIT_CHECKS,AUDIT_WARNINGS} from '../npc-audit.mjs';

const MAX_LISTED=60;

/** Quadro "Auditoria de NPCs". `report` vem de auditNpcs(). */
export function renderNpcAudit(report,{filter='all'}={}){
  if(!report.total)return `<section class="sy-npc-audit"><div class="sy-npc-audit-head"><strong>Auditoria de NPCs</strong><span>Nenhum NPC cadastrado.</span></div></section>`;
  const resumo=`${report.total} NPCs · nota média ${report.average} de ${report.max} · ${report.complete} completos`;
  const option=(id,label,count,title)=>`<option value="${e(id)}" ${filter===id?'selected':''} title="${e(title)}">${e(label)} (${e(count)})</option>`;
  const fails=Object.entries(AUDIT_CHECKS).map(([id,info])=>option(`fail:${id}`,info.label,report.failCounts[id],info.hint)).join('');
  const warns=Object.entries(AUDIT_WARNINGS).map(([id,info])=>option(`warn:${id}`,info.label,report.warnCounts[id],info.hint)).join('');
  const picker=`<label class="sy-npc-audit-pick"><span>Ver NPCs com</span><select name="npcAuditPick"><option value="all" ${filter==='all'?'selected':''}>Escolha um item…</option><optgroup label="O que falta">${fails}</optgroup><optgroup label="Avisos">${warns}</optgroup></select></label>`;
  const [kind,key]=String(filter).split(':');
  const picked=kind==='fail'&&AUDIT_CHECKS[key]?report.rows.filter(row=>!row.checks[key]):kind==='warn'&&AUDIT_WARNINGS[key]?report.rows.filter(row=>row.warnings[key]):[];
  const rows=picked.slice(0,MAX_LISTED).map(row=>`<li><button class="sy-npc-audit-name" data-op="lib-npc-edit" data-id="${e(row.id)}">${e(row.name||row.id)}</button><small>${e(row.score)}/${e(row.max)}${row.suggestedPlaceId&&key==='place'?' · local sugerido pela biografia':''}</small></li>`).join('');
  const list=picked.length?`<ul class="sy-npc-audit-list">${rows}</ul>${picked.length>MAX_LISTED?`<small>Mostrando ${MAX_LISTED} de ${picked.length}. Exporte o relatório para ver todos.</small>`:''}`:(kind==='fail'||kind==='warn'?'<small>Nenhum NPC neste item.</small>':'<small>Escolha um item para ver quem está nele.</small>');
  return `<section class="sy-npc-audit" aria-label="Auditoria de NPCs"><div class="sy-npc-audit-head"><strong>Auditoria de NPCs</strong><span>${e(resumo)}</span>${button('npc-audit-export','','Exportar relatório (JSON)')}${button('npc-complete','pilot','Completar vazios · piloto (3 fichas)')}${button('npc-complete','all','Completar todos os vazios')}${button('npc-audit','','Fechar')}</div><p class="sy-note">Só leitura: nada é gravado nas fichas. O texto da biografia e as notas não entram no relatório exportado.</p>${picker}${list}</section>`;
}
