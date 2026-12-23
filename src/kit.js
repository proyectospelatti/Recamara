import {obstacleDistance} from './collision.js';
// Accesorios del AR-4: silenciador, láser y mira de 2 aumentos.
// Se guardan como bits en un número (kit) que viaja al servidor y vuelve en el estado.
import * as T from 'three';
import { parts, label, group, V } from './parts.js';
import { height, bounds, solids } from './map.js';

import { KIT, cleanKit, cleanLoadout } from './shared.js';
export { cleanKit, cleanLoadout };
export const { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER } = KIT;
import { blenderModel } from './modelos.js';
// Accesorios hechos en Blender: compensador, empuñadura delantera y bípode (con patas que abren).
function fromBlender(name, detail) {
  const root = group(),
    m = blenderModel(name, detail);
  root.add(m.body.clone());
  if (m.legs) {
    const legs = group(),
      inner = m.legs.clone();
    legs.name = 'legs';
    legs.position.set(0, 0.034, -0.392);
    inner.position.set(0, -0.034, 0.392);
    legs.add(inner);
    root.add(legs);
  }
  return root;
}
// Abre o pliega el bípode de a poco. open: 0 a 1.
export function setBipod(gun, open, dt) {
  const legs = gun.userData.kit & KIT.BIPOD ? (gun.userData.legs ??= gun.getObjectByName('legs')) : null;
  if (!legs) return;
  const k = (gun.userData.legsOpen = (gun.userData.legsOpen ?? 0) + (open - (gun.userData.legsOpen ?? 0)) * (1 - Math.exp(-dt * 11)));
  legs.rotation.x = -1.42 * k; // plegadas miran a la boca; abiertas, al piso
  legs.scale.x = 1 + 1.1 * k;
}
// Campo visual de la cámara que dibuja el interior del ocular.
export const scopeFov = (adsFov, power=2) => (Math.atan(Math.tan((adsFov * Math.PI) / 360) / power) * 360) / Math.PI;
export function loadKit() {
  try {
    return cleanKit(+localStorage.getItem('c17.kit'));
  } catch {
    return 0;
  }
}
export function saveKit(k) {
  try {
    localStorage.setItem('c17.kit', String(cleanKit(k)));
  } catch {}
}
export function loadLoadout() {
  try {
    return cleanLoadout(JSON.parse(localStorage.getItem('c17.loadout') || 'null'));
  } catch {
    return { role: 0, primary: 0, secondary: 4 };
  }
}
export function saveLoadout(l) {
  try {
    localStorage.setItem('c17.loadout', JSON.stringify(cleanLoadout(l)));
  } catch {}
}

const k = 0x1a1d1c,
  d = 0x2c2f2c,
  g = 0x4d514a,
  l = 0x6f7064,
  fde = 0x8b7b58,
  ranger = 0x59573f;
const glass = (() => {
  let tex;
  return () => {
    if (tex) return tex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    // Lente con tratamiento: centro oscuro, borde violeta y verde, y un reflejo curvo.
    let r = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, '#05080c');
    r.addColorStop(0.55, '#141a2a');
    r.addColorStop(0.82, '#4a2f6e');
    r.addColorStop(0.93, '#2f6b55');
    r.addColorStop(1, '#0b0d0c');
    x.fillStyle = r;
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,236,200,.55)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.arc(64, 64, 42, 3.6, 4.5);
    x.stroke();
    x.fillStyle = 'rgba(255,255,255,.7)';
    x.beginPath();
    x.arc(44, 40, 4, 0, 7);
    x.fill();
    tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };
})();
function lens(r, z, facing, opacity = 1) {
  const m = new T.Mesh(
    new T.CircleGeometry(r, 28),
    new T.MeshBasicMaterial({ map: glass(), transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }),
  );
  m.position.set(0, 0.194, z);
  if (facing < 0) m.rotation.y = Math.PI;
  return m;
}
const glow = (color, o = 1) =>
  new T.MeshBasicMaterial({ color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false });

