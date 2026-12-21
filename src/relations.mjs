// Mapa de relações (só da Mestra): fichas no quadro, linhas de aliado, inimigo e família.
// As linhas são os MESMOS vínculos da aba NPCs (setting npcLinks); o quadro só guarda onde cada cartão está (npcGraph).
import {MODULE_ID} from './adapter.mjs';
import {NPC_LINK_TYPES,normalizeNpcLinks} from './npcs.mjs';

export const BOARD_TYPES=Object.freeze({aliado:'Aliado',inimigo:'Inimigo','família':'Família'});
export const BOARD_SIZE=Object.freeze({width:2400,height:1600});
const CARD=Object.freeze({width:112,height:128});
/** Relações que se excluem: marcar uma troca a outra. Pai, mãe, filho e irmão nunca são trocados por aqui. */
const SWAPPABLE=new Set(['aliado','inimigo','conhecido','família']);
const FAMILY=new Set(['família','pai','mãe','filho','irmão']);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const samePair=(link,a,b)=>(link.from===a&&link.to===b)||(link.from===b&&link.to===a);

export const edgeGroup=type=>FAMILY.has(type)?'family':type==='aliado'?'ally':type==='inimigo'?'enemy':'known';
export function clampPosition(x,y){
  const fit=(value,max)=>Math.round(Math.min(Math.max(Number(value)||0,0),max));
  return {x:fit(x,BOARD_SIZE.width-CARD.width),y:fit(y,BOARD_SIZE.height-CARD.height)};
}
/** Primeiro lugar da grade onde o cartão novo não cobre outro. */
export function freeSpot(positions={}){
  const taken=Object.values(positions);
  for(let y=24;y<BOARD_SIZE.height-CARD.height;y+=CARD.height+40)for(let x=24;x<BOARD_SIZE.width-CARD.width;x+=CARD.width+48)
    if(!taken.some(p=>Math.abs(p.x-x)<CARD.width&&Math.abs(p.y-y)<CARD.height))return {x,y};
  return {x:24,y:24};
}
export function connect(links,from,to,type){
  if(from===to||!NPC_LINK_TYPES[type])return normalizeNpcLinks(links);
  return normalizeNpcLinks([...normalizeNpcLinks(links).filter(link=>!(samePair(link,from,to)&&SWAPPABLE.has(link.type))),{from,to,type}]);
}
export function disconnect(links,edge){
  return normalizeNpcLinks(links).filter(link=>!(link.from===edge.from&&link.to===edge.to&&link.type===edge.type));
}
/** Só as linhas cujos dois cartões estão no quadro. */
export const boardEdges=(links,positions)=>normalizeNpcLinks(links).filter(link=>positions[link.from]&&positions[link.to]);

function edgeGeometry(a,b){
  const at=p=>({x:p.x+CARD.width/2,y:p.y+CARD.height/2}),s=at(a),t=at(b);
  return {x1:s.x,y1:s.y,x2:t.x,y2:t.y,mx:(s.x+t.x)/2,my:(s.y+t.y)/2};
}
export function renderBoard({positions,links,nodeFor,type='aliado',picked=null}){
  const edges=boardEdges(links,positions).map((edge,index)=>{
    const g=edgeGeometry(positions[edge.from],positions[edge.to]),label=NPC_LINK_TYPES[edge.type].replace(/ de$/,'');
    return `<g class="qr-edge qr-${edgeGroup(edge.type)}" data-edge="${index}" data-from="${esc(edge.from)}" data-to="${esc(edge.to)}"><line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}"/><text x="${g.mx}" y="${g.my}">${esc(label)} ×</text></g>`;
  }).join('');
  const cards=Object.entries(positions).map(([key,p])=>{
    const node=nodeFor(key);
    return `<div class="qr-card${picked===key?' is-picked':''}${node.img?'':' is-text'}" data-key="${esc(key)}" style="left:${p.x}px;top:${p.y}px">${node.img?`<img src="${esc(node.img)}" alt="" draggable="false">`:'<i class="fa-solid fa-user"></i>'}<span>${esc(node.name)}</span><button type="button" data-remove="${esc(key)}" title="Tirar do quadro">×</button></div>`;
  }).join('');
  const tools=Object.entries(BOARD_TYPES).map(([id,label])=>`<button type="button" class="qr-type qr-${edgeGroup(id)}${type===id?' is-active':''}" data-type="${esc(id)}" aria-pressed="${type===id}">${label}</button>`).join('');
  return `<div class="qr-root"><div class="qr-bar">${tools}<span class="qr-hint">${picked?'Agora clique na outra pessoa.':'Arraste fichas para o quadro. Para ligar, clique em uma e depois na outra.'}</span><form class="qr-add"><input name="name" placeholder="Nome sem ficha" autocomplete="off"><button>Pôr no quadro</button></form></div>
<div class="qr-scroll"><div class="qr-board" style="width:${BOARD_SIZE.width}px;height:${BOARD_SIZE.height}px"><svg width="${BOARD_SIZE.width}" height="${BOARD_SIZE.height}">${edges}</svg>${cards}</div></div></div>`;
}

