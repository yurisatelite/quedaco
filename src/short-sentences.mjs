// Frases curtas de ficha que sobram em inglês ("The sphinx makes two claw attacks."): tradução por molde.
// Sem sujeito de propósito: cabe em qualquer criatura e fica curta. O que não casar com um molde volta igual.
const NUMBER={one:'um',a:'um',an:'um',two:'dois',three:'três',four:'quatro',five:'cinco',six:'seis'};
const ATTACK={melee:'corpo a corpo',ranged:'à distância',weapon:'com arma',claw:'de garra',bite:'de mordida',tail:'de cauda',tentacle:'de tentáculo',slam:'de pancada',fist:'de punho',touch:'de toque',
  shortsword:'com espada curta',longsword:'com espada longa',greatsword:'com montante',greatclub:'com clava grande',greataxe:'com machado grande',morningstar:'com maça estrela',scimitar:'com cimitarra',mace:'com maça',spear:'com lança',hoof:'de casco',horn:'de chifre',beak:'de bico',wing:'de asa',gore:'de chifrada'};
const SKILL={'Wisdom (Perception)':'Percepção (Sabedoria)','Wisdom (Insight)':'Intuição (Sabedoria)','Dexterity (Stealth)':'Furtividade (Destreza)'};
const RULES=[
  [/^(?:The|This) [\w' -]+ makes (one|a|an|two|three|four|five|six) ([a-z]+) attacks?\.$/i,(all,n,kind)=>ATTACK[kind.toLowerCase()]?`Faz ${NUMBER[n.toLowerCase()]} ataque${/^(one|an?)$/i.test(n)?'':'s'} ${ATTACK[kind.toLowerCase()]}.`:all],
  [/^The [\w' -]+ makes (two|three|four|five|six) attacks\.$/i,(_all,n)=>`Faz ${NUMBER[n.toLowerCase()]} ataques.`],
  [/^The [\w' -]+ makes one unarmed strike\.$/i,()=>'Faz um ataque desarmado.'],
  [/^The [\w' -]+ makes a (\w+ \(\w+\)) check\.$/i,(all,skill)=>SKILL[skill]?`Faz um teste de ${SKILL[skill]}.`:all],
  [/^The [\w -]+'s weapon attacks are magical\.$/i,()=>'Os ataques com arma desta criatura são mágicos.'],
  [/^The [\w' -]+ ignores movement restrictions caused by webbing\.$/i,()=>'Ignora restrições de movimento causadas por teias.'],
  [/^Magical darkness doesn't impede the [\w -]+'s darkvision\.$/i,()=>'Escuridão mágica não atrapalha a visão no escuro desta criatura.'],
  [/^The [\w' -]+ has advantage on (\w+ \(\w+\)) checks that rely on (smell|sight|hearing|hearing or smell)\.$/i,(all,skill,sense)=>SKILL[skill]?`Tem vantagem em testes de ${SKILL[skill]} que usem ${{smell:'o olfato',sight:'a visão',hearing:'a audição','hearing or smell':'a audição ou o olfato'}[sense.toLowerCase()]}.`:all],
  [/^The [\w' -]+ has advantage on Dexterity \(Stealth\) checks made to hide in snowy terrain\.$/i,()=>'Tem vantagem em testes de Furtividade (Destreza) para se esconder na neve.'],
  [/^The [\w' -]+ casts a cantrip\.$/i,()=>'Lança um truque.'],
  [/^The [\w' -]+ magically regains \d+ \((\d+d\d+)\s*([+-])\s*(\d+)\) hit points\.$/i,(_all,dice,sign,bonus)=>`Recupera ${dice}${sign}${bonus} pontos de vida por magia.`],
  [/^While the [\w' -]+ remains motionless, it is indistinguishable from a dead shrub\.$/i,()=>'Parada, é idêntica a um arbusto morto.'],
  [/^The [\w' -]+ uses Fire Ray twice\.$/i,()=>'Usa o Raio de Fogo duas vezes.'],
  [/^The [\w' -]+ makes (\d+d\d+) Rotting Touch attacks\.$/i,(_all,dice)=>`Faz ${dice} ataques de Toque Apodrecedor.`]
];
/** Uma frase. Devolve a tradução ou o próprio texto. */
export function shortSentence(text){
  const raw=String(text).trim(),cost=/^\(Costs (\d) Actions\)\.?\s*/i.exec(raw),body=(cost?raw.slice(cost[0].length):raw).replace(/’/g,"'").replace(/&#39;|&apos;/g,"'");
  for(const [pattern,replace] of RULES)if(pattern.test(body)){const done=body.replace(pattern,replace);return done===body?String(text):`${cost?`Custa ${cost[1]} ações. `:''}${done}`;}
  return String(text);
}
/** Aplica por parágrafo, inclusive depois de "Referência original:". */
export const shortSentences=html=>String(html).replace(/<p>([^<]*)<\/p>/g,(whole,inner)=>{
  const at=/^(Referência original:\s*)(.*)$/s.exec(inner),text=at?at[2]:inner,done=shortSentence(text);
  return done===text?whole:`<p>${at?at[1]:''}${done}</p>`;
});