// ---------- Modelos ----------
function suppressor(detail) {
  const root = group(),
    { b, rod, ring, end } = parts(),
    n = detail ? 30 : 10;
  // Collar de ajuste rápido con caras para llave
  rod(d, [0, 0.09, -0.552], [0, 0.09, -0.6], 0.0195, 0.0205, n);
  if (detail)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      b(k, [0.0205 * Math.cos(a), 0.09 + 0.0205 * Math.sin(a), -0.575], [0.004, 0.009, 0.03], [0, 0, a]);
    }
  // Tubo principal y tapa frontal achaflanada
  rod(0x2a2b28, [0, 0.09, -0.598], [0, 0.09, -0.778], 0.0242, 0.0242, n);
  rod(k, [0, 0.09, -0.778], [0, 0.09, -0.79], 0.0242, 0.019, n);
  // Banda color arena y estrías de agarre en la parte de atrás
  rod(fde, [0, 0.09, -0.606], [0, 0.09, -0.632], 0.0246, 0.0246, n);
  if (detail) {
    for (let i = 0; i < 7; i++) ring(k, [0, 0.09, -0.645 - i * 0.008], 0.0243, 0.0016, undefined, 32);
    ring(l, [0, 0.09, -0.6], 0.0207, 0.0012, undefined, 32);
    ring(0x3a3c38, [0, 0.09, -0.77], 0.0245, 0.0015, undefined, 32);
  }
  const body = end('metal');
  root.add(body);
  // Boca: agujero negro en la tapa
  const bore = new T.Mesh(new T.CircleGeometry(0.0065, 16), new T.MeshBasicMaterial({ color: 0x020202 }));
  bore.position.set(0, 0.09, -0.7905);
  bore.rotation.y = Math.PI;
  root.add(bore);
  if (detail) {
    const txt = label('S·04  ·  5.56', '#b8ab86', 'bold 44px monospace');
    txt.position.set(0.0249, 0.09, -0.705);
    txt.rotation.set(0, Math.PI / 2, 0);
    txt.scale.set(0.07, 0.011, 1);
    root.add(txt);
  }
  return root;
}
function laser(detail) {
  const root = group(),
    { b, rod, add, end } = parts(),
    x = 0.059;
  // Abrazadera al riel derecho, caja con botones y dos ventanas al frente
  b(k, [0.039, 0.09, -0.37], [0.02, 0.03, 0.052]);
  b(ranger, [x, 0.091, -0.37], [0.032, 0.046, 0.078], null, detail ? 0.005 : 0);
  b(0x4b4935, [x, 0.115, -0.37], [0.026, 0.004, 0.064]);
  b(k, [x, 0.118, -0.352], [0.012, 0.004, 0.014], null, detail ? 0.002 : 0);
  b(k, [x, 0.118, -0.385], [0.012, 0.004, 0.014], null, detail ? 0.002 : 0);
  rod(k, [x - 0.006, 0.1, -0.408], [x - 0.006, 0.1, -0.414], 0.0085, 0.0085, detail ? 18 : 8);
  rod(k, [x + 0.007, 0.08, -0.408], [x + 0.007, 0.08, -0.414], 0.0068, 0.0068, detail ? 18 : 8);
  if (detail) {
    b(l, [x + 0.0165, 0.091, -0.37], [0.002, 0.03, 0.05]);
    for (let i = 0; i < 4; i++) b(k, [x + 0.0168, 0.082 + i * 0.006, -0.37], [0.0015, 0.0018, 0.044]);
    b(k, [x, 0.088, -0.33], [0.02, 0.014, 0.006]);
    // Cable del pulsador que corre por el guardamanos hacia atrás
    const curve = new T.CatmullRomCurve3([
      V(x, 0.082, -0.329),
      V(x - 0.004, 0.072, -0.31),
      V(0.04, 0.066, -0.27),
      V(0.037, 0.064, -0.22),
    ]);
    add(new T.TubeGeometry(curve, 16, 0.0024, 6), k, [0, 0, 0]);
    b(k, [0.038, 0.064, -0.205], [0.008, 0.02, 0.04], null, 0.003);
  }
  const body = end('polymer');
  root.add(body);
  // Lente del láser: se enciende y apaga con el haz.
  const eye = new T.Mesh(new T.CircleGeometry(0.0052, 16), glow(0xff3020));
  eye.name = 'laserEye';
  eye.position.set(x - 0.006, 0.1, -0.4145);
  eye.rotation.y = Math.PI;
  root.add(eye);
  const halo = new T.Mesh(new T.CircleGeometry(0.014, 16), glow(0xff2a10, 0.35));
  halo.name = 'laserHalo';
  halo.position.copy(eye.position).add(V(0, 0, -0.0008));
  halo.rotation.y = Math.PI;
  root.add(halo);
  const ir = new T.Mesh(new T.CircleGeometry(0.0042, 12), new T.MeshBasicMaterial({ color: 0x1c2328 }));
  ir.position.set(x + 0.007, 0.08, -0.4145);
  ir.rotation.y = Math.PI;
  root.add(ir);
  return root;
}
function scope(detail) {
  const root = group(),
    { b, rod, ring, end } = parts(),
    n = detail ? 32 : 10,
    r = detail ? 0.007 : 0;
  // Base al riel, cuerpo prismático, campana del objetivo y ocular
  b(g,[0,.145,-.02],[.049,.035,.079],null,r);
  b(k, [0, 0.168, -0.02], [0.036, 0.014, 0.074], null, r ? 0.003 : 0);
  b(d, [0, 0.194, -0.02], [0.046, 0.046, 0.086], null, r);
  rod(d, [0, 0.194, -0.058], [0, 0.194, -0.118], 0.0235, 0.0305, n);
  rod(d, [0, 0.194, 0.018], [0, 0.194, 0.062], 0.0225, 0.024, n);
  ring(k, [0, 0.194, 0.062], 0.0238, 0.0042, undefined, n);
  ring(k, [0, 0.194, -0.118], 0.0305, 0.0032, undefined, n);
  // Torretas de elevación y deriva
  rod(g, [0, 0.214, -0.031], [0, 0.231, -0.031], 0.0115, 0.0115, detail ? 20 : 8);
  rod(g, [0.02, 0.194, -0.031], [0.037, 0.194, -0.031], 0.0115, 0.0115, detail ? 20 : 8);
  if (detail) {
    rod(k, [0, 0.231, -0.031], [0, 0.234, -0.031], 0.0118, 0.0095, 20);
    rod(k, [0.037, 0.194, -0.031], [0.04, 0.194, -0.031], 0.0118, 0.0095, 20);
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9;
      rod(l, [0.0118 * Math.sin(a), 0.217, -0.031 + 0.0118 * Math.cos(a)], [0.0118 * Math.sin(a), 0.229, -0.031 + 0.0118 * Math.cos(a)], 0.001, 0.001, 4);
    }
    for (const s of [-1, 1]) b(k, [0.006 * s, 0.2195, 0.004], [0.003, 0.006, 0.036]);
    b(l, [-0.0232, 0.194, -0.02], [0.0015, 0.03, 0.06]);
    ring(l, [0, 0.194, -0.06], 0.0236, 0.0012, undefined, n);
    // Palanca de la base
    b(k, [0.022, 0.168, -0.005], [0.008, 0.01, 0.03], [0, 0.2, 0], 0.002);
  }
  const body = end('metal');
  root.add(body);
  // Fibra óptica que ilumina el retículo: la tira ámbar de arriba.
  const fiber = new T.Mesh(new T.BoxGeometry(0.0065, 0.004, 0.032), glow(0xffa53a, 0.95));
  fiber.position.set(0, 0.2185, 0.004);
  root.add(fiber);
  root.add(lens(0.0275, -0.1185, -1));
  // Ocular: en primera persona muestra la imagen aumentada (scopeLens en rifle.js).
  const eyepiece = lens(0.0205, 0.0628, 1, 0.92);
  eyepiece.name = 'scopeLens';
  root.add(eyepiece);
  if (detail) {
    const txt = label('2 × 32', '#c9c1a1', 'bold 50px monospace');
    txt.position.set(-0.0242, 0.194, -0.02);
    txt.rotation.set(0, -Math.PI / 2, 0);
    txt.scale.set(0.05, 0.0085, 1);
    root.add(txt);
  }
  return root;
}
function longScope(detail){
  const root=group(),{b,rod,ring,end}=parts(),n=detail?48:14;
  const tube=(color,z0,z1,a,b=a)=>rod(color,[0,.194,z0],[0,.194,z1],a,b,n);
  tube(d,.083,-.194,.017);
  tube(k,.084,.023,.031,.029);
  tube(g,.023,-.006,.029,.017);
  tube(g,-.128,-.184,.017,.034);
  tube(k,-.184,-.222,.034);
  for(const z of [.083,.076,.045,.038,-.188,-.216])ring(d,[0,.194,z],z>0?.031:.034,.002,undefined,n);
  b(k,[0,.137,-.055],[.042,.02,.143],null,.003);
  for(const z of [-.016,-.115]){
    b(d,[0,.161,z],[.032,.036,.023]);
    tube(k,z-.013,z+.013,.021);
    for(const s of [-1,1])b(g,[s*.021,.194,z],[.009,.01,.026],null,.002);
  }
  tube(d,-.047,-.089,.022);
  rod(k,[0,.21,-.068],[0,.239,-.068],.016,.016,n);
  rod(g,[-.04,.194,-.068],[.04,.194,-.068],.014,.014,n);
  if(detail)for(let i=0;i<40;i++){
    const a=i*Math.PI/20;
    b(g,[.031*Math.sin(a),.194+.031*Math.cos(a),.061],[.002,.002,.022],[0,0,-a]);
    b(i%5?g:l,[.016*Math.sin(a),.232,-.068+.016*Math.cos(a)],[.001,i%5?.006:.011,.001]);
  }
  b(0xcda760,[0,.226,.061],[.003,.001,.013]);
  root.add(end('metal'),lens(.032,-.2225,-1));
  const ocular=lens(.028,.0845,1,.92);ocular.name='scopeLens';root.add(ocular);
  if(detail){
    const txt=label('4 × 40','#e5dfc6','bold 50px monospace');
    txt.rotation.y=-Math.PI/2;txt.position.set(-.0341,.194,-.201);txt.scale.set(.038,.009,1);root.add(txt);
  }
  return root;
}
function holographic(detail,tan){
  const root=group(),{b,rod,end}=parts(),metal=tan?fde:d;
  b(k,[0,.145,-.012],[.061,.033,.095],null,.005);
  b(metal,[0,.156,-.007],[.078,.018,.075],null,.004);
  for(const s of [-1,1]){
    b(metal,[s*.035,.187,.009],[.008,.061,.046],null,.003);
    b(metal,[s*.03,.217,.009],[.008,.02,.046],[0,0,s*.76],.002);
    b(k,[s*.03,.19,.012],[.004,.052,.042]);
    rod(g,[s*.035,.164,.014],[s*.042,.164,.014],.005);
  }
  b(metal,[0,.223,.009],[.052,.007,.046],null,.003);
  b(k,[0,.217,.012],[.056,.005,.042]);
  if(tan)b(metal,[0,.149,-.083],[.058,.041,.079],null,.006);
  else rod(d,[-.035,.148,-.061],[.035,.148,-.061],.017);
  for(const x of [-.014,0,.014])b(x?g:0x232624,[x,.15,.037],[.011,.012,.005],null,.002);
  root.add(end('metal'));
  const glassPanel=new T.Mesh(new T.PlaneGeometry(.057,.05),new T.MeshBasicMaterial({color:0x66bdba,opacity:.105,transparent:true,depthWrite:false,side:T.DoubleSide}));
  glassPanel.position.set(0,.19,.019);root.add(glassPanel);
  if(detail){
    const dot=group(),light=glow(tan?0x69ff76:0xff3214,1);
    dot.name='holoDot';dot.position.set(0,.194,.039);
    dot.add(new T.Mesh(new T.RingGeometry(.008,.00865,64),light),new T.Mesh(new T.CircleGeometry(.0008,16),light));
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2,m=new T.Mesh(new T.PlaneGeometry(.003,.0006),light);
      m.rotation.z=a;m.position.set(.009*Math.cos(a),.009*Math.sin(a),0);dot.add(m);
    }
    root.add(dot);
  }
  return root;
}
const builders = {
  'kit-supp': suppressor,
  'kit-laser': laser,
  'kit-comp': (d) => fromBlender('comp', d),
  'kit-grip': (d) => fromBlender('grip', d),
  'kit-bipod': (d) => fromBlender('bipod', d),
};
const templates = {};
function piece(name, detail) {
  const key = name + (detail ? 1 : 0);
  return (templates[key] ??= builders[name](detail)).clone();
}

