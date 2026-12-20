import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const dir=new URL('../styles/',import.meta.url),css=f=>readFileSync(new URL(f,dir),'utf8');
test('a caixa de marcar tem um estilo só, na paleta comum, e ela é o último CSS carregado',()=>{
  const styles=JSON.parse(readFileSync(new URL('../module.json',import.meta.url),'utf8')).styles;
  assert.equal(styles.at(-1),'styles/quedaco-palette.css');
  assert.match(css('quedaco-palette.css'),/input\[type=checkbox\]::before/);
  for(const file of readdirSync(dir).filter(f=>f.endsWith('.css')&&f!=='quedaco-palette.css'))for(const rule of css(file).replace(/\/\*[\s\S]*?\*\//g,'').match(/[^{}]+\{[^{}]*\}/g)??[]){
    const [selector,body]=rule.split('{');
    if(/\[type="?checkbox"?\]/.test(selector.replace(/:not\([^)]*\)/g,'')))assert.doesNotMatch(body,/appearance|width|height|background|border/,`${file}: ${selector.trim()}`);
  }
});
