// Painel das etapas por campo (monster-enrich-stages.mjs). Só monta HTML; quem grava é o motor.
import {STAGES,stagePilotDone} from '../monster-enrich-stages.mjs';
import {REGIONS} from '../book-world.mjs';
import {lootPilotDone} from '../monster-loot.mjs';
import {PILOT_SIZE} from '../monster-enrich.mjs';

const HELP={
  art:'Dá retrato e token às fichas que estão no ícone padrão, usando só arte que já está no servidor (too-many-tokens-dnd, skyfall-core). Onde não há a mesma criatura, usa a mais parecida e avisa na lista. O que não tiver arte nenhuma fica na lista para você escolher ou gerar depois. Só troca o ícone padrão; foto sua não é tocada. Tokens já colocados em cenas não mudam.',
  finish:'Troca o tipo de dano que ficou em inglês e o nome do token. Rode por último.',
  story:'Preenche, na ficha de campo da biografia, Comportamento, O que quer, Ganchos e Origem (história curta) com texto próprio por monstro, e as linhas "Comportamento"/"Motivação" do perfil de caçada que estiverem vazias. Só troca os "—" e "Não informado"; o que você escreveu fica. Rode antes a etapa "Ficha de campo". O arquivo de textos só é carregado ao conferir ou aplicar.',
  region:'Mostra uma região sugerida para cada monstro, a partir dos ambientes do SRD e dos lugares do livro. NADA é gravado sozinho: escolha a região no seletor e clique em Aceitar, ficha por ficha. Sem aceitar, a ficha fica como está.',
  texts:'Troca os textos em inglês das habilidades (SRD 5.1) pela tradução em português, já na linguagem do Skyfall: distância em metros, dano como "2d8+7 pontos de dano", Proteção no lugar de CD e teste de resistência, condições como no sistema; o dano e o alcance repetem o que a habilidade rola. O que não tem regra equivalente clara fica com o sentido original e vai para a lista de revisão. Só troca parágrafos idênticos ao original; texto que você editou não é tocado.',
  field:'Coloca no início da biografia a ficha de campo (porte e tipo, temperamento pela tendência, táticas pelas habilidades, ambientes do SRD) e preenche as linhas "Não informado" do perfil de caçada que o texto cobre. Texto próprio, derivado da ficha; Comportamento, O que quer e Ganchos continuam para você. A região NÃO é definida aqui. Guarda a biografia antiga para desfazer.',
  names:'Traduz o nome do monstro e os nomes das habilidades (glossário em src/glossario-monstros.mjs). O nome em inglês fica guardado (sourceName na ficha, originalName em cada habilidade). Só muda se o nome ainda for o original; nome que você editou não é tocado. Nomes de tokens já colocados em cenas não mudam. Macros ou cenas que citam o nome antigo precisam ser conferidas.',
  heal:'Habilidades de cura de D&D (ex.: Toque Curativo) que só tinham o texto ganham a rolagem de cura. Só entra o que o texto diz com dado; nada é inventado. Piloto em 3 fichas antes de aplicar nas restantes.',
  resist:'Usa resistências, imunidades, perícias e idiomas do SRD 5.1. Só preenche o que está vazio ou no padrão; o que você editou não é tocado. Faça o snapshot antes e o piloto em 3 fichas.'
};
export function renderCompleteness(state,{button,e}){
  const c=state.completeness;
  const report=c?`<p class="sy-note">${c.total} ficha(s): <strong>${c.counts.extra}</strong> Extra, <strong>${c.counts.completo}</strong> Completo, <strong>${c.counts.basico}</strong> Básico, <strong>${c.counts.incompleto}</strong> Incompleto.</p><ul>${Object.entries(c.missing).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<li>${e(k)}: falta em ${n}</li>`).join('')}</ul>`:'';
  return `<details class="sy-library-guide"><summary>Completude dos monstros</summary><p class="sy-note">Só confere (nunca grava). Básico = como os oficiais do Skyfall; Completo = Básico + português, ficha de campo e região; Extra = Completo + espólio.</p><div class="sy-library-tabs">${button('monster-stage','completeness:plan','Conferir agora')}${c?button('monster-stage','completeness:list','Exportar lista (CSV)'):''}</div>${report}</details>`;
}
export function renderLoot(state,{button,e}){
  const st=state.stages?.loot,s=st?.summary;
  const report=s?`<p class="sy-note">Ensaio: ${s.total} ficha(s); <strong>${s.criar}</strong> tabela(s) a criar, ${s.ok} já existem, ${s.semDado} sem sugestão.</p><ul style="max-height:16rem;overflow:auto">${st.rows.filter(r=>r.status!=='ok').map(r=>`<li>${e(r.name)} — ${e(r.note)} ${r.status==='criar'?button('monster-stage',`loot:one:${r.actorId}`,'Criar só esta'):''}</li>`).join('')}</ul>`:'';
  return `<details class="sy-library-guide"><summary>Completar monstros (espólio em tabelas)</summary><p class="sy-note">Cria uma tabela de rolagem por monstro (6 resultados, texto próprio, sem preços) na pasta "QUEDAÇO — Espólio de monstros". Nada fica na ficha além do vínculo. Piloto em 3, só então as restantes; "Desfazer" apaga só as tabelas criadas aqui que você não editou.</p><div class="sy-library-tabs">${button('monster-stage','loot:plan','2 · Ensaio')}${s?.criar?button('monster-stage','loot:pilot',`3 · Piloto: ${Math.min(3,s.criar)} tabela(s)`)+(lootPilotDone(state.__game)?button('monster-stage','loot:apply',`4 · Criar as ${s.criar} restantes`):''):''}${s?button('monster-stage','loot:list','Exportar lista (CSV)'):''}${button('monster-stage','loot:undo','Desfazer')}</div>${st?.message?`<p class="sy-alert" role="status">${e(st.message)}</p>`:''}${report}</details>`;
}
export function renderStages(state,game,{button,e}){
  state.__game=game;
  return renderCompleteness(state,{button,e})+renderLoot(state,{button,e})+Object.values(STAGES).map(stage=>{
    const st=state.stages?.[stage.id],s=st?.summary;
    const report=s?`<p class="sy-note">Ensaio: ${s.total} ficha(s); <strong>${s.ajustar}</strong> com campos a preencher (${s.campos} campos), ${s.ok} já completas, ${s.editado} com campos editados por você (não tocados), ${s.semFonte} sem fonte.${s.revisao?` <strong>${s.revisao} habilidade(s) com texto para revisar</strong> (a lista completa sai no CSV).`:''}</p><ul style="max-height:16rem;overflow:auto">${st.rows.filter(r=>r.status!=='ok').map(r=>`<li>${e(r.name)} — ${e(r.note)} ${r.status==='ajustar'?button('monster-stage',`${stage.id}:one:${r.actorId}`,'Aplicar só esta'):''}</li>`).join('')}</ul>`:'';
    if(stage.id==='region'){
      const opts=sel=>REGIONS.map(r=>`<option value="${e(r.id)}"${r.id===sel?' selected':''}>${e(r.name)}</option>`).join('');
      const rows=(st?.rows??[]).filter(r=>r.status==='ajustar'||r.meta?.choices?.length===0&&r.status!=='ok');
      const list=s?`<p class="sy-note">${s.total} ficha(s); <strong>${s.ajustar}</strong> com sugestão, ${s.ok} já com região, ${s.semFonte} sem fonte.</p><ul style="max-height:20rem;overflow:auto">${rows.map(r=>r.status==='ajustar'?`<li>${e(r.name)} — ${e(r.changes[0].label)}<br><select name="monsterRegionPick" data-actor="${e(r.actorId)}">${opts(r.changes[0].to)}</select> ${button('monster-stage',`region:one:${r.actorId}`,'Aceitar')}</li>`:`<li>${e(r.name)} — ${e(r.note)}</li>`).join('')}</ul>`:'';
      return `<details class="sy-library-guide"><summary>Completar monstros (${e(stage.label)})</summary><p class="sy-note">${e(HELP.region)}</p><div class="sy-library-tabs">${button('monster-stage','region:plan','Sugerir regiões')}${s?button('monster-stage','region:list','Exportar lista (CSV)'):''}${button('monster-stage','region:undo','Desfazer regiões aceitas')}</div>${st?.message?`<p class="sy-alert" role="status">${e(st.message)}</p>`:''}${list}</details>`;
    }
    return `<details class="sy-library-guide"><summary>Completar monstros (${e(stage.label)})</summary><p class="sy-note">${e(HELP[stage.id]??'')}</p><div class="sy-library-tabs">${button('monster-stage',`${stage.id}:plan`,'2 · Ensaio')}${s?.faltando?button('monster-stage',`${stage.id}:pilot`,`3 · Piloto: ${Math.min(PILOT_SIZE,s.faltando)} ficha(s)`)+(stagePilotDone(game,stage.id)?button('monster-stage',`${stage.id}:apply`,`4 · Aplicar nas ${s.faltando} restantes`):''):''}${s?button('monster-stage',`${stage.id}:list`,'Exportar lista (CSV)'):''}${button('monster-stage',`${stage.id}:undo`,'Desfazer')}</div>${st?.message?`<p class="sy-alert" role="status">${e(st.message)}</p>`:''}${report}</details>`;
  }).join('');
}
