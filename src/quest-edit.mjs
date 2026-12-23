// Edição da missão no próprio lugar: campos do lápis, configurações, ordem das linhas e
// o que é arrastado do Foundry. Os botões passam pelo clique geral do painel.
const FIELD='[data-quest-field]';

export function bindQuestEditing(root,lib,rerender){
  const input=root.querySelector(FIELD),draft=lib.state.questDraft;
  if(input&&draft?.field===input.dataset.questField)input.value=draft.value;
  if(input&&document.activeElement!==input){input.focus();input.setSelectionRange(input.value.length,input.value.length);}
  if(root.dataset.questEditing)return;root.dataset.questEditing='1';
  let pointer=false,dragging=null,saving=Promise.resolve();
  const questId=target=>target.closest?.('[data-quest-id]')?.dataset.questId;
  const run=async(op,id,data)=>{try{await lib.action(op,id,data);return true;}catch(error){globalThis.ui?.notifications?.warn?.(error.message);return false;}};
  // um salvamento de cada vez: cada um parte da missão que o anterior deixou
  const save=(id,data)=>saving=saving.then(()=>run('lib-quest-set',id,data));
  // refazer a tela entre o apertar e o soltar do mouse engoliria o clique em outro botão
  const released=()=>pointer?new Promise(done=>window.addEventListener('pointerup',()=>setTimeout(done,0),{once:true})):Promise.resolve();
  const close=field=>{if(lib.state.questField===field)lib.state.questField=null;if(lib.state.questDraft?.field===field)lib.state.questDraft=null;};
  async function commit(target){
    if(target.dataset.done)return;target.dataset.done='1';
    const field=target.dataset.questField,id=questId(target),value=target.value;
    if(value.trim()||!/^(name|task|reward)/.test(field))await save(id,{field,value});
    close(field);await released();rerender();
  }
  /** Enter numa linha nova: o campo esvazia e já aceita a próxima enquanto esta é salva. */
  async function commitNext(target){
    const field=target.dataset.questField,id=questId(target),value=target.value;
    if(!value.trim())return commit(target);
    target.value='';lib.state.questDraft=null;
    if(!await save(id,{field,value})&&!lib.state.questDraft&&lib.state.questField===field)lib.state.questDraft={field,value};
    await released();rerender();
  }
  root.addEventListener('pointerdown',()=>{pointer=true;window.addEventListener('pointerup',()=>{pointer=false;},{once:true});},true);
  root.addEventListener('input',event=>{const field=event.target.dataset?.questField;if(field)lib.state.questDraft={field,value:event.target.value};});
  root.addEventListener('keydown',event=>{
    const target=event.target;if(!target.matches?.(FIELD))return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();target.dataset.done='1';close(target.dataset.questField);rerender();}
    if(event.key==='Enter'&&target.tagName==='INPUT'){event.preventDefault();void (target.dataset.questField.endsWith(':new')?commitNext:commit)(target);}
  });
  // Clicar ou passar para outro lugar salva na hora: um clique rápido refaz a tela antes de
  // qualquer espera. Sem mouse nem destino pode ser só o redesenho tirando o campo da página.
  root.addEventListener('focusout',event=>{
    const target=event.target;if(!target.matches?.(FIELD))return;
    if(pointer||event.relatedTarget)void commit(target);else setTimeout(()=>{if(target.isConnected)void commit(target);},0);
  });
  root.addEventListener('change',async event=>{
    const {name,value}=event.target,id=questId(event.target);if(!id)return;
    if(name==='questVisibility'||name==='questUser'){
      const users=Array.from(root.querySelectorAll('[name="questUser"]:checked')).map(box=>box.value);
      await run('lib-quest-visibility',id,{visibility:{mode:name==='questUser'?'some':value,users}});
    }else if(name==='questPlace')await run('lib-quest-set',id,{field:'placeId',value});
    else if(name==='questLocation')await run('lib-quest-set',id,{field:'location',value});
    else return;
    await released();rerender();
  });
  root.addEventListener('dragstart',event=>{
    const handle=event.target.closest?.('.sy-ql-sort'),line=event.target.closest?.('[data-quest-line]');if(!line)return;
    dragging={line:line.dataset.questLine,sort:Boolean(handle)};
    if(handle){event.dataTransfer.setData('text/plain','');event.dataTransfer.effectAllowed='move';}
  });
  root.addEventListener('dragend',()=>{dragging=null;});
  const zoneOf=target=>dragging?(dragging.sort?target.closest?.('[data-quest-line]'):null):target.closest?.('[data-quest-drop]');
  root.addEventListener('dragover',event=>{if(zoneOf(event.target))event.preventDefault();});
  root.addEventListener('drop',async event=>{
    const zone=zoneOf(event.target);if(!zone)return;
    event.preventDefault();event.stopPropagation();const id=questId(zone);
    if(dragging){
      const [kind,from]=dragging.line.split('|'),[target,to]=zone.dataset.questLine.split('|');dragging=null;
      if(kind===target&&from!==to){await run('lib-quest-move',id,{kind,from,to});rerender();}
      return;
    }
    let data;try{data=JSON.parse(event.dataTransfer.getData('text/plain'));}catch{return;}
    const wanted=zone.dataset.questDrop==='giver'?'Actor':'Item';
    if(data?.type!==wanted)return void globalThis.ui?.notifications?.warn?.(wanted==='Actor'?'Arraste um ator para esta caixa.':'Arraste um item para esta caixa.');
    const found=await globalThis.fromUuid(data.uuid);if(!found)return void globalThis.ui?.notifications?.warn?.('Não foi possível ler o que foi arrastado.');
    if(wanted==='Actor')await run('lib-quest-set',id,{field:'giver',value:found.name,extra:{giverUuid:found.pack?'':`Actor.${found.id}`}});
    else await run('lib-quest-set',id,{field:'reward:new',value:found.name,extra:{image:found.img,uuid:found.uuid}});
    rerender();
  });
}
