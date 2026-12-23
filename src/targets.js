import {kindOf,lightArmor,heavyArmor,eyeHeight,isTruck,isCargo,mans,looseOf,gunPivot,onCar,gunYaw,axesOf,isQuad,TOP} from './shared.js';
import {rayBox} from './collision.js';
import {unpack,rayBulto,normalBulto,last} from './bultos.js';
import {SHAPES} from './vehiculos-datos.js';
import {fallHit} from './caidos.js';
const {abs,sin,cos,max,min}=Math;
const clamp=(v,a,b)=>max(a,min(b,v));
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
  const a=cos(v.yaw),b=sin(v.yaw),u=(x-v.x)*a-(z-v.z)*b,w=(x-v.x)*b+(z-v.z)*a,h=y-v.y,du=dx*a-dz*b,dw=dx*b+dz*a;
  looseOf(v).forEach((q,k)=>{
    if((v.lost||0)>>k&1)return;
    const d=rayBox(u-q.at[0],h-q.at[1]+q.half[1],w-q.at[2],du,dy,dw,q.half[0],q.half[1]*2,q.half[2],drop);
    if(d<t){t=d;i=k}
  });
  return {t,i};
}
// 4×4, camioneta y cuatriciclo: la bala frena donde está el modelo (vehiculos-datos.js), inclinado
// con el terreno. Por los huecos y por arriba del capó pasa de largo.
const shapes=new Map();
function shapeOf(v){
  const k=isQuad(v)?'quad':isTruck(v)?'truck':isCargo(v)?'cargo':'jeep';
  if(!shapes.has(k))shapes.set(k,unpack(SHAPES[k]));
  return shapes.get(k);
}
function lightHit(v,x,y,z,dx,dy,dz,drop){
  const R=isQuad(v)?1.9:isCargo(v)?4.4:3.4,along=(v.x-x)*dx+(v.z-z)*dz,flat=Math.hypot(dx,dz);
  if(flat>1e-6?Math.hypot(x+dx*along/flat**2-v.x,z+dz*along/flat**2-v.z)>R:Math.hypot(x-v.x,z-v.z)>R)return {t:Infinity};
  const near=max(0,along/max(1e-6,flat**2)-R/max(1e-3,flat)),mid=near+R,sink=dy-2*drop*mid;
  if(along+R*flat<0)return {t:Infinity};
  const b={f:axesOf(v),g:shapeOf(v)},ox=x+dx*near,oy=y+dy*mid-drop*mid*mid-sink*(mid-near),oz=z+dz*near;
  const t=rayBulto(b,ox,oy,oz,dx,sink,dz,0,2.2*R/max(1e-3,flat));
  if(t===Infinity)return {t:Infinity};
  const n=normalBulto(b,last.at),c=cos(v.yaw),s=sin(v.yaw),nz=n[0]*s+n[2]*c,nx=n[0]*c-n[2]*s,
    normal=abs(n[0]*dx+n[1]*sink+n[2]*dz)/Math.hypot(dx,sink,dz);
  const zone=n[1]>.75?'TECHO':abs(nz)>abs(nx)?(nz<0?'FRENTE':'TRASERA'):'LATERAL';
  return {t:near+t,zone,angle:Math.round(Math.acos(clamp(normal,0,1))*180/Math.PI),effective:.3/max(.01,normal),
    factor:{TECHO:1.5,FRENTE:.8,TRASERA:1.65,LATERAL:1.2}[zone]};
}
export function vehicleHit(v,x,y,z,dx,dy,dz,drop=0){
  if(!v.kind)return lightHit(v,x,y,z,dx,dy,dz,drop);
  const k=kindOf(v);
  let hit={t:Infinity};
  function part(yaw,base,w,h,d,turret=false,shift=0){
    const a=cos(yaw),b=sin(yaw),u=(x-v.x)*a-(z-v.z)*b,r=(x-v.x)*b+(z-v.z)*a-shift,
      du=dx*a-dz*b,dr=dx*b+dz*a;
    const t=rayBox(u,y-v.y-base,r,du,dy,dr,w,h,d,drop);
    if(t>=hit.t)return;
    const X=u+du*t,Y=y-v.y-base+t*(dy-drop*t),Z=r+dr*t;
    const roof=min(abs(Y-h),abs(Y)),side=abs(abs(X)-w),end=abs(abs(Z)-d);
    const top=roof<min(end,side),front=end<side;
    const normal=abs(top?dy-2*drop*t:front?dr:du)/Math.hypot(dx,dy-2*drop*t,dz);
    const zone=top?'TECHO':turret?'TORRE':Y<.66 && !front?'ORUGA':front?(Z<0?'FRENTE':'TRASERA'):'LATERAL';
    const resistance={TECHO:.3,TORRE:.91,ORUGA:.42,FRENTE:.98,TRASERA:.4,LATERAL:.63}[zone];
    hit={t,zone,angle:Math.round(Math.acos(clamp(normal,0,1))*180/Math.PI),
      effective:resistance*(lightArmor(v)?.54:1)/max(.01,normal),
      factor:{TECHO:1.5,TORRE:1.12,ORUGA:.55,FRENTE:.8,TRASERA:1.65,LATERAL:1.2}[zone]};
  }
  if(v.kind===1){
    part(v.yaw,.16,k.w,1.48,k.d);
    part(v.yaw+(v.ty||0),1.64,k.w*.73,.94,k.d*.46,true);
  }
  return hit;
}
