import {Match} from './match.js';
import {pase,bocina} from './portero.js';

// La misma simulación que en red, un paso por entrada del cliente a 30 Hz.
// La práctica no abre puertos ni publica la sesión.
export function local(devStep){
  const match=new Match();
  match.practice=true;
  let player,cost=0;
  const peer={readyState:1,bufferedAmount:0,send(data){
    queueMicrotask(()=>{if(socket.readyState===1)socket.onmessage?.({data})});
  }};
  const socket={
    readyState:0,bufferedAmount:0,practice:true,
    send(text){
      if(this.readyState!==1)return;
      const m=JSON.parse(text);
      if(m.t==='join'&&!player){
        match.setGarage(m.bots?.garage);
        // Todo el equipo a mano, salvo que se pida jugar con los bloqueos puestos.
        match.bloqueos=m.bots?.bloqueos===true;
        player=match.join(peer,m.name,m.kit,{role:m.role,primary:m.primary,secondary:m.secondary,squad:m.squad,...pase(m)});
        // Bots: n soldados por bando (el jugador cuenta en el suyo) y nivel 0 a 2.
        const n=Math.min(16,Math.max(0,m.bots?.n|0));
        if(player&&n>1)match.addBots({allies:n-1,enemies:n,level:m.bots.level|0},player);
      }
      else if(m.t==='ping')peer.send(JSON.stringify({t:'pong',n:m.n}));
      else if(player){
        if(m.t==='input'){
          match.input(player,m);
          const t=performance.now();
          devStep?.({m:match,c:player});
          match.tick();
          cost+=(performance.now()-t-cost)*.05;
          match.publish();
        }else if(m.t==='kit')match.setKit(player,m.kit,(m.primary!==undefined||m.secondary!==undefined||m.role!==undefined)?{role:m.role,primary:m.primary,secondary:m.secondary}:undefined);
        else if(m.t==='luce')match.libro.pinta(player,m);
        else if(m.t==='bocina')bocina(match,player);
        else if(m.t==='squad')match.setSquad(player,m.squad);
        else if(m.t==='spawn')match.setSpawn(player, m.at, m);
        else if(m.t==='pedido')match.order(player,m.i,m.k);
        else if(m.t==='arsenal')match.arsenal(player,m);
        else if(m.t==='weapon')match.changeGun(player,m.gun);
      }
    },
    // Acceso del panel de desarrollo a la partida local.
    get dev(){return player?{m:match,c:player}:null},
    get cost(){return cost},
    close(){
      this.readyState=peer.readyState=3;
      if(player)match.leave(player);
      player=null;
    }
  };
  queueMicrotask(()=>{if(!socket.readyState){socket.readyState=1;socket.onopen?.()}});
  return socket;
}
