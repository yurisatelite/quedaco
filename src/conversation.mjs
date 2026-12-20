// Etapa 8 do plano de NPCs (parte pura da T28, docs/T28-DIALOGO-DE-VENDA.md seção 4.3):
// as falas de um NPC. Sem Foundry, testável em Node.
import {ATTITUDES,DEFAULT_ATTITUDE} from './negotiation.mjs';

export const MAX_LINES=3;
/** Aviso mostrado nos campos de nota/falas: no Foundry nada guardado no mundo é secreto para quem tem login. */
export const SECRET_WARNING='Não guarde segredo aqui: qualquer pessoa com login pode ler este texto.';
const MAX_LENGTH=240;

/** Falas padrão por atitude (T28, seção 2 item 4). Provisórias: a Mestra reescreve. */
export const DEFAULT_LINES=Object.freeze({
  hostil:['Ah, é você. Fale logo o que quer, não tenho o dia todo.','Os preços são esses. Se não gostar, a porta está logo ali.','Mexeu em algo sem pagar, e a conversa acaba.'],
  negativo:['Pois não… mas não espere milagres.','Estoque é o que está à vista. Preço também.','Olhe com cuidado e decida logo.'],
  indiferente:['Boas. Dê uma olhada, nada está escondido.','Preço de tabela, sem enrolação.','Se precisar de algo, é só chamar.'],
  prestativo:['Ora, bem-vindos! Entrem, entrem.','Deixe-me ver se tenho algo que sirva ao grupo.','Pra quem trata bem, eu trato melhor.'],
  aliado:['Que bom ver vocês! Chegaram na hora certa.','Pra vocês eu guardei o que tenho de melhor.','Hoje o preço sai bem mais em conta. Amigo é amigo.']
});

const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,MAX_LENGTH);

/** Texto do editor (uma fala por linha) → lista de até 3 falas não vazias. */
export function parseDialogueText(text){
  return String(text??'').split(/\r?\n/).map(clean).filter(Boolean).slice(0,MAX_LINES);
}

/** As falas escritas (até 3); sem nenhuma, o texto padrão da atitude. Atitude desconhecida cai em "indiferente". */
export function dialogueLines(flag){
  const written=(Array.isArray(flag?.dialogue?.lines)?flag.dialogue.lines:[]).map(clean).filter(Boolean).slice(0,MAX_LINES);
  if(written.length)return {lines:written,custom:true};
  const attitude=ATTITUDES[flag?.shop?.attitude]?flag.shop.attitude:DEFAULT_ATTITUDE;
  return {lines:[...DEFAULT_LINES[attitude]],custom:false,attitude};
}