let board;
export function openRelationsBoard(game=globalThis.game){
  if(!game.user?.isGM)return null;
  if(board?.rendered){board.bringToFront();return board;}
  const {ApplicationV2}=foundry.applications.api;
  class RelationsBoard extends ApplicationV2{
    static DEFAULT_OPTIONS={id:'quedaco-relations',classes:['quedaco-relations'],window:{title:'QUEDAÇO — Relações',icon:'fa-solid fa-diagram-project',resizable:true},position:{width:1100,height:720}};
    type='aliado';picked=null;scroll={left:0,top:0};
    get positions(){return structuredClone(game.settings.get(MODULE_ID,'npcGraph')||{});}
    get links(){return normalizeNpcLinks(game.settings.get(MODULE_ID,'npcLinks')||[]);}
    nodeFor(key){
      if(key.startsWith('txt:'))return {name:key.slice(4),img:''};
      const actor=fromUuidSync(key);return actor?{name:actor.name,img:actor.img}:{name:'(ficha apagada)',img:''};
    }
    async savePositions(positions){await game.settings.set(MODULE_ID,'npcGraph',positions);this.render();}
    async saveLinks(links){await game.settings.set(MODULE_ID,'npcLinks',links);this.render();}
    async place(key,at){const positions=this.positions;positions[key]=at?clampPosition(at.x,at.y):positions[key]??freeSpot(positions);await this.savePositions(positions);}
    async _renderHTML(){return renderBoard({positions:this.positions,links:this.links,nodeFor:key=>this.nodeFor(key),type:this.type,picked:this.picked});}
    _replaceHTML(html,content){content.innerHTML=html;this.bind(content.firstElementChild);}
    bind(root){
      const scroll=root.querySelector('.qr-scroll'),area=root.querySelector('.qr-board');
      scroll.scrollLeft=this.scroll.left;scroll.scrollTop=this.scroll.top;
      scroll.addEventListener('scroll',()=>{this.scroll={left:scroll.scrollLeft,top:scroll.scrollTop};});
      const point=event=>{const box=area.getBoundingClientRect(),scale=box.width/area.offsetWidth||1;return {x:(event.clientX-box.left)/scale,y:(event.clientY-box.top)/scale};};
      area.addEventListener('dragover',event=>event.preventDefault());
      area.addEventListener('drop',async event=>{
        event.preventDefault();event.stopPropagation();
        let data;try{data=JSON.parse(event.dataTransfer.getData('text/plain'));}catch{return;}
        if(data?.type!=='Actor'||!data.uuid)return ui.notifications.warn('Arraste uma ficha (ator) para o quadro.');
        const at=point(event);await this.place(data.uuid,{x:at.x-CARD.width/2,y:at.y-CARD.height/2});
      });
      root.addEventListener('click',async event=>{
        const type=event.target.closest('[data-type]'),remove=event.target.closest('[data-remove]'),edge=event.target.closest('[data-edge]');
        if(type){this.type=type.dataset.type;return this.render();}
        if(remove){const positions=this.positions;delete positions[remove.dataset.remove];this.picked=null;return this.savePositions(positions);}
        if(edge){const links=this.links,target=boardEdges(links,this.positions)[Number(edge.dataset.edge)];if(target)return this.saveLinks(disconnect(links,target));}
      });
      root.querySelector('.qr-add').addEventListener('submit',async event=>{
        event.preventDefault();const name=event.target.elements.name.value.trim();if(name)await this.place(`txt:${name}`);
      });
      for(const card of root.querySelectorAll('.qr-card'))card.addEventListener('pointerdown',down=>{
        if(down.button!==0||down.target.closest('[data-remove]'))return;
        down.preventDefault();
        const key=card.dataset.key,start=point(down),origin={x:card.offsetLeft,y:card.offsetTop};let moved=null;
        card.setPointerCapture(down.pointerId);
        const move=event=>{
          const now=point(event),dx=now.x-start.x,dy=now.y-start.y;if(!moved&&Math.hypot(dx,dy)<4)return;
          moved=clampPosition(origin.x+dx,origin.y+dy);card.style.left=`${moved.x}px`;card.style.top=`${moved.y}px`;this.drawEdges(root,key,moved);
        };
        const up=async()=>{
          card.removeEventListener('pointermove',move);card.removeEventListener('pointerup',up);
          if(moved)return this.place(key,moved);
          if(this.picked&&this.picked!==key){const from=this.picked;this.picked=null;return this.saveLinks(connect(this.links,from,key,this.type));}
          this.picked=this.picked===key?null:key;this.render();
        };
        card.addEventListener('pointermove',move);card.addEventListener('pointerup',up);
      });
    }
    /** Acompanha o cartão enquanto ele é arrastado, sem gravar nada. */
    drawEdges(root,key,at){
      const positions=this.positions;positions[key]=at;
      for(const group of root.querySelectorAll('.qr-edge')){
        const {from,to}=group.dataset;if(from!==key&&to!==key)continue;
        const g=edgeGeometry(positions[from],positions[to]),line=group.querySelector('line'),text=group.querySelector('text');
        for(const name of ['x1','y1','x2','y2'])line.setAttribute(name,g[name]);
        text.setAttribute('x',g.mx);text.setAttribute('y',g.my);
      }
    }
  }
  board=new RelationsBoard();board.render({force:true});return board;
}
