// Monstros completos — adapta o texto traduzido (regras de D&D) para a linguagem do Skyfall.
// Referência: fichas oficiais do `skyfall-core.enemies` (lidas em cópia): distância em metros com quadrados "(N q)", dano como
// "2d8+7 pontos de dano &Reference[tipo]", condições como &Reference[...], defesa por "Proteção" (sem CD nem teste de resistência),
// e "metade do dano" quando o ataque erra. Tudo por REGRAS sobre a tradução (nada feito à mão por texto); o que não tem regra clara
// continua com o sentido original e entra na lista de revisão (`review`).

const ATTR={Força:'Força',Destreza:'Destreza',Constituição:'Constituição',Inteligência:'Inteligência',Sabedoria:'Sabedoria',Carisma:'Carisma'};
const ATTR_KEY={Força:'str',Destreza:'dex',Constituição:'con',Inteligência:'int',Sabedoria:'wis',Carisma:'cha'};
const ATTR_RE='(Força|Destreza|Constituição|Inteligência|Sabedoria|Carisma)';
const DAMAGE_KEY={ácido:'acid',contundente:'bludgeoning',gélido:'cold',frio:'cold',ígneo:'fire',fogo:'fire',energético:'energy',elétrico:'lightning',necrótico:'necrotic',perfurante:'piercing',venenoso:'poison',psíquico:'psychic',radiante:'radiant',cortante:'slashing',trovejante:'thunder'};
const DAMAGE_RE=`(${Object.keys(DAMAGE_KEY).join('|')})`;
const CONDITION=[['amedrontad[oa]s?','frightened'],['envenenad[oa]s?','poisoned'],['agarrad[oa]s?','grappled'],['contid[oa]s?','restrained'],['atordoad[oa]s?','stunned'],['paralisad[oa]s?','paralyzed'],['petrificad[oa]s?','petrified'],['encantad[oa]s?','charmed'],['incapacitad[oa]s?','incapacitated'],['cegos?','blinded'],['surd[oa]s?','deafened'],['caíd[oa]s?','prone'],['inconscientes?','unconscious']];
const FUTURE=[['ficará','fica'],['ficarão','ficam'],['sofrerá','sofre'],['cairá','cai'],['será','é'],['terá','tem'],['perderá','perde'],['receberá','recebe'],['tornará','torna'],['morrerá','morre'],['sentirá','sente'],['ganhará','ganha'],['começará','começa'],['não poderá','não pode'],['poderá','pode']];

const W=body=>new RegExp(`(?<![\\p{L}])(?:${body})(?![\\p{L}])`,'giu');
const meters=ft=>{const m=Math.round(ft*3)/10;return String(m).replace('.',',');};
const squares=ft=>ft>0&&Number.isInteger(ft/5)?` (${ft/5} q)`:'';
const fmtDice=d=>d.replace(/\s*([+-])\s*/g,'$1').replace(/\s/g,'');

/** Distâncias: "30 pés" → "9 m (6 q)"; "30/120 pés" → "9/36 m"; milhas ficam e vão para revisão. */
function distances(text,review){
  return text
    .replace(/(\d+)\/(\d+)\s*pés?(?![\p{L}])/gu,(_,a,b)=>`${meters(+a)}/${meters(+b)} m`)
    .replace(/(\d+)\s*pés?(?![\p{L}])/gu,(_,n)=>`${meters(+n)} m${squares(+n)}`)
    .replace(/(\d+)-pés?(?![\p{L}])/gu,(_,n)=>`${meters(+n)} m`);
}
const type=word=>DAMAGE_KEY[word.toLowerCase()];

/** Dano: "28 (6d6 + 7) de dano cortante" → "6d6+7 pontos de dano &Reference[slashing]". Usa a rolagem da ficha quando há (balanceamento). */
function damage(text,ctx,review){
  const rolls=ctx?.damageRolls??null;
  const swap=(dice,t)=>{
    const clean=fmtDice(dice);
    if(!rolls)return clean;
    const match=rolls.find(r=>r.type===t);
    if(!match){review.add('dano no texto sem rolagem equivalente na ficha');return clean;}
    return match.expression;
  };
  return text
    .replace(new RegExp(`\\d+\\s*\\(([^)]*?\\d+d\\d+[^)]*?)\\)\\s*de dano ${DAMAGE_RE}`,'gi'),(_,dice,word)=>`${swap(dice,type(word))} pontos de dano &Reference[${type(word)}]`)
    .replace(new RegExp(`(\\d+d\\d+(?:\\s*[+-]\\s*\\d+)?)\\s*de dano ${DAMAGE_RE}`,'gi'),(_,dice,word)=>`${swap(dice,type(word))} pontos de dano &Reference[${type(word)}]`)
    .replace(/(\d+)\s*\(([^)]*?\d+d\d+[^)]*?)\)\s*(pontos de vida)/gi,(_,n,dice,w)=>`${fmtDice(dice)} ${w}`)
    .replace(/\b(\d+)\s*\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)/g,(_,n,dice)=>fmtDice(dice));
}

