import {obstacleDistance} from './collision.js';
// Accesorios: silenciadores, láseres, linterna, agarres y miras (modelos de blender/accesorios.py).
// Se guardan como bits en un número (kit) que viaja al servidor y vuelve en el estado.
import * as T from 'three';
import { group, V } from './parts.js';
import { height, bounds, solids } from './map.js';

import { KIT, SUPP_STYLE, styleOf, cleanKit, cleanLoadout } from './shared.js';
export { cleanKit, cleanLoadout };
export const { SUPP, LASER, SCOPE, COMP, GRIP, EXT, BIPOD, TRACER, LIGHT, GREEN } = KIT;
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
const glow = (color, o = 1, map = null) =>
  new T.MeshBasicMaterial({ color, map, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false });

// ---------- Modelos ----------
const disc = (r, n, mat, x, y, z, name) => {
  const m = new T.Mesh(new T.CircleGeometry(r, n), mat);
  m.position.set(x, y, z);
  m.rotation.y = Math.PI; // mira hacia adelante
  if (name) m.name = name;
  return m;
};
// Lo que se enciende: lente y halo del láser, y vidrio de la linterna.
function emitters(root, { laser, green, lamp }) {
  if (laser) {
    const [x, y, z, r] = laser,
      c = green ? 0x35ff4a : 0xff3020,
      eye = disc(r, 16, glow(c), x, y, z, 'laserEye');
    eye.userData.green = !!green;
    root.add(eye, disc(r * 3, 16, glow(green ? 0x22ff3a : 0xff2a10, 0.6, dotTexture()), x, y, z - 0.0008, 'laserHalo'));
  }
  if (lamp) {
    const [x, y, z, r] = lamp;
    root.add(
      disc(r, 28, new T.MeshBasicMaterial({ map: glass(), transparent: true, opacity: 0.22, depthWrite: false }), x, y, z),
      disc(r * 0.98, 28, glow(0xfff4dc, 0.95), x, y, z - 0.0006, 'lampEye'),
      disc(r * 2.6, 28, glow(0xffe9c0, 0.55, dotTexture()), x, y, z - 0.0012, 'lampHalo'),
    );
  }
}
// Punto de las miras abiertas. win: medio ancho y medio alto del vidrio por donde se lo puede ver.
function reddot(root, kind, win) {
  const dot = group(),
    light = glow(kind === 'verde' ? 0x69ff76 : 0xff3214, 1);
  dot.name = 'holoDot';
  dot.userData.win = win;
  dot.position.set(0, 0.194, 0.039);
  if (kind === 'punto') {
    // Un punto rojo de verdad es chico, nítido y bien rojo: sumado al fondo se volvía una bola naranja.
    const red = new T.MeshBasicMaterial({ color: 0xff1c12, toneMapped: false, transparent: true, depthWrite: false }),
      hot = new T.MeshBasicMaterial({ color: 0xff8a7a, toneMapped: false, transparent: true, depthWrite: false }),
      halo = new T.Mesh(new T.CircleGeometry(0.0034, 24), glow(0xff1c12, 0.3, dotTexture())),
      core = new T.Mesh(new T.CircleGeometry(0.00105, 24), red),
      spark = new T.Mesh(new T.CircleGeometry(0.00042, 16), hot);
    core.renderOrder = 1;
    spark.renderOrder = 2;
    dot.add(halo, core, spark);
  }
  else {
    dot.add(new T.Mesh(new T.RingGeometry(0.008, 0.00865, 64), light), new T.Mesh(new T.CircleGeometry(0.0008, 16), light));
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2,
        m = new T.Mesh(new T.PlaneGeometry(0.003, 0.0006), light);
      m.rotation.z = a;
      m.position.set(0.009 * Math.cos(a), 0.009 * Math.sin(a), 0);
      dot.add(m);
    }
  }
  root.add(dot);
}
// Vidrio de un tubo: transparente al medio, con el tratamiento que se nota solo en el borde y un reflejo del cielo.
const vidrio = (() => {
  let tex;
  return () => {
    if (tex) return tex;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d'),
      r = x.createRadialGradient(128, 128, 60, 128, 128, 128);
    r.addColorStop(0, 'rgba(40,60,66,.05)');
    r.addColorStop(0.62, 'rgba(48,66,78,.1)');
    r.addColorStop(0.84, 'rgba(120,58,40,.26)');
    r.addColorStop(0.95, 'rgba(46,60,92,.5)');
    r.addColorStop(1, 'rgba(8,10,13,.95)');
    x.fillStyle = r;
    x.fillRect(0, 0, 256, 256);
    // Reflejo curvo arriba a la izquierda y su eco abajo.
    x.lineCap = 'round';
    x.filter = 'blur(3px)';
    x.strokeStyle = 'rgba(214,232,240,.3)';
    x.lineWidth = 9;
    x.beginPath();
    x.arc(128, 128, 101, Math.PI * 1.08, Math.PI * 1.42);
    x.stroke();
    x.strokeStyle = 'rgba(255,170,120,.16)';
    x.lineWidth = 6;
    x.beginPath();
    x.arc(128, 128, 96, Math.PI * 0.12, Math.PI * 0.34);
    x.stroke();
    tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };
})();
// Interior de un tubo óptico: negro mate con los anillos que matan los reflejos, apenas más claro en la boca de atrás.
function tubeInside(r, back, front, y) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const x = c.getContext('2d');
  for (let i = 0; i < 64; i++) {
    const v = Math.round(9 + (i % 8 === 0 ? 15 : 0) + 20 * Math.max(0, 1 - i / 9));
    x.fillStyle = `rgb(${v},${v},${v + 1})`;
    x.fillRect(0, i, 4, 1);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const geo = new T.CylinderGeometry(r, r, back - front, 44, 1, true);
  geo.rotateX(Math.PI / 2);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.BackSide })),
    // Escalón de atrás: del aro de la boca al tubo.
    lip = new T.Mesh(new T.RingGeometry(r, 0.0226, 44), new T.MeshBasicMaterial({ color: 0x101112 }));
  lip.position.z = (back - front) / 2;
  m.add(lip);
  m.position.set(0, y, (back + front) / 2);
  return m;
}
function tubeGlass(r, y, z) {
  const m = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({ map: vidrio(), transparent: true, depthWrite: false, side: T.DoubleSide }));
  m.position.set(0, y, z);
  return m;
}
function pane(geo, color, opacity, y, z, tilt = 0) {
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: T.DoubleSide }));
  m.position.set(0, y, z);
  m.rotation.x = tilt;
  return m;
}
const ocular = (r, z) => {
  const m = lens(r, z, 1, 0.92);
  m.name = 'scopeLens'; // en primera persona muestra la imagen aumentada (scopeLens en rifle.js)
  return m;
};
const TUBO = { r: 0.0175, back: 0.03, front: -0.071 }; // por dentro del modelo scTubo
// Vidrios, luces y retículos que se suman a cada modelo.
const EXTRAS = {
  laser0: (o) => emitters(o, { laser: [0.0525, 0.1005, -0.4126, 0.0052] }),
  laser1: (o) => emitters(o, { laser: [0.05, 0.0945, -0.4076, 0.006], green: true }),
  lamp: (o) => emitters(o, { lamp: [0.059, 0.089, -0.4348, 0.0157] }),
  combo: (o) => emitters(o, { laser: [0.0465, 0.1055, -0.4071, 0.0044], lamp: [0.0625, 0.0835, -0.4278, 0.0154] }),
  sc4: (o) => o.add(lens(0.0276, -0.1192, -1), ocular(0.0205, 0.0628)),
  scPrisma: (o) => o.add(lens(0.0276, -0.1192, -1), ocular(0.0205, 0.0628)),
  sc12: (o) => o.add(lens(0.0322, -0.2217, -1), ocular(0.028, 0.0845)),
  sc16: (o, detail) => (o.add(pane(new T.PlaneGeometry(0.056, 0.048), 0x66bdba, 0.105, 0.192, 0.01)), detail && reddot(o, 'rojo', [0.027, 0.021])),
  sc24: (o, detail) => (o.add(pane(new T.PlaneGeometry(0.063, 0.05), 0x66bdba, 0.105, 0.192, 0.01)), detail && reddot(o, 'verde', [0.031, 0.022])),
  scTubo: (o, detail) => (detail ? o.add(tubeInside(TUBO.r, TUBO.back, TUBO.front, 0.194), tubeGlass(TUBO.r, 0.194, TUBO.front)) : o.add(pane(new T.CircleGeometry(0.0222, 40), 0xc98a5a, 0.09, 0.194, -0.07)), detail && reddot(o, 'punto', [0.018, 0.018])),
  scReflex: (o, detail) => (o.add(pane(new T.PlaneGeometry(0.033, 0.037), 0x86b8c8, 0.1, 0.193, -0.0142, 0.05)), detail && reddot(o, 'punto', [0.0145, 0.015])),
};
const templates = {};
function piece(name, detail) {
  return (templates[name + (detail ? 1 : 0)] ??= (() => {
    const root = fromBlender(name, detail);
    EXTRAS[name]?.(root, detail);
    return root;
  })()).clone();
}
// Qué modelo va en cada lugar según el kit.
const FITS = [
  ['kit-supp', (k) => k & SUPP && 'supp' + styleOf(k, KIT.SV)],
  ['kit-comp', (k) => k & COMP && 'comp'],
  ['kit-laser', (k) => (k & LASER && k & LIGHT ? 'combo' : k & LIGHT ? 'lamp' : k & LASER && (k & GREEN ? 'laser1' : 'laser0'))],
  ['kit-grip', (k) => k & GRIP && 'grip' + styleOf(k, KIT.GV)],
  ['kit-bipod', (k) => k & BIPOD && 'bipod'],
  ['kit-scope', (k) => ({ 4: ['sc4', 'scPrisma'], 12: ['sc12'], 16: ['sc16', 'scTubo', 'scReflex'], 24: ['sc24'] })[k & 28]?.[styleOf(k, KIT.OV)]],
];