// Pone o saca los accesorios de un fusil hecho con rifle(). El fogonazo se corre a la
// punta del silenciador y se achica.
export function fitKit(gun, kit) {
  kit = cleanKit(kit);
  if (gun.userData.kit === kit) return;
  gun.userData.kit = kit;
  const detail = !!gun.userData.detail;
  for (const [bit, name] of [
    [SUPP, 'kit-supp'],
    [LASER, 'kit-laser'],
    [COMP, 'kit-comp'],
    [GRIP, 'kit-grip'],
    [BIPOD, 'kit-bipod'],
  ]) {
    let node = gun.children.find((c) => c.name === name);
    if (!(kit & bit)) {
      if (node) node.visible = false;
      continue;
    }
    if (!node) {
      node = piece(name, detail);
      node.name = name;
      gun.add(node);
    }
    node.visible = true;
  }
  const optics=kit&28;
  let current=gun.children.find(c=>c.name==='kit-scope');
  if(current && current.userData.power!==optics){
    gun.remove(current);
    current=null;
  }
  if(optics && !current){
    const key='optic'+optics+'-'+detail;
    const model=templates[key]??=(optics===4?scope(detail):optics===12?longScope(detail):holographic(detail,optics===24));
    current=model.clone();current.userData.power=optics;current.name='kit-scope';gun.add(current);
  }
  const sight = gun.getObjectByName('sight');
  if (sight) sight.visible = !optics;
  const flash = gun.getObjectByName('flash');
  if (flash) {
    flash.userData.z ??= flash.position.z;
    flash.position.z = kit & SUPP ? -0.797 : kit & COMP ? -0.672 : flash.userData.z;
    flash.scale.setScalar(kit & SUPP ? 0.34 : kit & COMP ? 0.72 : 1);
  }
}
export function laserOn(gun, on) {
  for (const n of ['laserEye', 'laserHalo']) {
    const o = gun.getObjectByName(n);
    if (o) o.visible = on;
  }
}

