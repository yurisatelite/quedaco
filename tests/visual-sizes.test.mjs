import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const css=readdirSync('styles').filter(name=>name.endsWith('.css')&&name!=='quedaco-sizes.css').map(name=>[name,readFileSync(`styles/${name}`,'utf8').replace(/\/\*[\s\S]*?\*\//g,'')]);
test('letra e canto só usam a escala de quedaco-sizes.css (menos números gigantes e pílulas)',()=>{
  for(const [name,text] of css){
    for(const [,size] of text.matchAll(/font(?:-size)?:[^;}]*?([\d.]+)px/g))assert.ok(Number(size)>=40,`${name}: letra solta de ${size}px`);
    for(const [,radius] of text.matchAll(/border-radius:([^;}]+)/g))for(const [,n] of radius.matchAll(/\b(\d+)px/g))assert.ok(Number(n)<=2||Number(n)===999,`${name}: canto solto de ${n}px`);
  }
});
test('espaços até 24 px seguem 2, 4, 6, 8, 12, 16, 20, 24',()=>{
  const ok=new Set([0,1,2,4,6,8,12,16,20,24]);
  for(const [name,text] of css)for(const [,value] of text.matchAll(/(?<![a-z-])(?:padding|margin|gap|row-gap|column-gap|(?:padding|margin)-[a-z]+):([^;}]+)/g)){
    if(/calc|var|min\(/.test(value))continue;
    for(const [,n] of value.matchAll(/(?<![\d.])(\d+)px/g))assert.ok(Number(n)>24||ok.has(Number(n)),`${name}: espaço solto de ${n}px em "${value}"`);
  }
});
test('toda variável de tamanho usada existe',()=>{
  const base=readFileSync('styles/quedaco-sizes.css','utf8');
  for(const [name,text] of css)for(const [,token] of text.matchAll(/var\((--qd-(?:letra|canto|controle)[a-z-]*)/g))assert.ok(base.includes(`${token}:`),`${name}: ${token}`);
});
