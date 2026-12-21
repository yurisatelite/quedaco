/** Imita o Foundry: dentro de um update, chaves com ponto em QUALQUER objeto viram aninhadas (`{'a.b':1}` → `{a:{b:1}}`). */
export function expandDotted(value){
  if(Array.isArray(value))return value.map(expandDotted);
  if(!value||typeof value!=='object'||value instanceof Set)return value;
  const out={};
  for(const [key,v] of Object.entries(value)){
    const parts=key.split('.');let o=out;
    for(const p of parts.slice(0,-1))o=(o[p]&&typeof o[p]==='object'?o[p]:(o[p]={}));
    o[parts.at(-1)]=expandDotted(v);
  }
  return out;
}