// ---------- Rayo del láser contra el mundo ----------
// Cajas del mapa, el terreno y los soldados (cilindros). Devuelve la distancia.
function slab(o, d, lo, hi) {
  if (Math.abs(d) < 1e-9) return o < lo || o > hi ? null : [-Infinity, Infinity];
  const a = (lo - o) / d,
    b = (hi - o) / d;
  return a < b ? [a, b] : [b, a];
}
export function laserRay(x, y, z, dx, dy, dz, range, bodies = []) {
  range=obstacleDistance(x,y,z,dx,dy,dz,range);
  for (const p of bodies) {
    // Cilindro vertical de 0,3 m de radio entre los pies y la cabeza.
    const ox = x - p.x,
      oz = z - p.z,
      A = dx * dx + dz * dz,
      B = ox * dx + oz * dz,
      C = ox * ox + oz * oz - 0.09;
    const disc = B * B - A * C;
    if (A < 1e-9 || disc < 0) continue;
    const t = (-B - Math.sqrt(disc)) / A;
    if (t <= 0 || t >= range) continue;
    const hy = y + dy * t - p.y;
    if (hy > 0.05 && hy < p.h) range = t;
  }
  let prev = 0;
  for (let t = 0.4; t < range; t += t < 12 ? 0.35 : 0.9) {
    const tx = x + dx * t,
      tz = z + dz * t;
    if (Math.abs(tx) > bounds.x + 1 || Math.abs(tz) > bounds.z + 1) return t;
    if (height(tx, tz) >= y + dy * t) {
      // Afinar el punto de contacto con el suelo.
      let a = prev,
        b = t;
      for (let i = 0; i < 6; i++) {
        const m = (a + b) / 2;
        if (height(x + dx * m, z + dz * m) >= y + dy * m) b = m;
        else a = m;
      }
      return b;
    }
    prev = t;
  }
  return range;
}

