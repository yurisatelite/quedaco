// Foundry de mentira, só o suficiente para testar o lado do Mestre das anotações (documentos em memória).
let counter=0;
const nextId=()=>`id${++counter}`;
export class FakeCollection extends Map{
  [Symbol.iterator](){return this.values();}
  get contents(){return Array.from(this.values());}
  find(fn){return this.contents.find(fn);}
  filter(fn){return this.contents.filter(fn);}
  map(fn){return this.contents.map(fn);}
}
const setPath=(object,path,value)=>{const keys=path.split('.');let cur=object;for(const key of keys.slice(0,-1))cur=cur[key]??={};cur[keys.at(-1)]=value;};
const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
export function createFakeFoundry({users=[],actors=[],settings={}}={}){
  const game={users:new FakeCollection(),actors:new FakeCollection(),journal:new FakeCollection(),folders:new FakeCollection(),
    settings:{store:{...settings},get:(scope,key)=>game.settings.store[key]??'',set:async(scope,key,value)=>{game.settings.store[key]=value;},register(){}},user:null};
  const log=[];
  class Page{
    constructor(data,parent){Object.assign(this,{id:data._id??nextId(),name:data.name,type:data.type??'text',sort:data.sort??0,flags:clone(data.flags)??{},text:{format:1,content:data.text?.content??''},parent});}
    update(changes){for(const [key,value] of Object.entries(changes)){if(key==='_id')continue;if(key.includes('.'))setPath(this,key,value);else this[key]=value;}return this;}
    updateSource(changes){return this.update(changes);}
    async delete(){this.parent.pages.delete(this.id);log.push(['deletePage',this.id]);}
  }
  class Entry{
    constructor(data){
      Object.assign(this,{id:nextId(),name:data.name,flags:clone(data.flags)??{},ownership:clone(data.ownership)??{default:0},documentName:'JournalEntry'});
      this.uuid=`JournalEntry.${this.id}`;this.folder=data.folder?game.folders.get(data.folder):null;
      this.pages=new FakeCollection();for(const page of data.pages??[]){const p=new Page(page,this);this.pages.set(p.id,p);}
    }
    async update(changes){
      for(const [key,value] of Object.entries(changes)){
        if(key==='folder')this.folder=value?game.folders.get(value):null;
        else if(key==='ownership')this.ownership={...this.ownership,...value};
        else if(key.includes('.'))setPath(this,key,clone(value));else this[key]=value;
      }
      log.push(['updateEntry',this.id,Object.keys(changes)]);return this;
    }
    updateSource(changes){for(const [key,value] of Object.entries(changes)){if(key.includes('.'))setPath(this,key,clone(value));else this[key]=value;}return this;}
    async delete(){game.journal.delete(this.id);log.push(['deleteEntry',this.id]);}
    async createEmbeddedDocuments(type,list){return list.map(data=>{const p=new Page(data,this);this.pages.set(p.id,p);return p;});}
    async updateEmbeddedDocuments(type,list){for(const data of list)this.pages.get(data._id).update(data);return list;}
    async deleteEmbeddedDocuments(type,ids){for(const id of ids)this.pages.delete(id);return ids;}
  }
  class FolderDoc{
    constructor(data){Object.assign(this,{id:nextId(),name:data.name,type:data.type,flags:clone(data.flags)??{}});this.folder=data.folder?game.folders.get(data.folder):null;}
    async update(changes){
      for(const [key,value] of Object.entries(changes)){
        if(key==='folder')this.folder=value?game.folders.get(value):null;
        else if(key.includes('.'))setPath(this,key,clone(value));else this[key]=value;
      }
      return this;
    }
  }
  const JournalEntry={create:async data=>{const entry=new Entry(data);game.journal.set(entry.id,entry);log.push(['createEntry',entry.id]);return entry;}};
  const Folder={create:async data=>{const f=new FolderDoc(data);game.folders.set(f.id,f);return f;}};
  const fromUuid=async uuid=>{const [,id]=String(uuid).split('.');return game.journal.get(id)??null;};
  for(const actor of actors){game.actors.set(actor.id,{type:'character',flags:{},system:{languages:[]},folder:null,perm:{},...actor,testUserPermission(user,level){return user.isGM||(this.perm[user.id]??0)>=(level==='OWNER'?3:1);}});}
  for(const user of users){const doc={active:true,...user,character:user.character?game.actors.get(user.character)??null:null,async update(changes){if('character'in changes)this.character=changes.character?game.actors.get(changes.character):null;log.push(['updateUser',this.id,changes]);}};game.users.set(user.id,doc);}
  Object.defineProperty(game.users,'activeGM',{get:()=>game.users.contents.find(u=>u.isGM&&u.active)??null});
  return {game,JournalEntry,Folder,fromUuid,log,CONFIG:{SKYFALL:{languages:{draconic:{label:'draconic'}}}},console:{warn(){}}};
}
