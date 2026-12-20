// Gera src/dados/srd-monstros.mjs (só os campos que as etapas usam) a partir do JSON do tools/buscar-srd.mjs.
// Uso: node tools/gerar-srd-compacto.mjs caminho/srd-monstros.json
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const KEYS=['name','size','type','alignment','damage_resistances','damage_immunities','damage_vulnerabilities','condition_immunities','skills','languages','challenge_rating','environments'];
const empty=v=>v==null||v===''||(typeof v==='object'&&!Object.keys(v).length);
const list=JSON.parse(readFileSync(process.argv[2],'utf8')).map(m=>Object.fromEntries(KEYS.filter(k=>!empty(m[k])).map(k=>[k,m[k]])));
const head='// SRD 5.1 (Wizards of the Coast), CC-BY 4.0; ver NOTICE-SRD.md. Gerado por tools/gerar-srd-compacto.mjs: não edite à mão.\n';
writeFileSync(resolve(import.meta.dirname,'../src/dados/srd-monstros.mjs'),`${head}export default [\n${list.map(m=>JSON.stringify(m)).join(',\n')}\n];\n`);
console.log(`${list.length} criaturas`);
