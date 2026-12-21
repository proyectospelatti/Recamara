import {solids,height,bounds,roofOf,chimneyOf,chimneyCapOf} from './map.js';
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

// Prisma a dos aguas: intersección de caja horizontal, piso y dos planos inclinados.
function rayGable(u, v, w, dx, dy, dz, hw, hd, R, drop = 0) {
  let lo = 0,
    hi = Infinity;
  if (abs(dx) < 1e-9) {
    if (abs(u) > hw) return Infinity;
  } else {
    const a = (-hw - u) / dx,
      b = (hw - u) / dx;
    lo = max(lo, min(a, b));
    hi = min(hi, max(a, b));
    if (lo > hi) return Infinity;
  }
  if (abs(dz) < 1e-9) {
    if (abs(w) > hd) return Infinity;
  } else {
    const a = (-hd - w) / dz,
      b = (hd - w) / dz;
    lo = max(lo, min(a, b));
    hi = min(hi, max(a, b));
    if (lo > hi) return Infinity;
  }
  const slope = R / hd;
  if (drop) {
    const inside = (t) => {
      const y = v + t * (dy - drop * t),
        z = w + t * dz;
      return y >= 0 && y + slope * abs(z) <= R;
    };
    if (inside(lo)) return lo;
    let best = Infinity;
    for (const sgn of [-1, 1]) {
      // y(t) + sgn*slope*z(t) = R -> -drop*t² + (dy + sgn*slope*dz)*t + (v + sgn*slope*w - R) = 0
      const A = -drop,
        B = dy + sgn * slope * dz,
        C = v + sgn * slope * w - R,
        disc = B * B - 4 * A * C;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      for (const t of [(-B + sq) / (2 * A), (-B - sq) / (2 * A)]) {
        if (t >= lo && t <= hi && t < best) {
          const y = v + t * (dy - drop * t),
            z = w + t * dz;
          if (y >= -1e-4 && sgn * z >= -1e-4 && abs(z) <= hd + 1e-4) best = t;
        }
      }
    }
    const disc0 = dy * dy + 4 * drop * v;
    if (disc0 >= 0) {
      for (const t of [(dy + Math.sqrt(disc0)) / (2 * drop), (dy - Math.sqrt(disc0)) / (2 * drop)]) {
        if (t >= lo && t <= hi && t < best && abs(w + t * dz) <= hd + 1e-4) best = t;
      }
    }
    return best;
  }
  for (const [nY, nZ, lim] of [[-1, 0, 0], [1, slope, R], [1, -slope, R]]) {
    const den = nY * dy + nZ * dz,
      num = lim - (nY * v + nZ * w);
    if (abs(den) < 1e-9) {
      if (num < 0) return Infinity;
    } else {
      const t = num / den;
      if (den > 0) hi = min(hi, t);
      else lo = max(lo, t);
      if (lo > hi) return Infinity;
    }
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
  }else if(kind==='tree')shapes.push({...b,src:b,y:y-.2,h:h*.59,w:w*1.14,d:d*1.14});
  else {
    shapes.push(b);
    const rf = roofOf(b);
    if (rf?.type === 'gable') {
      shapes.push({ kind: 'gable', x: rf.x, y: rf.base, z: rf.z, w: rf.hw * 2, d: rf.hd * 2, h: rf.top - rf.base });
      const ch = chimneyOf(b);
      if (ch) shapes.push(ch);
      const cap = chimneyCapOf(b);
      if (cap) shapes.push(cap);
    } else if (rf?.type === 'cone') {
      if (kind === 'steeple') shapes.push({ kind: 'cornice', x, y: y + h, z, w: w + 0.47, d: d + 0.47, h: 0.35 });
      shapes.push({ kind: 'cone', x: rf.x, y: rf.base, z: rf.z, w: rf.r * 2, d: rf.r * 2, h: rf.top - rf.base, rTop: rf.rTop });
    }
  }
}
export function obstacleDistance(x,y,z,dx,dy,dz,range,drop=0){
  for(const b of shapes){
    if (b.fallen || b.src?.fallen) continue;
    const u=x-b.x,v=y-b.y,w=z-b.z;
    if(abs(u)>range+b.w || abs(w)>range+b.d)continue;
    if (b.kind === 'gable') {
      const t = rayGable(u, v, w, dx, dy, dz, b.w * 0.5, b.d * 0.5, b.h, drop);
      if (t < range) range = t;
      continue;
    }
    const rock=b.kind==='rock';
    let t=rayBox(u,v,w,dx,dy,dz,b.w*(rock?.82:.5),b.h,b.d*(rock?.82:.5),drop);
    if(t>=range)continue;
    if(rock)t=stone(b,u,v,w,dx,dy,dz,drop,t);
    if(['tree','pole','silo','mill','cone'].includes(b.kind)){
      const k=b.kind==='tree'?.456:b.kind==='pole'?.39:b.kind==='mill'?.32:b.kind==='cone'?1-b.rTop/(b.w*.5):0;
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