// Pone o saca los accesorios de un fusil hecho con rifle(). El fogonazo se corre a la
// punta del silenciador y se achica.
export function fitKit(gun, kit) {
  kit = cleanKit(kit);
  if (gun.userData.kit === kit) return;
  gun.userData.kit = kit;
  const detail = !!gun.userData.detail;
  for (const [name, pick] of FITS) {
    const want = pick(kit) || null;
    let node = gun.children.find((c) => c.name === name);
    if (node && want && node.userData.model !== want) {
      gun.remove(node);
      if (name === 'kit-bipod') gun.userData.legs = null;
      node = null;
    }
    if (!want) {
      if (node) node.visible = node.userData.fitted = false;
      continue;
    }
    if (!node) {
      node = piece(want, detail);
      node.name = name;
      node.userData.model = want;
      gun.add(node);
    }
    node.visible = node.userData.fitted = true;
  }
  const optics = kit & 28;
  const sight = gun.getObjectByName('sight');
  if (sight) sight.visible = !optics;
  const flash = gun.getObjectByName('flash');
  if (flash) {
    flash.userData.z ??= flash.position.z;
    flash.position.z = muzzleTip(kit) ?? flash.userData.z;
    flash.scale.setScalar(kit & SUPP ? 0.34 : kit & COMP ? 0.72 : 1);
  }
}
// Punta del cañón con lo que tenga puesto (null: la de fábrica).
export const muzzleTip = (kit) => (kit & SUPP ? SUPP_STYLE[styleOf(kit, KIT.SV)].tip : kit & COMP ? -0.672 : null);
export function laserOn(gun, on) {
  for (const n of ['laserEye', 'laserHalo', 'lampEye', 'lampHalo']) {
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
uniform vec3 uColor;
varying float vM;
void main() {
  // Fuerte junto al arma, se pierde con la distancia y vuelve un poco cerca del punto.
  float a = exp(-vM / 7.0) * 0.85 + 0.12 * exp(-vM / 40.0) + 0.25 * smoothstep(uLen - 1.5, uLen, vM);
  gl_FragColor = vec4(uColor, a * uPower);
}`;
let dotTex;
function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  // En blanco: el color lo pone cada láser (rojo o verde).
  r.addColorStop(0.12, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,.5)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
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
        uniforms: { uLen: { value: 1 }, uPower: { value: 1 }, uW: { value: 0.004 }, uColor: { value: new T.Color(1, 0.16, 0.08) } },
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
    set(key, from, to, power, cam, own = false, green = false) {
      let o = list.get(key);
      if (!o) list.set(key, (o = make()));
      o.seen = true;
      if (o.green !== green) {
        o.green = green;
        green ? o.beam.material.uniforms.uColor.value.setRGB(0.12, 1, 0.2) : o.beam.material.uniforms.uColor.value.setRGB(1, 0.16, 0.08);
        o.dot.material.color.set(green ? 0x3dff55 : 0xff3020);
      }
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

// ---------- Linterna ----------
// La propia ilumina de verdad con un foco, que entra en la escena recién cuando el arma lleva linterna:
// así el que no la usa no paga nada. La de los demás es un resplandor que encandila si apunta a la cámara.
export function makeTorch(scene) {
  const list = new Map(),
    to = V();
  let spot = null,
    glow_ = 20,
    level = 0;
  return {
    // El arma lleva linterna: deja el foco listo (apagado) para que prenderla no trabe el juego.
    ready(on) {
      if (on && !spot) {
        spot = new T.SpotLight(0xfff0d6, 0, 46, 0.36, 1, 1.45);
        spot.castShadow = false;
        scene.add(spot, spot.target);
      } else if (!on && spot) {
        scene.remove(spot, spot.target);
        spot.dispose();
        spot = null;
        level = 0;
      }
    },
    own(on, from, dir, dt, reach = 30) {
      if (!spot) return;
      level += ((on ? 1 : 0) - level) * (1 - Math.exp(-dt * 34));
      // La vista se acomoda: contra una pared cercana no encandila al que la lleva.
      if (on) glow_ += (Math.min(80, 5 + 4.2 * reach) - glow_) * (1 - Math.exp(-dt * 9));
      spot.intensity = glow_ * level;
      if (!on) return;
      spot.position.copy(from);
      spot.target.position.copy(from).addScaledVector(dir, 8);
      spot.target.updateMatrixWorld();
    },
    glare(key, from, dir, cam) {
      let o = list.get(key);
      if (!o) {
        o = new T.Sprite(new T.SpriteMaterial({ map: dotTexture(), color: 0xfff1d8, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
        scene.add(o);
        list.set(key, o);
      }
      o.userData.seen = true;
      to.subVectors(cam.position, from);
      const far = to.length(),
        face = Math.max(0, to.dot(dir) / (far || 1));
      // De costado se ve apenas la lente prendida; de frente, encandila.
      const hard = Math.pow(face, 14),
        s = (0.12 + 0.75 * hard) * Math.max(0.7, Math.min(5, far * 0.09));
      o.position.copy(from).addScaledVector(dir, 0.03);
      o.scale.set(s, s, 1);
      o.material.opacity = 0.35 * Math.pow(face, 2) + 0.65 * hard;
      o.visible = face > 0.05 && far < 260;
    },
    sweep() {
      for (const [key, o] of list) {
        if (!o.userData.seen) {
          scene.remove(o);
          o.material.dispose();
          list.delete(key);
        }
        o.userData.seen = false;
      }
    },
  };
}

// ---------- Ocular de la mira 2× ----------
// Muestra la imagen aumentada (otra cámara dibujada en una textura) con el retículo,
// viñeta en el borde y el vidrio oscuro cuando el ojo no está en el ocular.
export function scopeLensMaterial() {
  return new T.ShaderMaterial({
    uniforms: { map: { value: null }, uOn: { value: 0 }, uFour: { value: 0 }, uRaw: { value: 0 }, uTubo: { value: 0 }, uCaida: { value: 0 } },
    vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform sampler2D map;
uniform float uTubo;uniform float uCaida;uniform float uOn;uniform float uFour;uniform float uRaw;
varying vec2 vUv;
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  vec3 c = uOn > 0.001 ? texture2D(map, vUv).rgb : vec3(0.0);
  // En el celular la imagen llega ya pasada a color de pantalla (main.js, scopeTarget).
  if (uRaw > 0.5) c = mix(c * 0.0773993808, pow(c * 0.9478672986 + 0.0521327014, vec3(2.4)), step(vec3(0.04045), c));
  // Viñeta del tubo y el anillo de aberración en el borde
  c *= smoothstep(1.0, 0.68, r);
  c += vec3(0.16, 0.06, 0.22) * smoothstep(0.82, 0.97, r) * smoothstep(1.0, 0.95, r) * 0.6;
  // Retículo: postes gruesos afuera, hilos finos adentro y marcas de distancia abajo
  if (uTubo > .5) {
    // Lanzacohetes: el cohete cae mucho. Una raya por distancia (50, 100, 150, 200 y 300 m) en el lugar exacto.
    // El trazo nunca baja de un píxel: en un teléfono la lente mide poco.
    float t = max(.0024, fwidth(p.y) * .6);
    float ink = step(abs(p.x), t) * step(p.y, -.02) * step(-uCaida * 300. - .01, p.y);
    ink = max(ink, step(abs(p.y), t) * step(.06, abs(p.x)));
    ink = max(ink, step(abs(p.x), t) * step(.06, p.y));
    ink = max(ink, max(step(abs(p.y), .01) * step(.3, abs(p.x)), step(abs(p.x), .01) * step(.3, p.y)));
    for (int j = 0; j < 5; j++) {
      float m = j < 4 ? 50. * float(j + 1) : 300., w = j == 1 || j > 2 ? .07 : .035;
      ink = max(ink, step(abs(p.y + uCaida * m), t) * step(abs(p.x), w));
    }
    c = mix(c, vec3(.01), ink * .95);
    c = mix(c, vec3(.35, 1., .3), 1. - smoothstep(.007, .012, r * .5));
  }else if(uFour>.5){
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
