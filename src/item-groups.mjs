// Categorias simples da aba Itens. O livro divide em 15; para achar rápido, o painel mostra 7.
const CLOTHES=/^Roupas /;
export const ITEM_GROUPS=[
  {id:'armas',label:'Armas',hint:'corpo a corpo, à distância, de fogo e munição',categories:['Armas simples','Armas marciais','Armas regionais','Armas de fogo','Munição']},
  {id:'equipamentos',label:'Equipamentos',hint:'armaduras, escudos e roupas',categories:['Armaduras e escudos','Vestimentas']},
  {id:'utilitarios',label:'Utilitários',hint:'ferramentas, viagem e engenhocas',categories:['Equipamentos','Engenhocas magitec']},
  {id:'consumiveis',label:'Consumíveis',hint:'poções e venenos',categories:['Consumíveis']},
  {id:'magicos',label:'Mágicos',hint:'artefatos, sigilos e sinapses',categories:['Artefatos do Sangue Macabro','Sigilos','Sinapses']},
  {id:'materiais',label:'Materiais',hint:'para forjar e criar',categories:['Materiais especiais']},
  {id:'servicos',label:'Serviços',hint:'hospedagem, comida e transporte',categories:['Serviços e transporte']}
];
/** Ícone de cada categoria nos botões da aba Itens. */
export const ITEM_GROUP_ICON={'':'fa-layer-group',armas:'fa-khanda',equipamentos:'fa-shield-halved',utilitarios:'fa-toolbox',consumiveis:'fa-flask',magicos:'fa-wand-sparkles',materiais:'fa-gem',servicos:'fa-route',outros:'fa-box-archive'};
const OTHER={id:'outros',label:'Outros',hint:'',categories:[]};
export function itemGroup(item){
  if(item?.category==='Equipamentos'&&CLOTHES.test(String(item.name??'')))return ITEM_GROUPS[1];
  return ITEM_GROUPS.find(group=>group.categories.includes(item?.category))??OTHER;
}
/** Nome mostrado no cartão: a seção "Equipamentos" do livro é, aqui, Utilitários (ou roupa). */
export const itemKindLabel=item=>item?.category==='Equipamentos'?(itemGroup(item).id==='equipamentos'?'Roupas':'Utilitários'):String(item?.category??'');
/** [[id, "Armas (46)"], …] só com as categorias que têm item. */
export function itemGroupOptions(items){
  const count=new Map();for(const item of items){const id=itemGroup(item).id;count.set(id,(count.get(id)??0)+1);}
  return [...ITEM_GROUPS,OTHER].filter(group=>count.has(group.id)).map(group=>[group.id,`${group.label} (${count.get(group.id)})`]);
}
/** Mesma categoria junta; dentro dela, a ordem do livro. */
export const sortByItemGroup=items=>{const order=[...ITEM_GROUPS,OTHER].map(group=>group.id);return items.map((item,index)=>({item,index,at:order.indexOf(itemGroup(item).id)})).sort((a,b)=>a.at-b.at||a.index-b.index).map(row=>row.item);};
