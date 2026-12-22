// Foto solta no mapa: a Mestra escolhe entre criar ator (o caminho de antes) e mostrar como imagem.
// "Mostrar como imagem" sobe o arquivo, guarda no Jornal da Queda e abre na tela de todos.
// "Criar ator" devolve o mesmo arquivo ao mapa, para o que já tratava esse soltar seguir igual.
export const JOURNAL_ID='quedaco-jornal-da-queda';
export const UPLOAD_DIR='quedaco-imagens';
const IMAGE_EXT=/\.(png|jpe?g|webp|gif|avif|svg|bmp)$/i;

export const isImageFile=file=>Boolean(file)&&(String(file.type??'').startsWith('image/')||IMAGE_EXT.test(String(file.name??'')));
export function imageFiles(dataTransfer){
  return Array.from(dataTransfer?.files??[]).filter(isImageFile);
}
/** Título legível a partir do nome do arquivo: "vila_do-norte.webp" → "vila do norte". */
export function titleFromFile(name){
  return String(name??'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim()||'Imagem';
}
/** Nome seguro e único no servidor, sem acento nem espaço. */
export function uploadName(name,now=Date.now()){
  const ext=(String(name??'').match(/\.([a-z0-9]+)$/i)?.[1]??'png').toLowerCase();
  const base=titleFromFile(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'imagem';
  return `${now}-${base}.${ext}`;
}
/** O soltar é nosso só quando é da Mestra, cai no mapa e traz arquivo de imagem. */
export function shouldIntercept(event,user,replayed){
  if(!user?.isGM||replayed.has(event))return false;
  const target=event.target;
  if(!target?.closest?.('#board'))return false;
  return imageFiles(event.dataTransfer).length>0;
}

export function journalImageApi(gameRef){
  const api=gameRef.modules?.get?.(JOURNAL_ID);
  return api?.active&&api.api?.capabilities?.showImage&&typeof api.api.showImage==='function'?api.api:null;
}

async function upload(file,{FilePicker}){
  try{await FilePicker.createDirectory('data',UPLOAD_DIR,{notify:false});}catch{/* já existe */}
  const renamed=new File([file],uploadName(file.name),{type:file.type});
  const result=await FilePicker.upload('data',UPLOAD_DIR,renamed,{},{notify:false});
  const path=result?.path??(typeof result==='string'?result:null);
  if(!path)throw Error('O Foundry não aceitou o envio da imagem.');
  return path;
}

/** Guarda no jornal e mostra. Sem o jornal, mostra mesmo assim e avisa que não ficou guardada. */
export async function showDroppedImage(file,{gameRef,FilePicker,ImagePopout,notify}){
  const src=await upload(file,{FilePicker});
  const title=titleFromFile(file.name);
  const api=journalImageApi(gameRef);
  if(api){await api.showImage({src,title});notify.info(`"${title}" foi para o jornal e abriu na tela dos jogadores.`);return {src,title,saved:true};}
  const popout=new ImagePopout({src,window:{title},shareable:true});popout.render(true);popout.shareImage({title});
  notify.warn('Imagem mostrada, mas não guardada: ative o Jornal da Queda (versão com "Imagens mostradas").');
  return {src,title,saved:false};
}

function replay(target,files,{clientX,clientY},replayed){
  const transfer=new DataTransfer();for(const file of files)transfer.items.add(file);
  const event=new DragEvent('drop',{bubbles:true,cancelable:true,clientX,clientY,dataTransfer:transfer});
  replayed.add(event);target.dispatchEvent(event);
}

async function ask(files,DialogV2){
  const name=files.length===1?titleFromFile(files[0].name):`${files.length} imagens`;
  return DialogV2.wait({
    window:{title:'O que fazer com esta imagem?',icon:'fa-solid fa-image'},
    position:{width:420},
    content:`<p>Você soltou <strong>${String(name).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`)}</strong> no mapa.</p>`,
    buttons:[
      {action:'image',label:'Mostrar como imagem',icon:'fa-solid fa-eye',default:true},
      {action:'actor',label:'Criar ator',icon:'fa-solid fa-user-plus'},
      {action:'cancel',label:'Cancelar',icon:'fa-solid fa-xmark'}
    ],
    rejectClose:false
  });
}

/** Liga o desvio no window, em captura, antes de qualquer outro ouvinte do mapa. Devolve como desligar. */
export function bindImageDrop({win=globalThis.window,gameRef=globalThis.game,ui=globalThis.ui,api=globalThis.foundry?.applications}={}){
  if(!win?.addEventListener)return ()=>{};
  const replayed=new WeakSet();
  const onDrop=event=>{
    if(!shouldIntercept(event,gameRef.user,replayed))return;
    event.preventDefault();event.stopImmediatePropagation();
    const files=imageFiles(event.dataTransfer),target=event.target,point={clientX:event.clientX,clientY:event.clientY};
    void (async()=>{
      try{
        const choice=await ask(files,api.api.DialogV2);
        if(choice==='actor')return replay(target,files,point,replayed);
        if(choice!=='image')return;
        for(const file of files)await showDroppedImage(file,{gameRef,FilePicker:api.apps.FilePicker.implementation,ImagePopout:api.apps.ImagePopout,notify:ui.notifications});
      }catch(error){console.error('quedaco | soltar imagem',error);ui.notifications.error(error.message);}
    })();
  };
  win.addEventListener('drop',onDrop,true);
  return ()=>win.removeEventListener('drop',onDrop,true);
}
