import {solids,height,bounds} from './map.js';
import {stoneVertices} from './stone.js';
const {abs,min,max,cos,sin}=Math;
export function rayBox(x, y, z, dx, dy, dz, w, h, d, drop = 0) {
  let lo = 0,
    hi = Infinity;
  if (abs(dx) < 1e-9) {
    if (abs(x) > w) return Infinity;
  } else {
    const u = (-w - x) / dx,
      v = (w - x) / dx;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  if (abs(dz) < 1e-9) {
    if (abs(z) > d) return Infinity;
  } else {
    const u = (-d - z) / dz,
      v = (d - z) / dz;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (lo > hi) return Infinity;
  }
  // Al cruzar la huella horizontal resolver y(t) = y + dy*t - drop*t².
  if (drop) {
    const entry = y + lo * (dy - drop * lo);
    if (entry >= 0 && entry <= h) return lo;
    const disc = dy * dy + 4 * drop * (y - (entry > h ? h : 0));
    if (disc < 0) return Infinity;
    const t = (dy + (entry > h ? 1 : -1) * Math.sqrt(disc)) / (2 * drop);
    return t >= lo && t <= hi ? t : Infinity;
  }
  if (abs(dy) < 1e-9) {
    if (y < 0 || y > h) return Infinity;
  } else {
    const u = -y / dy,
      v = (h - y) / dy;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
  }
  return lo <= hi ? lo : Infinity;
}

// Las caras de las rocas coinciden con la instancia que se dibuja.
function stone(o,x,y,z,dx,dy,dz,drop,lo){
  const yaw=o.phase*.93-.46,a=cos(yaw),b=sin(yaw);
  const u=(a*x-b*z)/(.53*o.w),v=y/o.h-.27,w=(b*x+a*z)/(.55*o.d);
  const du=(a*dx-b*dz)/(.53*o.w),dv=(dy-2*lo*drop)/o.h,dw=(b*dx+a*dz)/(.55*o.d);
  let best=Infinity;
  for(let i=0;i<stoneVertices.length;i+=9){
    const p=stoneVertices,ex=p[i+3]-p[i],ey=p[i+4]-p[i+1],ez=p[i+5]-p[i+2],
      fx=p[i+6]-p[i],fy=p[i+7]-p[i+1],fz=p[i+8]-p[i+2];
    const px=dv*fz-dw*fy,py=dw*fx-du*fz,pz=du*fy-dv*fx,det=ex*px+ey*py+ez*pz;
    if(abs(det)<1e-10)continue;
    const sx=u-p[i],sy=v+drop*lo*lo/o.h-p[i+1],sz=w-p[i+2],r=(sx*px+sy*py+sz*pz)/det;
    if(r<0||r>1)continue;
    const qx=sy*ez-sz*ey,qy=sz*ex-sx*ez,qz=sx*ey-sy*ex,t=(du*qx+dv*qy+dw*qz)/det;
    if(t<0||r+t>1)continue;
    const dist=(fx*qx+fy*qy+fz*qz)/det;
    if(dist>=0)best=min(best,dist);
  }
  return best;
}
const shapes=[];
for(const b of solids){
  const {kind,w,h,d,x,y,z}=b;
  if(kind==='tower'){
    shapes.push({...b,y:y+h-2.27,h:1.06},{...b,y:y+h,h:.17,w:w+.92,d:d+.92},{...b,w:.29*w,d:.29*d,h:h-2.27});
    for(const a of [-1,1])for(const c of [-1,1])shapes.push({...b,x:x+a*w*.45,z:z+c*d*.45,w:.22,d:.22});
  }else if(['wall','concrete','bags'].includes(kind)){
    const n=Math.ceil(max(w,d)/(kind==='bags'?3.42:4.4)),span=max(w,d)/n;
    for(let j=0;j<n;j++){
      const shift=span*(j+.5-n/2),X=x+(w>d?shift:0),Z=z+(d>w?shift:0);
      shapes.push({...b,x:X,z:Z,w:w>d?span:w,d:d>w?span:d,h:h+.14*(height(X,Z)-height(x,z))});
    }
  }else if(kind==='tree')shapes.push({...b,y:y-.2,h:h*.59,w:w*1.14,d:d*1.14});
  else shapes.push(b);
}
export function obstacleDistance(x,y,z,dx,dy,dz,range,drop=0){
  for(const b of shapes){
    const u=x-b.x,v=y-b.y,w=z-b.z;
    if(abs(u)>range+b.w || abs(w)>range+b.d)continue;
    const rock=b.kind==='rock';
    let t=rayBox(u,v,w,dx,dy,dz,b.w*(rock?.82:.5),b.h,b.d*(rock?.82:.5),drop);
    if(t>=range)continue;
    if(rock)t=stone(b,u,v,w,dx,dy,dz,drop,t);
    if(['tree','pole','silo','mill'].includes(b.kind)){
      const k=b.kind==='tree'?.456:b.kind==='pole'?.39:b.kind==='mill'?.32:0;
      const radius=b.w*.5*(1-k*v/b.h),dr=-b.w*.5*k*(dy-drop*t)/b.h;
      const A=dx*dx+dz*dz-dr*dr,B=u*dx+w*dz-dr*radius,C=u*u+w*w-radius*radius;
      if(A*t*t+2*B*t+C>0){
        if(B*B<A*C || abs(A)<1e-9)continue;
        t=(-B-Math.sqrt(B*B-A*C))/A;
        if(t<0 || v+t*(dy-drop*t)<0 || v+t*(dy-drop*t)>b.h)continue;
      }
    }
    range=min(t,range);
  }
  let prev=0;
  for(let t=.1;t<=range;t+=.5){
    if(abs(x+dx*t)>bounds.x+1||abs(z+dz*t)>bounds.z+1)return t;
    if(height(x+dx*t,z+dz*t)>=y+t*(dy-drop*t)){
      for(let j=0;j<10;j++){
        const mid=(t+prev)*.5;
        if(height(x+dx*mid,z+dz*mid)>=y+mid*(dy-drop*mid))t=mid;else prev=mid;
      }
      return t;
    }
    prev=t;
  }
  return range;
}
