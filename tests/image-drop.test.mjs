import test from 'node:test';
import assert from 'node:assert/strict';
import {imageFiles,isImageFile,journalImageApi,shouldIntercept,showDroppedImage,titleFromFile,uploadName,UPLOAD_DIR} from '../src/image-drop.mjs';

const board={closest:selector=>selector==='#board'?{}:null};
const sidebar={closest:()=>null};
const png={name:'vila_do-norte.PNG',type:'image/png'};
const event=(target,files=[png])=>({target,dataTransfer:{files}});

test('reconhece imagem por tipo ou extensão e ignora outros arquivos',()=>{
  assert.equal(isImageFile(png),true);
  assert.equal(isImageFile({name:'retrato.webp',type:''}),true);
  assert.equal(isImageFile({name:'notas.txt',type:'text/plain'}),false);
  assert.deepEqual(imageFiles({files:[png,{name:'a.pdf',type:'application/pdf'}]}),[png]);
  assert.deepEqual(imageFiles(null),[]);
});

test('título e nome de envio saem limpos do nome do arquivo',()=>{
  assert.equal(titleFromFile('vila_do-norte.PNG'),'vila do norte');
  assert.equal(titleFromFile('.png'),'Imagem');
  assert.equal(uploadName('Ação Nº 1.JPG',5),'5-acao-n-1.jpg');
  assert.equal(uploadName('',5),'5-imagem.png');
});

test('só desvia soltar de imagem da Mestra no mapa, e nunca o reenvio',()=>{
  const gm={isGM:true},replayed=new WeakSet();
  assert.equal(shouldIntercept(event(board),gm,replayed),true);
  assert.equal(shouldIntercept(event(board),{isGM:false},replayed),false);
  assert.equal(shouldIntercept(event(sidebar),gm,replayed),false);
  assert.equal(shouldIntercept(event(board,[{name:'a.txt',type:'text/plain'}]),gm,replayed),false);
  const again=event(board);replayed.add(again);
  assert.equal(shouldIntercept(again,gm,replayed),false);
});

test('jornal só conta quando ativo e com a capacidade de imagem',()=>{
  const api={capabilities:{showImage:true},showImage(){}};
  assert.equal(journalImageApi({modules:new Map([['quedaco-jornal-da-queda',{active:true,api}]])}),api);
  assert.equal(journalImageApi({modules:new Map([['quedaco-jornal-da-queda',{active:false,api}]])}),null);
  assert.equal(journalImageApi({modules:new Map([['quedaco-jornal-da-queda',{active:true,api:{capabilities:{}}}]])}),null);
  assert.equal(journalImageApi({}),null);
});

const FilePicker={dirs:[],uploads:[],async createDirectory(_s,dir){this.dirs.push(dir);throw Error('EEXIST');},async upload(source,dir,file){this.uploads.push([source,dir,file.name]);return {path:`${dir}/${file.name}`};}};
globalThis.File??=class{constructor(_parts,name,options){this.name=name;this.type=options?.type;}};

test('mostrar como imagem sobe o arquivo e entrega ao jornal',async()=>{
  const shown=[],notes=[];
  const gameRef={modules:new Map([['quedaco-jornal-da-queda',{active:true,api:{capabilities:{showImage:true},showImage:async value=>shown.push(value)}}]])};
  const result=await showDroppedImage(png,{gameRef,FilePicker,ImagePopout:null,notify:{info:m=>notes.push(m),warn:m=>notes.push(m)}});
  assert.equal(result.saved,true);assert.equal(FilePicker.uploads[0][0],'data');assert.equal(FilePicker.uploads[0][1],UPLOAD_DIR);
  assert.match(shown[0].src,/^quedaco-imagens\/\d+-vila-do-norte\.png$/);assert.equal(shown[0].title,'vila do norte');
  assert.match(notes[0],/jornal/);
});

test('sem o jornal a imagem ainda aparece, com aviso de que não ficou guardada',async()=>{
  const popouts=[],notes=[];
  class ImagePopout{constructor(options){this.options=options;popouts.push(this);}render(){this.rendered=true;}shareImage(){this.shared=true;}}
  const result=await showDroppedImage(png,{gameRef:{modules:new Map()},FilePicker,ImagePopout,notify:{info:m=>notes.push(m),warn:m=>notes.push(m)}});
  assert.equal(result.saved,false);assert.equal(popouts[0].rendered,true);assert.equal(popouts[0].shared,true);
  assert.match(notes[0],/não guardada/);
});
