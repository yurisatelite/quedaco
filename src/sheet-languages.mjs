// Idiomas na ficha: lista com as marcas Interpretar e Dialogar (regras em language-skills.mjs).
import {COMMON,SKILL_KEYS,languageSkills,languageLabel,languageSkillChange} from './language-skills.mjs';

export const SKILL_LABELS={interpretar:'Interpretar',dialogar:'Dialogar'};
export const SKILL_HINTS={interpretar:'Lê e entende o que está escrito neste idioma.',dialogar:'Fala e escreve neste idioma. Quem dialoga também interpreta.'};
export const escapeHtml=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

const mark=(id,key,on,editable)=>`<button type="button" role="checkbox" class="qd-lang-mark" data-qd-lang="${escapeHtml(id)}" data-qd-skill="${key}" aria-checked="${on}" title="${escapeHtml(SKILL_HINTS[key])}"${editable?'':' disabled'}><span class="qd-lang-box" aria-hidden="true"></span>${SKILL_LABELS[key]}</button>`;

/** HTML da lista de idiomas. Comum aparece sem marcas; sem permissão, as marcas ficam desativadas. */
export function languageListHtml(actor,{editable=false,labelOf=id=>languageLabel(id)}={}){
  const skills=languageSkills(actor);
  const rows=Object.keys(skills).map(id=>{
    const name=`<span class="qd-lang-name">${escapeHtml(labelOf(id))}</span>`;
    if(id===COMMON)return `<li class="qd-lang-row qd-lang-common" title="Todo personagem domina o Comum.">${name}</li>`;
    return `<li class="qd-lang-row">${name}<span class="qd-lang-marks">${SKILL_KEYS.map(key=>mark(id,key,skills[id][key],editable)).join('')}</span></li>`;
  });
  return `<ul class="qd-lang-list">${rows.join('')}</ul>`;
}

/** Troca o conteúdo dos blocos .languages da ficha pela lista com marcas. Sem bloco, não faz nada. */
export function renderLanguageBlocks(root,actor,{editable=false,labelOf}={}){
  const blocks=root?.querySelectorAll?.('.languages');
  if(!blocks?.length)return 0;
  const html=languageListHtml(actor,{editable,labelOf});
  for(const block of blocks){
    // Ficha do Skyfall v14: título em .form-label e conteúdo em .form-fields > .values (mantidos, só o conteúdo muda).
    // Ficha antiga: título em label/h4, resto removido.
    const fields=block.querySelector('.form-fields');
    if(fields)fields.innerHTML=`<div class="values qd-lang">${html}</div>`;
    else{
      const title=block.querySelector('.form-label,label,h4');
      for(const child of [...block.children])if(child!==title)child.remove();
      block.insertAdjacentHTML('beforeend',`<div class="qd-lang">${html}</div>`);
    }
    const box=block.querySelector('.qd-lang');
    if(editable)box.addEventListener('click',event=>{
      const button=event.target?.closest?.('[data-qd-skill]');
      if(!button||button.disabled)return;
      event.preventDefault();event.stopPropagation();
      const change=languageSkillChange(languageSkills(actor),button.dataset.qdLang,button.dataset.qdSkill,button.getAttribute('aria-checked')!=='true');
      actor.update(change);
    });
  }
  return blocks.length;
}
