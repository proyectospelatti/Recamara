const {app,BrowserWindow,ipcMain,clipboard,Menu,session}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=app.isPackaged?app.getAppPath():path.resolve(__dirname,'..');
const home=path.join(base,'public','index.html');
let game,host,details,openRoom,hostMap;
function closeHost(){
 const previous=host;host=null;details=null;previous?.stop()
}
function route(name,fn){
 ipcMain.handle(name,(ev,...args)=>{
  if(!game||ev.sender!==game.webContents||ev.senderFrame!==game.webContents.mainFrame||ev.senderFrame.url!==pathToFileURL(home).href)throw Error('Sesión no válida');
  return fn(...args)
 })
}
async function init(){
 Menu.setApplicationMenu(null);
 session.defaultSession.setPermissionRequestHandler((wc,p,done)=>done(p==='pointerLock'&&wc===game?.webContents));
 session.defaultSession.setPermissionCheckHandler((wc,p)=>p==='pointerLock'&&wc===game?.webContents);
 game=new BrowserWindow({width:1440,height:832,minWidth:900,minHeight:540,show:false,backgroundColor:'#101716',
   title:'Cota 17',icon:path.join(base,'desktop','icono.ico'),autoHideMenuBar:true,
   webPreferences:{preload:path.join(base,'desktop','preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false,spellcheck:false}
 });
 game.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 // Solo se permite recargar el propio juego (al cambiar de mapa).
 game.webContents.on('will-navigate',(e,url)=>{if((url||e.url).split(/[?#]/)[0]!==pathToFileURL(home).href)e.preventDefault()});
 game.webContents.on('before-input-event',(e,input)=>{
  if(input.type==='keyDown'&&input.key==='F11'&&!input.isAutoRepeat){e.preventDefault();game.setFullScreen(!game.isFullScreen())}
 });
 game.webContents.on('render-process-gone',()=>{closeHost();game?.close()});
 game.on('closed',()=>{game=null;closeHost()});
 route('c17-full',()=>game.setFullScreen(!game.isFullScreen()));
 route('c17-host',async(mode,map)=>{
  // El mapa de la sala se fija al crear la primera: la simulación lo arma una sola vez.
  const wanted=map==='quebrada'?'quebrada':'valle';
  if(hostMap&&hostMap!==wanted)return {error:'Para crear una sala con otro mapa, cerrá el juego y volvé a abrirlo.'};
  if(!['online','lan'].includes(mode)||host)return {error:'Ya existe una sala o se está creando.'};
  hostMap=wanted;process.env.C17_MAPA=wanted;
  openRoom??=(await import(pathToFileURL(path.join(base,'src','host.js')).href)).openRoom;
  const helper=path.join(app.isPackaged?process.resourcesPath:path.join(base,'tools'),'cloudflared.exe');
  try{
   const newHost=openRoom({mode,helper,onStop:message=>{
    if(host!==newHost)return;
    host=null;details=null;if(game&&message)game.webContents.send('c17-ended',message);
   }});
   host=newHost;
   let result=await newHost.ready;
   if(host!==newHost)return {error:'La sala se cerró.'};
   details=result;
   return details
  }catch(e){closeHost();return {error:e.code?'Falta el componente de Internet. Extraé de nuevo el ZIP completo.':e.message}}
 });
 route('c17-stop',()=>closeHost());
 route('c17-copy',index=>{let addr=details?.urls?.[Number.isSafeInteger(index)?index:0];if(!addr)return false;clipboard.writeText(addr);return true});
 // Progreso en un archivo del programa. archivo.js no carga el mapa, así la sala todavía puede elegirlo.
 const archivo=()=>import(pathToFileURL(path.join(base,'src','archivo.js')).href);
 process.env.C17_PERFIL??=app.getPath('userData');
 route('c17-perfil-leer',async()=>(await archivo()).leerPerfil());
 route('c17-perfil-guardar',async text=>(await archivo()).guardarPerfil(text));
 game.once('ready-to-show',()=>{if(game){game.maximize();game.show()}});
 await game.loadFile(home);
}
app.setName('Cota 17');
app.setAppUserModelId('com.valle.cota17');
app.on('before-quit',closeHost);
app.on('window-all-closed',()=>app.quit());
app.whenReady().then(init).catch(e=>{console.error(e.message);app.quit()})
