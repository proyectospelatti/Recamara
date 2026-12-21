import {openRoom} from '../src/host.js';
import {readMessage} from '../src/codec.js';
import {once} from 'node:events';
const room=openRoom({mode:'test'}),data=await room.ready,server=data.local;
const peers=[],tot=32,results={states:0,shots:0,max:0,drop:0,blood:0,errors:0},frames=[];
try{
 if((await fetch(new URL(server).origin)).status!==404)throw Error('route');
 if((await fetch(server+'/health')).status!==200)throw Error('health');
 await Promise.all(Array.from({length:tot},async(_,i)=>{
 const ws=new WebSocket(server.replace('http','ws'));ws.binaryType='arraybuffer';peers.push(ws);
 const names=new Map();
 ws.onmessage=e=>{
 try{
 let m=readMessage(typeof e.data==='string'?e.data:new Uint8Array(e.data),names);
 if(m.t==='state'){results.states++;results.max=Math.max(results.max,m.players.length);if(i===0)frames.push(performance.now())}
 if(m.kind==='shot')results.shots++;
 if(m.kind==='drop')results.drop++;
 if(m.kind==='blood')results.blood++;
 if(m.t==='error')results.errors++
 }catch(e){results.errors++;if(results.errors===1)console.error(e)}};
 await once(ws,'open');ws.send(JSON.stringify({t:'join',name:'Stress'+i,kit:15}));
 }));
 for(let seq=1;seq<=360;seq++){
 peers.forEach((p,i)=>{
 if(seq===60||seq===230)p.send(JSON.stringify({t:'weapon',gun:(i+seq)%5}));
 p.send(JSON.stringify({t:'input',seq,fire:true,beam:true,ads:true,f:1,s:Math.sin(i+seq*.02),yaw:i*.44+seq*.02,pitch:.03,prone:seq>250&&i%3===0,jump:seq===75,toss:seq===110,reload:seq===202}))});
 await new Promise(r=>setTimeout(r,33));
 }
 const gaps=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b);
 if(results.max!==tot || room.count()!==tot || !results.shots || results.errors)process.exitCode=1;
 console.log({...results,connected:room.count(),p95:gaps[Math.floor(.95*gaps.length)],worst:gaps.at(-1)});
}finally{peers.forEach(ws=>ws.close());room.stop()}
