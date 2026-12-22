import * as T from 'three';
import { textile as camo } from './camuflaje.js';
import { makeTex, photograph } from './parts.js';

const cache = new Map(), V = (...a) => new T.Vector3(...a);
const fabric=0x6b634c, suede=0x514937, rubber=0x292921, seam=0xa69871, grip=0x393931;
// Una por bando para los demás soldados, y la propia, que cambia de bando con el jugador.
const materials = {},
  ownCamo = { value: null };
export const ownTeam = (team) => {
  ownCamo.value = camo(team ? 1 : 0);
};
function hash2(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, p) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi,
    ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p,
    x1 = (x0 + 1) % p,
    y0 = ((yi % p) + p) % p,
    y1 = (y0 + 1) % p;
  const a = hash2(x0, y0),
    b = hash2(x1, y0),
    c = hash2(x0, y1),
    d = hash2(x1, y1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function textile(team = 'own') {
  if (materials[team]) return materials[team];
  const n = 512;
  const alb = new Uint8Array(n * n * 4);
  const bmp = new Uint8Array(n * n * 4);
  const rgh = new Uint8Array(n * n * 4);
  const clampB = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n;
      // Trama cordura / ripstop + micrograno de gamuza/cuero táctico.
      const rip = x % 16 === 0 || y % 16 === 0 ? 1 : 0;
      const twill = ((x + y) % 4 < 2 ? 1 : -1) * 0.5 + (((x - y) & 1) ? 0.25 : -0.25);
      const fiber = (vnoise(u * 48, v * 48, 48) - 0.5) * 0.9;
      const grain = (hash2(x, y) - 0.5) * 0.65;
      const mott = (vnoise(u * 8, v * 8, 8) - 0.5) * 0.8 + (vnoise(u * 18, v * 18, 18) - 0.5) * 0.4;
      const crease = Math.sin(u * Math.PI * 10 + mott * 2.2) * 0.22;
      const i = (y * n + x) * 4;
      const a = clampB(218 + twill * 16 + rip * 18 + fiber * 24 + mott * 26 + grain * 14 + crease * 12);
      const b = clampB(128 + twill * 34 + rip * 48 + fiber * 42 + grain * 30 + mott * 18);
      const ro = clampB(214 - rip * 16 - twill * 10 + mott * 28 + grain * 14);
      alb[i] = alb[i + 1] = alb[i + 2] = a;
      alb[i + 3] = 255;
      bmp[i] = bmp[i + 1] = bmp[i + 2] = b;
      bmp[i + 3] = 255;
      rgh[i] = rgh[i + 1] = rgh[i + 2] = ro;
      rgh[i + 3] = 255;
    }
  }
  const m = new T.MeshStandardMaterial({
    map: makeTex(alb, n, true),
    bumpMap: makeTex(bmp, n),
    bumpScale: 0.0014,
    roughnessMap: makeTex(rgh, n),
    roughness: 1,
    metalness: 0.04,
    vertexColors: true,
    envMapIntensity: 0.35,
  });
  photograph('canvas', m);
  if (team === 'own') ownTeam(0);
  const tex = team === 'own' ? ownCamo : { value: camo(team) };
  // dye: lugar de la manga en la tela camuflada (metros) y si es manga.
  m.onBeforeCompile = (s) => {
    s.uniforms.camoTex = tex;
    s.vertexShader = 'attribute vec3 dye;varying vec3 vDye;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDye=dye;');
    s.fragmentShader =
      'uniform sampler2D camoTex;varying vec3 vDye;\n' +
      s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(vDye.z>.5){vec2 c=vec2(abs(fract(vDye.x*.95/1.47)*2.-1.)*.735,vDye.y*1.42);diffuseColor.rgb*=texture2D(camoTex,c).rgb*1.12;}');
  };
  m.customProgramCacheKey = () => 'guante';
  return (materials[team] = m);
}

