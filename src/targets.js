import {lightArmor,heavyArmor,eyeHeight,isTruck,isCargo,mans,looseOf,gunPivot,onCar,gunYaw,axesOf,isQuad,TOP} from './shared.js';
import {rayBox} from './collision.js';
import {unpack,rayBulto,normalBulto,last} from './bultos.js';
import {SHAPES,WHEELS,TUBES} from './vehiculos-datos.js';
import {popped,wheelGone,settle,turretAxes,resting,gunOnDeck} from './torreta.js';
import {fallHit} from './caidos.js';
import {dented,dentsOf} from './abolladuras.js';
const {abs,sin,cos,max,min}=Math;
const clamp=(v,a,b)=>max(a,min(b,v));
const along=(q,f)=>q[0]*f[0]+q[1]*f[1]+q[2]*f[2];
// Radio que abarca cada vehículo, y la torreta con su cañón.
const REACH={quad:1.6,jeep:2.9,truck:3.1,cargo:4,tank:4.2,ifv:3.3,turret:4.4};
export function soldierHit(q,x,y,z,dx,dy,dz,drop){
  // Herido o noqueado: el cuerpo está como se lo ve, en la postura en que cayó.
  if(q.vehicle<0 && ((q.hp<=0 && q.down) || q.ko>0))return fallHit(q,x,y,z,dx,dy,dz,drop);
  const a=cos(q.yaw||0),b=sin(q.yaw||0),hx=x-q.x,hz=z-q.z,hy=y-q.y-eyeHeight(q);
  const u=hx*a-hz*b,w=hx*b+hz*a,du=dx*a-dz*b,dw=dx*b+dz*a;
  const headY=hy-drop*(u*du+hy*dy+w*dw)**2;
  const proj=-(u*du+headY*dy+w*dw);
  const r2=.163**2-(u*u+headY*headY+w*w-proj*proj);
  const face=proj>0 && r2>=0?max(0,proj-Math.sqrt(r2)):Infinity;
  const part=(offset,base,width,h,depth)=>rayBox(u,y-q.y-base,w-offset,du,dy,dw,width,h,depth,drop);
  const hip=q.crouch?.49:.93;
  // Sentados asoma la cabeza; el artillero de la camioneta va parado y se le pega en todo el cuerpo.
  // En los livianos abiertos el cuerpo asoma por donde la chapa no lo tapa; adentro de un blindado, no.
  const body=q.vehicle>=0 && !mans(q) && !(q.trip>0)?(q.vehicle>=4 && q.vehicle<8?Infinity:part(.03,eyeHeight(q)-.74,.21,.6,.17)):q.prone?
    min(part(.37,.06,.25,.43,.39),part(1.01,.03,.205,.26,.37)):
    min(part(.02,hip-.16,.265,eyeHeight(q)-hip+.065,.2),part(.04,.015,.225,hip-.11,q.crouch?.255:.15));
  return {face,body};
}
// Escudo de la ametralladora de la escotilla: frena las balas que vienen de frente. Está recortado al
// medio para el alza, así que de frente asoma la cabeza; de costado y de atrás no cubre nada.
export function guardHit(v,x,y,z,dx,dy,dz,drop=0){
  if(!heavyArmor(v)||v.hp<=0)return Infinity;
  const along=max(0,(v.x-x)*dx+(v.z-z)*dz);
  if(Math.hypot(x+dx*along-v.x,z+dz*along-v.z)>3)return Infinity;
  const o=onCar(v,...gunPivot(v)),q=TOP.guard,yaw=gunYaw(v),a=cos(yaw),b=sin(yaw),
    u=(x-o.x)*a-(z-o.z)*b,w=(x-o.x)*b+(z-o.z)*a,du=dx*a-dz*b,dw=dx*b+dz*a;
  if(abs(dw)<1e-4)return Infinity;
  const t=(q.z-w)/dw;
  if(t<=0)return Infinity;
  const X=abs(u+du*t),Y=y-o.y+dy*t-drop*t*t;
  return X<q.w && Y>q.low && Y<(X<q.side?q.mid:q.high)?t:Infinity;
}
// Cosa suelta (bidón, rueda de auxilio, planchas...) que toca una bala: la primera que todavía está.
export function looseHit(v,x,y,z,dx,dy,dz,drop=0){
  let t=Infinity,i=-1;
  if(v.kind||v.hp<=0||Math.hypot(x+dx*Math.max(0,(v.x-x)*dx+(v.z-z)*dz)-v.x,z+dz*Math.max(0,(v.x-x)*dx+(v.z-z)*dz)-v.z)>4)return {t,i};
  // En el marco del vehículo, inclinado con el terreno como se lo ve.
  const f=axesOf(v),o=[x-f.o[0],y-f.o[1],z-f.o[2]],d3=[dx,dy,dz],u=along(o,f.X),h=along(o,f.Y),w=along(o,f.Z),du=along(d3,f.X),hy=along(d3,f.Y),dw=along(d3,f.Z);
  looseOf(v).forEach((q,k)=>{
    if((v.lost||0)>>k&1)return;
    const d=rayBox(u-q.at[0],h-q.at[1]+q.half[1],w-q.at[2],du,hy,dw,q.half[0],q.half[1]*2,q.half[2],drop);
    if(d<t){t=d;i=k}
  });
  return {t,i};
}
// Todo vehículo frena la bala donde está el modelo (vehiculos-datos.js), inclinado con el terreno, sano o
// destruido. Por los huecos y por arriba del capó pasa de largo. La torreta gira con el cañón, y si voló
// frena donde cayó; las ruedas arrancadas no frenan nada.
const shapes=new Map();
const nameOf=v=>v.kind?(lightArmor(v)?'ifv':'tank'):isQuad(v)?'quad':isTruck(v)?'truck':isCargo(v)?'cargo':'jeep';
function shapeOf(k){
  if(!shapes.has(k))shapes.set(k,unpack(SHAPES[k]));
  return shapes.get(k);
}
// Rueda acostada sobre el eje x del vehículo: centro, radio y medio ancho.
function wheelHit(p,d,[x,y,z,r,w]){
  const py=p[1]-y,pz=p[2]-z,a=d[1]*d[1]+d[2]*d[2],b=py*d[1]+pz*d[2],c=py*py+pz*pz-r*r;
  let t0=0,t1=Infinity;
  if(a<1e-9){if(c>0)return Infinity}
  else{const k=b*b-a*c;if(k<0)return Infinity;const s=Math.sqrt(k);t0=(-b-s)/a;t1=(-b+s)/a}
  if(abs(d[0])<1e-9){if(abs(p[0]-x)>w)return Infinity}
  else{const u=(x-w-p[0])/d[0],v=(x+w-p[0])/d[0];t0=max(t0,min(u,v));t1=min(t1,max(u,v))}
  return t1<max(0,t0)?Infinity:max(0,t0);
}
export function vehicleHit(v,x,y,z,dx,dy,dz,drop=0){
  const k=nameOf(v),R=REACH[k],gone=popped(v),ahead=(v.x-x)*dx+(v.z-z)*dz,flat=Math.hypot(dx,dz);
  const best={t:Infinity};
  // Una pieza: la parábola se toma recta cerca de ella.
  const cast=(f,name,R,extra,shape=shapeOf(name))=>{
    const ox=f.o[0],oz=f.o[2],go=(ox-x)*dx+(oz-z)*dz;
    if(flat>1e-6?Math.hypot(x+dx*go/flat**2-ox,z+dz*go/flat**2-oz)>R:Math.hypot(x-ox,z-oz)>R)return;
    if(go+R*flat<0)return;
    const near=max(0,go/max(1e-6,flat**2)-R/max(1e-3,flat)),mid=near+R,sink=dy-2*drop*mid,
      p=[x+dx*near,y+dy*mid-drop*mid*mid-sink*(mid-near),z+dz*near],d=[dx,sink,dz],b={f,g:shape},
      t=near+rayBulto(b,p[0],p[1],p[2],dx,sink,dz,0,2.2*R/max(1e-3,flat));
    if(t<best.t){
      const n=normalBulto(b,last.at);
      Object.assign(best,{t,n:[along(n,f.X),along(n,f.Y),along(n,f.Z)],cos:abs(along(n,d))/Math.hypot(...d),turret:name.length>4&&!!v.kind,f});
    }
    if(!extra)return;
    const q=[p[0]-f.o[0],p[1]-f.o[1],p[2]-f.o[2]],h=extra([along(q,f.X),along(q,f.Y),along(q,f.Z)],[along(d,f.X),along(d,f.Y),along(d,f.Z)]);
    if(near+h<best.t)Object.assign(best,{t:near+h,n:[1,0,0],cos:1,turret:!!v.kind,f});
  };
  if(!gone&&ahead+R*flat<0)return best;
  const f=settle(isQuad(v)?{...v,quad:true}:v,axesOf(v));
  if(v.kind){
    cast(f,k,R);
    const [turn,a]=gunOnDeck(v,f),T=gone?resting(v):turretAxes(v,f,turn),[up,out,from,to,r]=TUBES[k];
    cast(T,k+'Turret',REACH.turret,(p,d)=>{
      // Caño: se gira la bala alrededor del eje del cañón y queda un cilindro a lo largo de z.
      const c=cos(a),s=sin(a),py=p[1]-up,pz=p[2]-out,q=[p[0],py*c+pz*s,pz*c-py*s],e=[d[0],d[1]*c+d[2]*s,d[2]*c-d[1]*s];
      return wheelHit([q[2],q[1],-q[0]],[e[2],e[1],-e[0]],[-(from+to)/2,0,0,r,(to-from)/2]);
    });
  }else cast(f,k,R,(p,d)=>{
    let t=Infinity;
    WHEELS[k].forEach((q,i)=>{if(!wheelGone(v,i))t=min(t,wheelHit(p,d,q))});
    return t;
  },k==='quad'?undefined:dented(k,shapeOf(k),dentsOf(v)));
  if(best.t===Infinity)return best;
  const [nx,ny,nz]=best.n,h=y+dy*best.t-drop*best.t**2-v.y,front=abs(nz)>abs(nx),
    far=along([x+dx*best.t-f.o[0],y+dy*best.t-f.o[1],z+dz*best.t-f.o[2]],f.Z); // qué tan adelante (negativo) pegó

  const zone=v.kind?(best.turret?(ny>.8?'TECHO':'TORRE'):ny>.75&&far>-1.7?'TECHO':front||ny>.75?(nz<0||far<0?'FRENTE':'TRASERA'):h<.66?'ORUGA':'LATERAL'):
    ny>.75?'TECHO':front?(nz<0?'FRENTE':'TRASERA'):'LATERAL';
  const steel=v.kind?{TECHO:.3,TORRE:.91,ORUGA:.42,FRENTE:.98,TRASERA:.4,LATERAL:.63}[zone]*(lightArmor(v)?.54:1):.3;
  return {t:best.t,zone,angle:Math.round(Math.acos(clamp(best.cos,0,1))*180/Math.PI),effective:steel/max(.01,best.cos)};
}
