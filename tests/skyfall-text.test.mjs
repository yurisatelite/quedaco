import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {adaptToSkyfall} from '../src/skyfall-text.mjs';
import {itemContext} from '../src/monster-enrich-stages.mjs';

const en=JSON.parse(fs.readFileSync(new URL('./fixtures/srd-textos-en.json',import.meta.url),'utf8'));
const {default:pt}=await import('../src/dados/textos-habilidades.mjs');
const all=Object.keys(pt).map(h=>({h,pt:pt[h],...adaptToSkyfall(pt[h])}));

const dice=t=>(t.replace(/&Reference\[[^\]]*\]/g,' ').match(/\d+d\d+(?:\s*[+-]\s*\d+)?/g)||[]).map(x=>x.replace(/\s/g,'')).sort().join(',');
test('adaptar não perde nenhum dado nem modificador de dano',()=>{
  const bad=all.filter(r=>dice(r.pt)!==dice(r.text)).map(r=>`${r.h}: ${dice(r.pt)} ≠ ${dice(r.text)}`);
  assert.deepEqual(bad,[]);
});
test('toda distância virou metros (1 q = 1,5 m) e a conversão confere com o original',()=>{
  const bad=[];
  for(const r of all){
    for(const [,n] of r.pt.matchAll(/(\d+)\s*pés?\b(?!\/)/g)){
      const m=String(Math.round(n*3)/10).replace('.',',');
      if(!r.text.includes(`${m} m`))bad.push(`${r.h}: ${n} pés sem ${m} m`);
    }
  }
  assert.deepEqual(bad,[]);
});
test('nenhum "pés", "CD", "teste de resistência" ou "para atingir" sobra sem estar na lista de revisão',()=>{
  const bad=[];
  for(const r of all){
    const has=(re,reason)=>{if(re.test(r.text)&&!r.review.some(x=>x.includes(reason)))bad.push(`${r.h}: sobrou ${reason} sem motivo`);};
    has(/\d+\s*pés?(?![\p{L}])/u,'pés');has(/(?<![\p{L}])CD(?![\p{L}])/u,'CD');has(/teste de resistência/i,'teste de resistência');has(/para (atingir|acertar)/,'bônus de ataque');
  }
  assert.deepEqual(bad,[]);
});
test('nenhum número inventado nem perdido (fora o que as regras trocam: média do dano, CD, bônus de ataque e distâncias)',()=>{
  const strip=(t,side)=>side==='pt'
    ?t.replace(/\d+\/\d+\s*pés?/g,' ').replace(/\d+\s*pés?/g,' ').replace(/CD\s+\d+/g,' ').replace(/[+-]\d+\s+para\s+(?:atingir|acertar)/g,' ').replace(/\b\d+\s*\((?=[^)]*\d+d\d+)/g,'(')
    :t.replace(/&Reference\[[^\]]*\]/g,' ').replace(/[\d,]+\/[\d,]+\s*m\b/g,' ').replace(/[\d,]+\s*m(?![\p{L}])(?:\s*\(\d+ q\))?/gu,' ').replace(/CD\s+\d+/g,' ');
  const nums=t=>(t.match(/\d+/g)||[]).sort().join(',');
  const bad=all.filter(r=>nums(strip(r.pt,'pt'))!==nums(strip(r.text,'sky'))).map(r=>`${r.h}\n  ${r.pt.slice(0,160)}\n  ${r.text.slice(0,160)}`);
  assert.deepEqual(bad.slice(0,5),[]);
});
test('exemplos de linguagem do Skyfall: ataque, proteção, condição, metade do dano',()=>{
  assert.equal(adaptToSkyfall('Ataque Corpo a Corpo com Arma: +11 para atingir, alcance 10 pés, um alvo. Acerto: 28 (6d6 + 7) de dano cortante.').text,'Alcance 3 m (2 q). 6d6+7 pontos de dano &Reference[slashing].');
  assert.equal(adaptToSkyfall('O dragão exala fogo em um cone de 60 pés. Cada criatura nessa área deve fazer um teste de resistência de Destreza CD 21, sofrendo 66 (12d10) de dano ígneo se falhar, ou metade desse dano se tiver sucesso.').text,'O dragão exala fogo em um cone de 18 m (12 q). Cada criatura nessa área sofre um ataque contra a Proteção de Destreza: se acertar, sofre 12d10 pontos de dano &Reference[fire]; se errar, sofre metade do dano.');
  const t=adaptToSkyfall('O alvo deve ser bem-sucedido em um teste de resistência de Sabedoria CD 21 ou ficará amedrontado por 1 minuto.');
  assert.equal(t.text,'O alvo sofre um ataque contra a Proteção de Sabedoria; se o ataque acertar, fica &Reference[frightened] por 1 minuto.');
  assert.deepEqual(t.review,[]);
});
test('coerência com a ficha: dano do texto usa a rolagem da habilidade; alcance e proteção divergentes vão para revisão',()=>{
  const item={system:{range:{value:3,units:'m'},attack:{protection:'dex'},rolls:{a:{type:'attack',terms:[{expression:'@str'}]},d:{type:'damage',terms:[{expression:'3d10+8',flavor:'piercing'}]}}}};
  const ctx=itemContext(item);
  assert.deepEqual(ctx,{rangeMeters:3,protection:'dex',damageRolls:[{type:'piercing',expression:'3d10+8'}]});
  const ok=adaptToSkyfall('Ataque Corpo a Corpo com Arma: +14 para atingir, alcance 10 pés, um alvo. Acerto: 19 (2d10 + 8) de dano perfurante.',ctx);
  assert.equal(ok.text,'Alcance 3 m (2 q). 3d10+8 pontos de dano &Reference[piercing].');
  assert.deepEqual(ok.review,[]);
  const bad=adaptToSkyfall('Ataque Corpo a Corpo com Arma: +14 para atingir, alcance 15 pés, um alvo. Acerto: 19 (2d10 + 8) de dano ígneo.',ctx);
  assert.ok(bad.review.some(x=>/alcance/.test(x)));assert.ok(bad.review.some(x=>/sem rolagem/.test(x)));
  const prot=adaptToSkyfall('O alvo deve ser bem-sucedido em um teste de resistência de Força CD 15 ou ficará caído.',{protection:'dex'});
  assert.ok(prot.review.some(x=>/proteção do texto/.test(x)));
});
test('texto já adaptado não é adaptado duas vezes',()=>{
  const once=adaptToSkyfall('O dragão exala em um cone de 60 pés.').text;
  assert.equal(adaptToSkyfall(once).text,once);
});
test('o tamanho da lista de revisão fica registrado (sem crescer sem aviso)',()=>{
  const review=all.filter(r=>r.review.length).length;
  assert.ok(review<=170,`lista de revisão cresceu: ${review}`);
  assert.ok(Object.keys(en).length===all.length);
});
