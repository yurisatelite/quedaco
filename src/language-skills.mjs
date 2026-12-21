// Regras de idioma das fichas: cada idioma tem duas marcas, Interpretar (lê e entende) e Dialogar (fala e escreve).
// Lógica pura: sem depender de `game`/`CONFIG` globais (recebem por parâmetro, com padrão em globalThis).
// Marcas ficam em actor.flags.quedaco.languageSkills = { <idioma>: { interpretar: bool, dialogar: bool } }.
// A lista de idiomas continua sendo actor.system.languages (Array ou Set). Marca ausente = verdadeira (ficha antiga).
export const COMMON='common';
export const SKILL_KEYS=['interpretar','dialogar'];
export const CANNOT_WRITE_REASON='Conhece, mas não sabe dialogar neste idioma';
const ID_PATTERN=/^[a-z0-9_-]{1,32}$/;

export const normalizeLanguageId=value=>String(value??'').trim().toLowerCase();
export const isValidLanguageId=value=>ID_PATTERN.test(normalizeLanguageId(value));

// ── Registro e rótulos (a partir de CONFIG.SKYFALL.languages) ──
/** Lista [{id,label}] de todos os idiomas do Skyfall, Comum primeiro. */
export function languageRegistry(gameRef=globalThis.game,configRef=globalThis.CONFIG){
  const table=configRef?.SKYFALL?.languages??{};
  const ids=[COMMON,...Object.keys(table).map(normalizeLanguageId).filter(id=>id!==COMMON)];
  return [...new Set(ids)].map(id=>({id,label:languageLabel(id,gameRef,configRef)}));
}
/** Nome do idioma na língua do Foundry; sem tradução, o id com a primeira letra maiúscula (Comum para common). */
export function languageLabel(id,gameRef=globalThis.game,configRef=globalThis.CONFIG){
  const key=normalizeLanguageId(id),entry=configRef?.SKYFALL?.languages?.[key];
  const localized=entry?.label&&gameRef?.i18n?.localize?.(entry.label);
  // Rótulo que é chave de tradução (A.B) sem tradução cai no id; rótulo já em texto é usado como está.
  if(localized&&(localized!==entry.label||!/^[\w-]+(\.[\w-]+)+$/.test(entry.label)))return localized;
  return key===COMMON?'Comum':key.charAt(0).toUpperCase()+key.slice(1);
}

// ── Marcas do ator ──
const listOf=actor=>{const raw=actor?.system?.languages;return raw?Array.from(raw):[];};
/** Mapa {id:{interpretar,dialogar}} dos idiomas do ator. Comum sempre presente e sempre true/true. Ator nulo = só Comum. */
export function languageSkills(actor){
  const stored=actor?.flags?.quedaco?.languageSkills??{},result={[COMMON]:{interpretar:true,dialogar:true}};
  for(const raw of listOf(actor)){
    const id=normalizeLanguageId(raw);if(!id||id===COMMON)continue;
    const mark=stored[id]??{};
    result[id]={interpretar:mark.interpretar!==false,dialogar:mark.dialogar!==false};
  }
  return result;
}
/** Lê o idioma (Comum sempre; idioma que o ator não tem = false; ator nulo = só Comum). */
export const canInterpret=(actor,lang)=>languageSkills(actor)[normalizeLanguageId(lang)]?.interpretar===true;
export const canDialogue=(actor,lang)=>languageSkills(actor)[normalizeLanguageId(lang)]?.dialogar===true;

/** Opções para um seletor de escrita: [{id,label,enabled,reason}]. Só idiomas que o ator tem; sem Dialogar fica desativado. */
export function writableLanguagesFor(actor,registry=languageRegistry()){
  const skills=languageSkills(actor),known=new Map((registry??[]).map(entry=>[normalizeLanguageId(entry.id),entry.label]));
  const ids=[...known.keys()].filter(id=>skills[id]);
  for(const id of Object.keys(skills))if(!ids.includes(id))ids.push(id);
  return ids.map(id=>{
    const enabled=skills[id].dialogar,label=known.get(id)??(id.charAt(0).toUpperCase()+id.slice(1));
    return {id,label,enabled,reason:enabled?'':CANNOT_WRITE_REASON};
  });
}

/** Objeto de update para actor.update(): {'flags.quedaco.languageSkills.<id>.<key>': bool}. Lança erro em português se inválido. */
export function skillsUpdate(actor,lang,key,value){
  const id=normalizeLanguageId(lang);
  if(!ID_PATTERN.test(id))throw new RangeError('Idioma inválido.');
  if(id===COMMON)throw new RangeError('O Comum é sempre dominado e não pode ser alterado.');
  if(!SKILL_KEYS.includes(key))throw new RangeError('Marca inválida. Use interpretar ou dialogar.');
  return {[`flags.quedaco.languageSkills.${id}.${key}`]:Boolean(value)};
}