// Secciones elípticas en milímetros. Un único búfer por mano, compartido entre soldados.
function build(name,detail){
  // Con * al final, la misma mano sin manga: el brazo con codo lo pone sleeve.js.
  const bare=name.endsWith('*'),pose=bare?name.slice(0,-1):name;
  const pos=[],col=[],uv=[],idx=[],spot=[],fingers=[];
  function tube(color,rows,axis=[0,1,0],sides=detail?14:8){
    const points=rows.map(r=>V(...r)), curve=new T.CatmullRomCurve3(points);
    const n=(rows.length-1)*(detail?3:1),base=pos.length/3;
    let across=V(...axis),length=0,prev;
    for(let j=0;j<=n;j++){
      const f=j/n,t=f*(rows.length-1),i=Math.min(rows.length-2,Math.floor(t));
      const p=curve.getPoint(f),dir=curve.getTangent(f);
      if(prev)length+=p.distanceTo(prev);
      prev=p;
      const up=dir.clone().cross(across).normalize();
      across=up.clone().cross(dir).normalize();
      const radius=(k)=>T.MathUtils.lerp(rows[i][k]??rows[i][3],rows[i+1][k]??rows[i+1][3],t-i);
      const a=radius(3),b=radius(4),c=new T.Color(color);
      for(let k=0;k<sides;k++){
        const angle=k*2*Math.PI/sides;
        const sleeve=color===0x676947;
        const fold=sleeve?1+.048*Math.sin(length*.127+Math.cos(angle*3)*1.9)+.023*Math.sin(angle*7+f*12):1;
        const q=p.clone().addScaledVector(across,fold*a*Math.cos(angle)).addScaledVector(up,fold*b*Math.sin(angle));
        const shade=(.86+.14*Math.cos(angle))*(j===0||j===n?.65:1);
        pos.push(q.x*.001,q.y*.001,q.z*.001);
        // Espejado a los lados, para que el dibujo no tenga costura.
        if(sleeve){c.set(0xffffff);spot.push(Math.abs(angle-Math.PI)*(a+b)*.0005,length*.001,1);}else spot.push(0,0,0);
        col.push(c.r*shade,c.g*shade,c.b*shade);
        uv.push(k/sides*Math.ceil(Math.PI*(a+b)/72),length/72);
        const u=base+j*sides+k,v=base+j*sides+(k+1)%sides;
        if(j)idx.push(u-sides,v-sides,u,u,v-sides,v);
        if(k>0 && k<sides-1){
          if(!j)idx.push(base,v,u);
          if(j===n)idx.push(base+j*sides,u,v);
        }
      }
    }
  }
  // Dedo: además de dibujarse, su eje queda anotado para poder medir el agarre contra el arma.
  const finger=(c,rows,axis)=>{fingers.push(rows);tube(c,rows,axis);};
  const pad=(c,x,y,z,w,h,d)=>tube(c,[-1,-.72,0,.72,1].map((t,i)=>{
    const r=[.15,.77,1,.77,.15][i];return [x,y,z+t*d,h*r,w*r];
  }));
  // 'reach': la misma mano de apoyo sin manga; el brazo con codo lo pone sleeve.js (recarga del
  // lanzacohetes, donde la mano se aleja y se ve el brazo entero).
  const reach=pose==='reach',support=pose==='rail'||reach,right=pose==='trigger'||pose==='knife',s=right?1:-1;
  const wrist=support?[-58,-22,57]:[s*34,-21,61];
  if(detail){
    const start=V(...wrist),end=support?V(-496,-138,338):V(s*220,-204,356),
      // La mano que recarga se aleja mucho: su manga sigue más allá para no mostrar el corte.
      far=pose==='mag'||pose==='hold'?.034:pose==='rail'?.032:.015;
    const section=(t,r)=>[...start.clone().lerp(end,t).toArray(),r,r*.91];
    if(!reach&&!bare&&pose!=='knife')tube(0x676947,Array.from({length:58},(_,i)=>section(.12+i*far,49+i*(far>.02?1.05:.69)+Math.sin(i*.9)*2)),[0,1,0],32);
    for(const [a,b,r,c] of [[0,.155,44,rubber],[.02,.13,46,suede],[.039,.109,48,grip],[.052,.093,48.6,0x514f40]]){
      tube(c,[section(a,r-2),section(a+.006,r),section(b-.006,r+1),section(b,r-1)],[0,1,0],22);
    }
  }
  if(detail){
    const x=wrist[0],z=wrist[2];
    // Refuerzo cosido del puño y trabilla de cierre.
    for(const step of [0,1]){
      const off=step*14;
      tube(step?rubber:suede,[[x+s*(20+off),12,z+18,6],[x+s*(27+off),19,z+27,6],[x+s*(35+off),15,z+35,5]],[0,0,1],8);
    }
  }
  if(support){
    // Muñeca en pronación, palma bajo el guardamanos, pulgar paralelo al cañón.
    tube(suede,[[-59,-21,66,31,34],[-42,-20,40,32,43],[-21,-21,18,24,49],[5,-20,2,18,48],[23,-17,-3,14,42]]);
    finger(fabric,[[-57,-18,53,21],[-50,-1,30,20],[-46,20,12,17],[-44,39,-12,14],[-40,49,-41,12],[-39,49,-52,9],[-38,48,-56,3]],[1,0,0]);
    tube(grip,[[-57,9,22,7],[-56,28,4,6],[-53,46,-23,5],[-49,51,-44,3]],[1,0,0]);
    for(let k=0;k<4;k++){
      const z=-35+k*22,top=[34,42,37,24][k];
      finger(k%2?suede:fabric,[[0,-22,z,12],[24,-15,z,11],[40,-3,z,10.5],[44,top*.55,z,10],[38,top,z,9],[33,top+4,z,4]],[0,0,1]);
      pad(grip,45,top*.46,z,4,9,8);
    }
    pad(fabric,-49,-13,10,16,24,41);
    if(detail){
      for(let j=0;j<4;j++){
        pad(grip,-51,30+j*4,-4-j*7,5,5,4);
        pad(suede,-54,10+j*4,28-j*5,7,6,4);
      }
      tube(seam,[[-55,1,42,.75],[-58,21,23,.75],[-56,35,1,.75],[-51,48,-32,.75]],[1,0,0],5);
    }
    for(let k=0;k<4;k++)pad(grip,-61,-17,34-k*16,6,13,7);
    if(detail)for(const h of [-29,1])tube(seam,[[-62,h,33,.65],[-65,h,13,.65],[-61,h,-11,.65]], [0,1,0],5);
  }else{
    const mag=pose==='mag',knife=pose==='knife',
      // Las empuñaduras van inclinadas hacia atrás: cada dedo de más abajo se corre lo mismo que
      // el mango, si no el meñique quedaba en el aire y el mango asomaba por detrás de la mano.
      lean=pose==='trigger'?.3:pose==='support'?.33:0;
    tube(fabric,[[s*34,-20,72,31,28],[s*33,-12,53,42,29],[s*35,-6,30,47,25],[s*39,-5,6,44,21],[s*37,-6,-14,38,16]]);
    pad(suede,s*49,-5,20,15,39,39);
    finger(suede,[[s*34,7,46,22],[s*15,23,47,19],[-s*9,32,35,16],[-s*29,33,12,14],[-s*32,34,-13,11],[-s*31,33,-21,4]]);
    for(let i=0;i<4;i++){
      const y=22-i*21, z=(mag?-40:knife?-33:-30)+i*2,r=[10,10.7,10,9][i];
      const row=right&&!i&&!knife?
        [[37,23,2,12],[34,23,-21,10],[21,23,-44,9],[5,19,-49,9],[-6,20,-42,7],[-9,21,-39,3]]:
        [[s*41,y,3,r+2],[s*40,y,z*.56,r],[s*25,y-1,z,r],[s*2,y-2,z-4,r*.92],[-s*18,y-2,z+1,r*.84],[-s*24,y,z+7,4]];
      const back=lean*21*(right?Math.max(0,i-.5):i)+(lean&&i?5:0);
      for(const q of row)q[2]+=back;
      finger(i===0?fabric:suede,row);
      pad(rubber,s*54,y,-4+back,9,r*.93,15);
      pad(grip,s*60,y,-5+back,4,r*.72,10);
      if(detail){
        tube(0x81785b,[[s*58,y,5+back,3],[s*60,y,18+back*.6,4],[s*55,y,39+back*.3,3],[s*48,y,52,1]]);
        for(let j=0;j<3;j++)pad(0x444339,s*63,y,-10+j*5+back,2,6,1.2);
        tube(seam,[[s*53,y+7,-6+back,.55],[s*47,y+7,z*.65+back,.55],[s*29,y+7,z-4+back,.55]],[0,1,0],5);
      }
    }
  }
  const geo=new T.BufferGeometry();
  for(const [key,values,size] of [['position',pos,3],['color',col,3],['uv',uv,2],['dye',spot,3]])geo.setAttribute(key,new T.Float32BufferAttribute(values,size));
  geo.setIndex(idx);geo.computeVertexNormals();geo.userData.fingers=fingers;return geo;
}

export function glove(pose,detail=false,team='own'){
  const key=pose+detail;
  if(!cache.has(key))cache.set(key,build(pose,detail));
  return new T.Mesh(cache.get(key),textile(team));
}

// Dónde termina el puño de la mano de apoyo y hacia dónde sale el antebrazo (en el espacio de la mano).
export const CUFF=V(-.1015,-.0336,.085), CUFF_OUT=V(-.822,-.217,.527).normalize();
// Lo mismo para la mano izquierda cerrada (cargador, pistola, empuñadura vertical) y la derecha.
export const CUFF_L=V(-.0526,-.0393,.0905), CUFF_L_OUT=V(-.186,-.183,.295).normalize();
export const CUFF_R=V(.0526,-.0393,.0905), CUFF_R_OUT=V(.186,-.183,.295).normalize();
// Tela de las mangas y los guantes, para las piezas que se arman en otros módulos.
export const cloth=()=>textile();
