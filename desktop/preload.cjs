const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('cotaPC',{
 host:(mode,map)=>ipcRenderer.invoke('c17-host',mode,map),
 stop:()=>ipcRenderer.invoke('c17-stop'),
 copy:i=>ipcRenderer.invoke('c17-copy',i),
 fullscreen:()=>ipcRenderer.invoke('c17-full'),
 leerPerfil:()=>ipcRenderer.invoke('c17-perfil-leer'),
 guardarPerfil:text=>ipcRenderer.invoke('c17-perfil-guardar',String(text)),
 onEnd:fn=>ipcRenderer.on('c17-ended',(_,msg)=>fn(msg))
});