/**
 * Update de uma marca com coerência: quem dialoga também interpreta (marcar Dialogar marca Interpretar)
 * e quem não interpreta não dialoga (desmarcar Interpretar desmarca Dialogar). Devolve uma ou duas chaves.
 */
export function languageSkillChange(skills,lang,key,value){
  const id=normalizeLanguageId(lang),on=Boolean(value),update=skillsUpdate(null,id,key,on);
  if(key==='dialogar'&&on&&skills?.[id]?.interpretar!==true)Object.assign(update,skillsUpdate(null,id,'interpretar',true));
  if(key==='interpretar'&&!on&&skills?.[id]?.dialogar!==false)Object.assign(update,skillsUpdate(null,id,'dialogar',false));
  return update;
}

// ── Embaralhar (escrita ilegível de cada idioma) ──
// Faixas Unicode usadas como "escrita" de cada idioma. Sem depender de fontes instaladas.
const SCRIPTS={
  abyssal:[[0x1681,0x169A]],            // Ogham
  anuri:[[0x1401,0x1450]],              // Sílabas aborígenes canadenses
  bo:[[0x2D30,0x2D65]],                 // Tifinague
  celestial:[[0x0531,0x0556]],          // Armênio
  draconic:[[0x16A0,0x16EA]],           // Rúnico
  toranio:[[0x10A0,0x10C5]],            // Georgiano
  elvish:[[0x1200,0x1248]],             // Etíope
  kia:[[0x0780,0x07A5]],                // Thaana
  kishi:[[0x13A0,0x13F4]],              // Cherokee
  vampy:[[0x0D05,0x0D39]]               // Malaiala
};
const FALLBACK_SCRIPT=[[0x16A0,0x16EA]];
function hash(value){let h=2166136261;for(const char of String(value)){h^=char.codePointAt(0);h=Math.imul(h,16777619)>>>0;}return h>>>0;}

/** Embaralha de forma determinística: a mesma letra sempre vira o mesmo símbolo do idioma. Pontuação e espaços ficam. */
export function scrambleText(text,lang){
  const id=normalizeLanguageId(lang),ranges=SCRIPTS[id]??FALLBACK_SCRIPT,seed=hash(id);
  const pool=ranges.flatMap(([from,to])=>Array.from({length:to-from+1},(_,index)=>from+index));
  return Array.from(String(text??'')).map(char=>{
    if(!/[\p{L}\p{N}]/u.test(char))return char;
    const code=char.toLocaleLowerCase().codePointAt(0);
    return String.fromCodePoint(pool[(Math.imul(code,2654435761)+seed>>>0)%pool.length]);
  }).join('');
}

const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
const safeCode=n=>Number.isInteger(n)&&n>0&&n<=0x10FFFF&&!(n>=0xD800&&n<=0xDFFF)?String.fromCodePoint(n):'';
const decode=text=>text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,name)=>{
  if(name[0]==='#')return safeCode(name[1].toLowerCase()==='x'?parseInt(name.slice(2),16):parseInt(name.slice(1),10));
  return ENTITIES[name.toLowerCase()]??'';
});
const encode=text=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
// Enrichers do Foundry: @UUID[...]{rótulo}, &Reference[...]{rótulo} (rótulo embaralhado, resto removido) e [[/r ...]].
const ENRICHER=/[@&][A-Za-z]+\[[^\]]*\](?:\{([^}]*)\})?|\[\[[\s\S]*?\]\]/g;
const scrambleChunk=(text,lang)=>scrambleText(text.replace(ENRICHER,(all,label)=>label??''),lang);
const DROP_BLOCK=/<(script|style)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi;
const KEEP_ATTR=/\sclass\s*=\s*("[^"<>]*"|'[^'<>]*')/i;

/**
 * Embaralha só o texto de um HTML (tokenizador simples, sem DOM): as tags ficam, mas sem atributos
 * (title, alt, href, data-*, aria-*, style...) exceto class. Imagens, scripts, estilos e comentários saem.
 */
export function scrambleHTML(html,lang){
  const source=String(html??'').replace(DROP_BLOCK,'');
  return source.split(/(<[^>]*>)/).map(part=>{
    if(part.startsWith('<')&&part.endsWith('>')){
      const match=/^<(\/?)([a-z][a-z0-9-]*)/i.exec(part);
      if(!match||match[2].toLowerCase()==='img')return '';
      const klass=match[1]?'':(KEEP_ATTR.exec(part)?.[0]??'');
      return `<${match[1]}${match[2].toLowerCase()}${klass}${/\/>$/.test(part)?' /':''}>`;
    }
    return part?encode(scrambleChunk(decode(part),lang)):'';
  }).join('');
}
