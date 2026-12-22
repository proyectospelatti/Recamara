// Servidor privado de una sala. No hay acceso a archivos arbitrarios ni API de administración remota.
import {createGameServer,lanAddresses} from './server.js';
import {randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFile, mkdtemp, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {resolve4} from 'node:dns/promises';
import {WebSocket} from 'ws';
const cloudflaredSHA256 = '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264';
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
function canConnect(invite,debug){
 return new Promise(resolve=>{
  const socket=new WebSocket(invite.replace(/^http/,'ws'),{handshakeTimeout:2500,maxPayload:1024});
  let done=false;
  const finish=ok=>{if(done)return;done=true;clearTimeout(timer);socket.terminate();resolve(ok)};
  const timer=setTimeout(()=>finish(false),3800);
  socket.on('open',()=>socket.send('{"t":"ping","n":42}'));
  socket.on('error',e=>{debug(e.code||e.message.split(':')[0]);finish(false)});
  socket.on('close',()=>finish(false));
  socket.on('message',x=>{try{let m=JSON.parse(String(x));finish(m.t==='pong'&&m.n===42)}catch{finish(false)}});
 })
}
export function openRoom({mode,helper,onStop=()=>{},servePage=true,debug=()=>{}}){
 if(!['online','lan','test'].includes(mode))throw new Error('Tipo de sala desconocido.');
 const ticket=randomBytes(18).toString('base64url');
 const {server,match,wss}=createGameServer({ticket,servePage});
 let closed=false, child,invite,failReason, stopped, wd;
 const stop=(msg='')=>{
  if(closed)return;
  closed=true;
  if(child?.exitCode===null)child.kill();
  for(let ws of wss.clients)ws.terminate();
  wss.close();server.close();server.closeAllConnections();
  if(wd)rmdir(wd).catch(()=>{});
  onStop(msg)
 };
 const ready=(async()=>{
  const bind=mode==='lan'?'0.0.0.0':'127.0.0.1';
  await new Promise((ok,bad)=>{
   wss.on('error',()=>bad(new Error('No se pudo iniciar el servidor de la sala.')));
   server.listen(0,bind,ok);
  });
  if(closed){server.close();throw Error('Sala cancelada.')}
  const port=server.address().port,local='http://127.0.0.1:'+port,path='/j/'+ticket;
  let urls=[];
  if(mode==='online'){
   const digest=createHash('sha256').update(await readFile(helper)).digest('hex');
   if(digest!==cloudflaredSHA256)throw Error('El componente de red no coincide con la versión incluida.');
   if(closed)throw Error('Sala cancelada.');
   wd=await mkdtemp(join(tmpdir(),'cota17-'));
   const env={USERPROFILE:wd,HOME:wd,APPDATA:wd,LOCALAPPDATA:wd};
   for(const k of ['SystemRoot','WINDIR','PATH','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];
   if(closed)throw Error('Sala cancelada.');
   child=spawn(helper,['tunnel','--no-autoupdate','--metrics','127.0.0.1:0','--grace-period','1s','--url',local],{cwd:wd,windowsHide:true,shell:false,env,stdio:['ignore','pipe','pipe']});
   let pipe='',registered=0;
   function trace(buf){
    debug(String(buf).replace(/trycloudflare\.com/gi,'relay').replace(/https?:\/\/[^\s]+/g,'[URL]').replace(/[a-f0-9-]{10,}/gi,'-').replace(/\b(\d+\.){3}\d+\b/g,'<ip>').slice(0,260));
    pipe=(pipe+buf.toString()).slice(-4300);
    let address=pipe.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/i);
    if(address&&!invite)invite=address[0]+path;
    if(!registered&&pipe.includes('Registered tunnel connection')) registered=Date.now();
    if(pipe.includes('429 Too Many Requests'))failReason='Cloudflare está limitando las salas. Esperá antes de reintentar.';
    if(pipe.includes('failed to request quick Tunnel'))failReason='No se pudo contactar con Cloudflare. Verificá la conexión.';
   }
   child.stderr.on('data',trace);child.stdout.on('data',trace);
   child.once('error',()=>{failReason='No se pudo abrir el componente de Internet.';stopped=true});
   child.once('exit',()=>{stopped=true; if(!closed)stop(failReason||'El enlace de Internet se interrumpió. Creá otra sala.'); if(wd)rmdir(wd).catch(()=>{})});
   const deadline=Date.now()+52000;
   while(Date.now()<deadline&&!closed&&!stopped){
    if(invite && ((registered && Date.now()-registered>2700)||Date.now()>deadline-30000)){
      const records=await resolve4(new URL(invite).hostname).catch(e=>{debug('DNS '+e.code);return []});
      if(records.length&&await canConnect(invite,debug)){urls=[invite];break}
    }
    await delay(invite?1100:250)
   }
   if(closed||!urls.length)throw Error(failReason||'No se confirmó el enlace de Internet. Probá otra vez o elegí Red local.');
  }else{
   urls=mode==='lan'?lanAddresses(bind).map(ip=>'http://'+ip+':'+port+path):[local+path];
   if(!urls.length)throw Error('No encontré una red privada. Revisá el Wi-Fi de la PC.');
  }
  return {mode,urls,local:local+path};
 })().catch(err=>{stop();throw err});
 return {ready,stop,active:()=>!closed,count:()=>{const h=match.humans();return h[0]+h[1]}};
}