// ---------- Haces y puntos rojos ----------
const beamGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
// El grosor crece con la distancia a la cámara para que el haz nunca quede por debajo
// de un píxel y parpadee.
const beamVert = `
uniform float uLen;
uniform float uW;
varying float vM;
void main() {
  vM = position.y * uLen;
  vec4 axis = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
  float r = max(uW, -axis.z * 0.0014);
  gl_Position = projectionMatrix * (modelViewMatrix * vec4(position.x * r, position.y, position.z * r, 1.0));
}`;
const beamFrag = `
uniform float uLen;
uniform float uPower;
varying float vM;
void main() {
  // Fuerte junto al arma, se pierde con la distancia y vuelve un poco cerca del punto.
  float a = exp(-vM / 7.0) * 0.85 + 0.12 * exp(-vM / 40.0) + 0.25 * smoothstep(uLen - 1.5, uLen, vM);
  gl_FragColor = vec4(1.0, 0.16, 0.08, a * uPower);
}`;
let dotTex;
function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.12, 'rgba(255,140,120,1)');
  r.addColorStop(0.3, 'rgba(255,40,20,.55)');
  r.addColorStop(1, 'rgba(255,0,0,0)');
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  dotTex = new T.CanvasTexture(c);
  dotTex.colorSpace = T.SRGBColorSpace;
  return dotTex;
}
export function makeLasers(scene) {
  const list = new Map(),
    up = V(0, 1, 0),
    dir = V();
  function make() {
    const beam = new T.Mesh(
      beamGeo,
      new T.ShaderMaterial({
        uniforms: { uLen: { value: 1 }, uPower: { value: 1 }, uW: { value: 0.004 } },
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    beam.frustumCulled = false;
    const dot = new T.Sprite(
      new T.SpriteMaterial({ map: dotTexture(), color: 0xff3020, blending: T.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    scene.add(beam, dot);
    return { beam, dot, seen: false };
  }
  return {
    // from y to en coordenadas del mundo. power: 0 a 1.
    set(key, from, to, power, cam, own = false) {
      let o = list.get(key);
      if (!o) list.set(key, (o = make()));
      o.seen = true;
      const len = Math.max(0.01, from.distanceTo(to));
      dir.subVectors(to, from).divideScalar(len);
      o.beam.position.copy(from);
      o.beam.quaternion.setFromUnitVectors(up, dir);
      // El propio se ve más fino: está pegado a la cámara.
      o.beam.scale.set(1, len, 1);
      o.beam.material.uniforms.uW.value = own ? 0.0022 : 0.004;
      o.beam.material.uniforms.uLen.value = len;
      o.beam.material.uniforms.uPower.value = power * (own ? 0.55 : 1);
      o.beam.visible = own && power > 0.01;
      // El punto se apoya un poco antes de la superficie y nunca se achica del todo.
      o.dot.position.copy(to).addScaledVector(dir, -0.025);
      const far = o.dot.position.distanceTo(cam.position),
        s = Math.max(0.05, far * 0.0085) * (0.85 + 0.15 * Math.random());
      o.dot.scale.set(s, s, 1);
      o.dot.material.opacity = power;
      o.dot.visible = power > 0.01 && len < 299;
    },
    sweep() {
      for (const o of list.values()) {
        if (!o.seen) o.beam.visible = o.dot.visible = false;
        o.seen = false;
      }
    },
    clear() {
      for (const o of list.values()) o.beam.visible = o.dot.visible = false;
    },
  };
}

// ---------- Ocular de la mira 2× ----------
// Muestra la imagen aumentada (otra cámara dibujada en una textura) con el retículo,
// viñeta en el borde y el vidrio oscuro cuando el ojo no está en el ocular.
export function scopeLensMaterial() {
  return new T.ShaderMaterial({
    uniforms: { map: { value: null }, uOn: { value: 0 },uFour:{value:0} },
    vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform sampler2D map;
uniform float uOn;uniform float uFour;
varying vec2 vUv;
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  vec3 c = uOn > 0.001 ? texture2D(map, vUv).rgb : vec3(0.0);
  // Viñeta del tubo y el anillo de aberración en el borde
  c *= smoothstep(1.0, 0.68, r);
  c += vec3(0.16, 0.06, 0.22) * smoothstep(0.82, 0.97, r) * smoothstep(1.0, 0.95, r) * 0.6;
  // Retículo: postes gruesos afuera, hilos finos adentro y marcas de distancia abajo
  if(uFour>.5){
    vec2 q=abs(p);
    float ink=1.0-smoothstep(.001,.003,min(q.x,q.y));
    for(int j=1;j<8;j++){
      float v=.048*float(j),w=mod(float(j),2.)<.5?.023:.012;
      ink=max(ink,(1.-smoothstep(.001,.003,abs(q.x-v)))*step(q.y,w));
      ink=max(ink,(1.-smoothstep(.001,.003,abs(q.y-v)))*step(q.x,w));
    }
    c=mix(c,vec3(.008),ink);
    c=mix(c,vec3(1.,.095,.012),1.-smoothstep(.004,.008,length(p)));
  }else{
  float ink = 0.0;
  ink = max(ink, step(abs(p.y), 0.0028) * step(0.055, abs(p.x)));
  ink = max(ink, step(abs(p.y), 0.011) * step(0.3, abs(p.x)));
  ink = max(ink, step(abs(p.x), 0.0028) * step(p.y, -0.06));
  ink = max(ink, step(abs(p.x), 0.011) * step(0.3, p.y));
  ink = max(ink, step(abs(p.x), 0.0028) * step(0.055, p.y));
  for (int i = 0; i < 3; i++) {
    float y = -0.11 - 0.055 * float(i), w = 0.045 - 0.01 * float(i);
    ink = max(ink, step(abs(p.y - y), 0.0028) * step(abs(p.x), w));
  }
  c = mix(c, vec3(0.012), ink * 0.95);
  // Chevrón iluminado en el centro
  float d = min(seg(p, vec2(0.0), vec2(-0.034, -0.042)), seg(p, vec2(0.0), vec2(0.034, -0.042)));
  vec3 red = vec3(1.0, 0.22, 0.07);
  c = mix(c, red * 1.25, smoothstep(0.0075, 0.0035, d) * uOn);
  c += red * exp(-d * 90.0) * 0.35 * uOn;
  }
  // Sin el ojo en el ocular: vidrio oscuro con un reflejo
  vec3 glass = vec3(0.02, 0.025, 0.04) + vec3(0.55, 0.5, 0.45) * smoothstep(0.08, 0.0, abs(length(p - vec2(-0.08, 0.1)) - 0.24)) * step(p.x, -0.05) * 0.18;
  gl_FragColor = vec4(mix(glass, c, uOn), 1.0);
  #include <colorspace_fragment>
}`,
  });
}
