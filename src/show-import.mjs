// Os blocos "Importar" ficam escondidos por padrão (pedido de 20/12/2026). O código continua aqui:
// para usar de novo, game.settings.set('quedaco','showImport',true) e reabrir o painel.
export const SHOW_IMPORT_KEY='showImport';
export const registerShowImport=(game,onChange)=>game.settings.register('quedaco',SHOW_IMPORT_KEY,{scope:'world',config:false,type:Boolean,default:false,onChange});
export function showImport(settings=globalThis.game?.settings){try{return settings?.get?.('quedaco',SHOW_IMPORT_KEY)===true;}catch{return false;}}