function futureToPresent(chunk,review){
  let out=chunk;
  for(const [from,to] of FUTURE)out=out.replace(W(from),to);
  if(/(?<![\p{L}])\p{L}+(rá|rão)(?![\p{L}])/u.test(out))review.add('verbo no futuro depois de "ou" ficou sem conjugar');
  return out;
}
/** Testes de resistência de D&D → ataque contra a Proteção (como as fichas oficiais). */
function saves(text,review){
  let t=text;
  // "deve ser bem-sucedido em um teste de resistência de X CD N ou <consequência>"
  t=t.replace(new RegExp(`(deve|devem|precisa|precisam)\\s+ser\\s+bem-sucedid[oa]s?\\s+em\\s+um\\s+teste\\s+de\\s+resistência\\s+de\\s+${ATTR_RE}\\s+CD\\s+\\d+\\s+ou\\s+([^.]*)`,'gi'),(_,v,a,rest)=>`sofre um ataque contra a Proteção de ${a}; se o ataque acertar, ${futureToPresent(rest,review)}`);
  t=t.replace(new RegExp(`(?<![\\p{L}])que\\s+falhar\\s+n?um\\s+teste\\s+de\\s+resistência\\s+de\\s+${ATTR_RE}\\s+CD\\s+\\d+`,'gi'),(_,a)=>`atingida por um ataque contra a Proteção de ${a}`);
  t=t.replace(/Em um teste de resistência bem-sucedido,/gi,'Se o ataque errar,');
  // "deve fazer um teste de resistência de X CD N, sofrendo <dano> se falhar/em caso de falha, ou metade desse dano se ..."
  t=t.replace(new RegExp(`(?:deve|devem)\\s+fazer\\s+um\\s+teste\\s+de\\s+resistência\\s+de\\s+${ATTR_RE}\\s+CD\\s+\\d+,?\\s+sofrendo\\s+(.+?)\\s+(?:se falhar|em caso de falha|em uma falha),\\s+ou\\s+metade\\s+(?:desse|do)\\s+dano\\s+(?:se tiver sucesso|se for bem-sucedid[oa]s?|em caso de sucesso|se passar)`,'gi'),(_,a,dmg)=>`sofre um ataque contra a Proteção de ${a}: se acertar, sofre ${dmg}; se errar, sofre metade do dano`);
  // "deve fazer um teste de resistência de X CD N" restante
  t=t.replace(new RegExp(`(?:deve|devem)\\s+fazer\\s+um\\s+teste\\s+de\\s+resistência\\s+de\\s+${ATTR_RE}\\s+CD\\s+\\d+`,'gi'),(_,a)=>`sofre um ataque contra a Proteção de ${a}`);
  // qualquer outro "teste de resistência de X CD N"
  t=t.replace(new RegExp(`teste\\s+de\\s+resistência\\s+de\\s+${ATTR_RE}\\s+CD\\s+\\d+`,'gi'),(_,a)=>{review.add('teste de resistência fora dos padrões: trocado por "ataque contra a Proteção", confira a frase');return `ataque contra a Proteção de ${a}`;});
  return t;
}
function attackHeader(text,ctx,review){
  return text.replace(/Ataque\s+(?:de Magia\s+)?(?:Corpo a Corpo|à Distância|Mágico)[^:.]*:\s*[+-]\d+\s+para\s+(?:atingir|acertar)(?:\s*\([^)]*\))?,\s*(?:alcance|distância)\s+([^,]+?),\s*[^.]+?\.\s*Acerto:\s*/gi,(_,range)=>{
    const fixed=distances(range,review);
    if(ctx?.rangeMeters!=null){const m=fixed.match(/([\d,]+)(?:\/[\d,]+)?\s*m/);if(m&&Math.abs(parseFloat(m[1].replace(',','.'))-ctx.rangeMeters)>0.01)review.add('alcance do texto diferente do alcance da ficha');}
    return `Alcance ${fixed}. `;
  });
}
function conditions(text){
  let t=text;
  t=t.replace(/\bessa agarrada\b/gi,'essa condição');
  for(const [body,key] of CONDITION)t=t.replace(W(body),`&Reference[${key}]`);
  return t;
}

/**
 * Adapta uma tradução (D&D) para o Skyfall. `ctx` é opcional e vem da própria habilidade já convertida:
 * { rangeMeters, protection, damageRolls:[{type,expression}] } — o texto passa a repetir o que a ficha rola.
 * Devolve { text, review:[motivos] }.
 */
export function adaptToSkyfall(pt,ctx={}){
  const review=new Set();
  let t=String(pt??'');
  if(/<[^>]*>/.test(t.replace(/<\/?p>/g,''))&&/&Reference\[/.test(t))return {text:t,review:[]};
  const before=t;
  t=attackHeader(t,ctx,review);
  const hadHeader=t!==before;
  t=saves(t,review);
  t=damage(t,ctx,review);
  t=distances(t,review);
  t=conditions(t);
  if(/\bmilhas?\b/i.test(t))review.add('milhas: sem conversão definida');
  if(/\bCD\b/.test(t))review.add('CD restante (ex.: escapar de agarrar, repetir teste): sem regra equivalente clara');
  if(/teste de resistência/i.test(t))review.add('"teste de resistência" restante (ex.: repetir ao fim do turno)');
  if(/\d+\s*pés?(?![\p{L}])/u.test(t))review.add('"pés" restante');
  if(/para atingir|\+\d+ (?:de bônus|para acertar)/.test(t))review.add('bônus de ataque do original restante');
  if(ctx?.protection){const m=t.match(new RegExp(`Proteção de ${ATTR_RE}`));if(m&&ATTR_KEY[m[1]]!==ctx.protection)review.add(hadHeader?`efeito extra contra Proteção de ${m[1]}: a ficha só rola o ataque principal (${ctx.protection})`:`proteção do texto (${m[1]}) difere da ficha (${ctx.protection})`);}
  return {text:t,review:[...review]};
}
