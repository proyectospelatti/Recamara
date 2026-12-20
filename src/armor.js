// Blindado de orugas con torreta. Frente hacia -Z, como el 4×4.
import * as T from 'three';
import { parts, group, rad, shadow, label } from './parts.js';
import { tilt, weather, char } from './jeep.js';
import { CANNON } from './shared.js';

const black = 0x1d201d,
  steel = 0x5c5e55,
  dark = 0x34362f,
  rubber = 0x262723;
let treadTex = null;
const cache = [];

// Textura de eslabones de oruga: zapatas con grampas y huecos. Se desplaza al avanzar.
function tread() {
  if (treadTex) return treadTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#2a2b27';
  x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 8; i++) {
    const y = i * 16;
    x.fillStyle = '#4a4b44';
    x.fillRect(2, y + 2, 60, 10);
    x.fillStyle = '#5f6057';
    x.fillRect(4, y + 3, 56, 3);
    x.fillStyle = '#1a1b18';
    x.fillRect(28, y + 4, 8, 6);
    x.fillRect(0, y + 13, 64, 2);
  }
  treadTex = new T.CanvasTexture(c);
  treadTex.colorSpace = T.SRGBColorSpace;
  treadTex.wrapS = treadTex.wrapT = T.RepeatWrapping;
  treadTex.anisotropy = 4;
  return treadTex;
}

function build(team) {
  const v = group(),
    { b, rod, ring, e, end } = parts(),
    olive = team ? 0x8c7650 : 0x4f563e,
    lit = team ? 0xa89068 : 0x666d51,
    flag = team ? 0xdb7d36 : 0x509cb6;
  v.add(shadow(4.2, 8.2));
  // Casco bajo: frente largo muy inclinado con nervios rompeolas, laterales verticales,
  // techo con escotillas de la tropa y portones traseros con depósitos.
  b(dark, [0, 0.72, 0.1], [2.3, 0.5, 6.0]);
  b(olive, [0, 1.22, 0.55], [2.62, 0.6, 4.9], null, 0.03); // laterales y techo
  b(olive, [0, 1.05, -2.6], [2.5, 0.12, 1.75], [0.36, 0, 0], 0.02); // glacis largo
  b(olive, [0, 0.72, -3.28], [2.4, 0.42, 0.14], [-0.9, 0, 0], 0.02); // frente inferior
  for (let i = 0; i < 4; i++) b(lit, [0, 1.06 - i * 0.14, -2.0 - i * 0.38], [2.3, 0.035, 0.06], [0.36, 0, 0]); // nervios
  b(olive, [0, 1.53, 1.0], [2.62, 0.08, 3.9], null, 0.02); // techo
  b(olive, [0, 1.15, 3.04], [2.5, 0.78, 0.1], [-0.12, 0, 0], 0.02); // trasera inclinada
  // Escotilla y periscopios del conductor (adelante, izquierda) y rejillas del motor (derecha)
  b(dark, [-0.62, 1.36, -1.72], [0.6, 0.06, 0.6], [0.36, 0, 0], 0.03);
  for (let i = 0; i < 3; i++) b(0x5d8fa6, [-0.8 + i * 0.18, 1.44, -1.98], [0.12, 0.05, 0.03], [0.36, 0, 0]);
  for (let i = 0; i < 7; i++) b(black, [0.38 + i * 0.1, 1.27, -1.95 + i * 0.0], [0.05, 0.02, 0.75], [0.36, 0, 0]);
  // Escotillas de la tropa en el techo, detrás de la torreta
  for (const x of [-0.5, 0.5]) for (const z of [1.65, 2.4]) b(lit, [x, 1.58, z], [0.7, 0.04, 0.6], null, 0.02);
  for (const s of [-1, 1]) {
    // Faldones finos sobre las orugas, dejan ver la mitad de las ruedas
    b(olive, [s * 1.56, 1.1, 0.1], [0.07, 0.4, 6.1], null, 0.015);
    for (let i = 0; i < 6; i++) b(dark, [s * 1.6, 1.24, -2.45 + i * 1.0], [0.015, 0.04, 0.04]);
    b(lit, [s * 1.56, 1.31, 0.1], [0.09, 0.04, 6.12]);
    // Troneras de tiro a los lados del compartimento de la tropa
    for (const z of [0.9, 1.6, 2.3]) {
      rod(dark, [s * 1.3, 1.36, z], [s * 1.33, 1.36, z], 0.07, 0.07, 10);
      rod(black, [s * 1.33, 1.36, z], [s * 1.34, 1.36, z], 0.035, 0.035, 8);
    }
    // Faros blindados y ganchos de remolque
    b(dark, [s * 0.95, 1.28, -2.05], [0.2, 0.14, 0.14], [0.36, 0, 0], 0.03);
    rod(0xe8e0bf, [s * 0.95, 1.29, -2.12], [s * 0.95, 1.29, -2.14], 0.05);
    b(black, [s * 0.75, 0.62, -3.38], [0.14, 0.16, 0.18]);
    // Portones traseros con depósito de combustible abultado
    b(olive, [s * 0.5, 1.12, 3.12], [0.78, 0.66, 0.16], [-0.12, 0, 0], 0.06);
    b(dark, [s * 0.86, 1.15, 3.13], [0.05, 0.6, 0.08], [-0.12, 0, 0]);
    // Cajas de herramientas sobre los guardabarros
    b(dark, [s * 1.2, 1.36, -0.6], [0.36, 0.2, 1.4], null, 0.02);
    // Luces traseras
    b(0xa43a26, [s * 1.1, 1.36, 3.08], [0.12, 0.08, 0.03]);
  }
  // Escape y cable de remolque enrollado
  rod(black, [1.15, 1.22, -0.2], [1.25, 1.22, 0.4], 0.07);
  ring(black, [-1.35, 1.48, 0.3], 0.22, 0.035, [rad, 0, 0], 16);
  const hull = end();
  weather(hull.geometry);
  v.add(hull);

  // Tren de rodaje: ruedas de apoyo, rueda motriz adelante y tensora atrás
  const wheels = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const { rod: r, end: done } = parts();
      r(rubber, [-0.2, 0, 0], [0.2, 0, 0], 0.33, 0.33, 18);
      r(steel, [-0.22, 0, 0], [0.22, 0, 0], 0.16, 0.16, 12);
      const w = done(true);
      w.position.set(s * 1.28, 0.38, -2.3 + i * 0.92);
      w.name = 'wheel';
      v.add(w);
      wheels.push(w);
    }
    // Rodillos de retorno que sostienen la oruga arriba
    for (const z of [-1.5, 0, 1.5]) {
      const { rod: r3, end: done } = parts();
      r3(steel, [-0.14, 0, 0], [0.14, 0, 0], 0.09, 0.09, 10);
      const w = done(true);
      w.position.set(s * 1.28, 0.86, z);
      w.name = 'wheel';
      v.add(w);
    }
    // Rueda motriz dentada adelante
    {
      const { rod: r4, b: b4, end: done } = parts();
      r4(steel, [-0.18, 0, 0], [0.18, 0, 0], 0.3, 0.3, 16);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        b4(dark, [0, 0.33 * Math.cos(a), 0.33 * Math.sin(a)], [0.3, 0.08, 0.06], [a, 0, 0]);
      }
      const w = done(true);
      w.position.set(s * 1.28, 0.62, -3.0);
      w.name = 'wheel';
      v.add(w);
    }
    for (const [z, y, r] of [[3.0, 0.6, 0.28]]) {
      const { rod: r2, ring: rg, end: done } = parts();
      r2(steel, [-0.2, 0, 0], [0.2, 0, 0], r, r, 14);
      rg(dark, [s * 0.21, 0, 0], r * 0.75, 0.04, [0, rad, 0], 12);
      const w = done(true);
      w.position.set(s * 1.28, y, z);
      w.name = 'wheel';
      v.add(w);
    }
  }
  // Orugas: cinta superior e inferior y tramos inclinados, con la textura de eslabones
  const mat = new T.MeshStandardMaterial({ map: tread(), roughness: 0.9, metalness: 0.25, color: 0xbab6a6 });
  const belts = [];
  for (const s of [-1, 1]) {
    const belt = new T.Group();
    belt.name = 'track';
    const seg = (len, y, z, rx) => {
      const m = new T.Mesh(new T.BoxGeometry(0.52, 0.06, len), mat);
      m.position.set(s * 1.28, y, z);
      m.rotation.x = rx;
      m.castShadow = m.receiveShadow = true;
      // Repetición de la textura según el largo del tramo
      const uv = m.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 1.4);
      belt.add(m);
    };
    seg(5.7, 0.04, 0, 0);
    seg(5.8, 0.92, 0, 0);
    seg(0.95, 0.5, -3.08, 1.05);
    seg(0.95, 0.48, 3.08, -1.05);
    v.add(belt);
    belts.push(belt);
  }
  v.userData.treadMat = mat;

  // Torreta: gira sobre el centro del casco
  const turret = group();
  turret.name = 'turret';
  turret.position.set(0, 1.62, 0);
  {
    const { b: tb, rod: tr, ring: tg, end: te } = parts();
    tb(olive, [0, 0.28, 0.15], [1.9, 0.56, 2.3], null, 0.05);
    tb(lit, [0, 0.62, 0.2], [1.7, 0.12, 1.9], null, 0.03);
    tb(olive, [0, 0.3, -1.0], [1.6, 0.46, 0.5], [0.35, 0, 0], 0.04); // frente inclinado
    tb(olive, [0, 0.36, 1.45], [1.7, 0.5, 0.7], null, 0.04); // caja trasera
    tb(dark, [0, 0.22, 1.82], [1.6, 0.05, 0.05]);
    for (const s of [-1, 1]) {
      tb(olive, [s * 0.98, 0.3, 0.1], [0.12, 0.5, 2.1], [0, 0, s * 0.18], 0.03);
      // Lanzagranadas de humo
      for (let i = 0; i < 3; i++) tr(dark, [s * 0.95, 0.52, -0.55 + i * 0.16], [s * 1.2, 0.68, -0.62 + i * 0.16], 0.055);
      tb(flag, [s * 1.07, 0.3, 0.6], [0.02, 0.22, 0.6]);
    }
    // Escotilla del comandante, periscopios y mira
    tr(dark, [-0.45, 0.68, 0.55], [-0.45, 0.78, 0.55], 0.34, 0.36, 16);
    tb(olive, [-0.45, 0.83, 0.55], [0.6, 0.05, 0.6], null, 0.02);
    for (let i = 0; i < 4; i++) tb(0x6f8590, [-0.45 + Math.cos(i * 1.57) * 0.3, 0.86, 0.55 + Math.sin(i * 1.57) * 0.3], [0.14, 0.08, 0.06], [0, i * 1.57, 0]);
    tb(dark, [0.5, 0.78, -0.35], [0.38, 0.32, 0.44], null, 0.03);
    tb(0x5d8fa6, [0.5, 0.8, -0.58], [0.3, 0.14, 0.02]);
    tr(black, [0.75, 0.66, 1.5], [0.8, 2.5, 1.62], 0.014, 0.006, 6); // antena
    // Lanzamisiles antitanque sobre el techo y proyector infrarrojo
    tb(dark, [0.35, 0.76, 0.1], [0.12, 0.14, 0.2]);
    tr(olive, [0.35, 0.92, 0.9], [0.35, 0.92, -0.55], 0.085, 0.085, 14);
    tr(dark, [0.35, 0.92, -0.56], [0.35, 0.92, -0.6], 0.075, 0.075, 14);
    tb(dark, [-0.48, 0.45, -1.05], [0.22, 0.22, 0.14], null, 0.03);
    tr(0x8a2a2a, [-0.48, 0.45, -1.12], [-0.48, 0.45, -1.13], 0.08, 0.08, 12);
    tg(dark, [0, 0.02, 0.1], 1.0, 0.05, [rad, 0, 0], 28); // anillo
    const shell = te();
    weather(shell.geometry, 1.62);
    turret.add(shell);
  }
  // Cañón: pivote al frente de la torreta, a la altura del eje
  const gun = group();
  gun.name = 'gun';
  gun.position.set(0, CANNON.pivot - 1.62, -0.9);
  {
    const { b: gb, rod: gr, end: ge } = parts();
    gb(olive, [0, 0, -0.1], [0.62, 0.42, 0.42], null, 0.05); // mantelete
    gr(dark, [0.28, -0.06, -0.25], [0.28, -0.06, -0.6], 0.035); // coaxial
    const mount = ge();
    gun.add(mount);
  }
  const tube = group();
  tube.name = 'tube';
  {
    const { rod: r, b: bb, end: done } = parts();
    r(steel, [0, 0, -0.2], [0, 0, -2.4], 0.075, 0.068, 14);
    r(dark, [0, 0, -1.2], [0, 0, -1.55], 0.1, 0.1, 14); // evacuador de humos
    bb(dark, [0, 0, -2.5], [0.2, 0.16, 0.26]); // freno de boca
    for (const s of [-1, 1]) bb(black, [s * 0.1, 0, -2.5], [0.02, 0.1, 0.16]);
    tube.add(done(true));
  }
  gun.add(tube);
  turret.add(gun);
  v.add(turret);
  for (const z of [3.21]) {
    const plate = label(team ? 'B2 • 08' : 'B1 • 05');
    plate.scale.set(0.6, 0.12, 1);
    plate.position.set(0, 1.25, z);
    v.add(plate);
  }
  return v;
}

export function armor(team) {
  const src = (cache[team] ??= build(team));
  const v = src.clone();
  // Cada blindado necesita su propia textura de oruga para que se desplace por separado.
  const mat = src.userData.treadMat.clone();
  mat.map = src.userData.treadMat.map.clone();
  mat.map.needsUpdate = true;
  v.traverse((o) => {
    if (o.isMesh && o.material === src.userData.treadMat) o.material = mat;
  });
  v.userData = { treadMat: mat, recoil: 0 };
  return v;
}

export function updateArmor(obj, v, dt) {
  obj.visible = true;
  char(obj, v.hp <= 0);
  const u = obj.userData;
  let [pitch, roll] = tilt(v, 2.6);
  const speed = v.speed || 0,
    accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  if (u.pitch === undefined) Object.assign(u, { pitch, roll, y: v.y, kick: 0, kv: 0, track: 0 });
  // Casco pesado: la suspensión responde más lento y cabecea al acelerar, frenar y disparar.
  const squat = T.MathUtils.clamp(accel * 0.008, -0.06, 0.06);
  u.kv += (-60 * u.kick - 9 * u.kv) * dt;
  u.kick += u.kv * dt;
  const k = 1 - Math.exp(-dt * 4.5);
  u.pitch += (pitch + squat - u.pitch) * k;
  u.roll += (roll - u.roll) * k;
  u.y += (v.y - u.y) * (1 - Math.exp(-dt * 10));
  obj.position.set(v.x, u.y + 0.02 - (v.hp <= 0 ? 0.15 : 0), v.z);
  obj.rotation.set(u.pitch + u.kick, v.yaw, u.roll, 'YXZ');
  const turret = obj.getObjectByName('turret'),
    gun = obj.getObjectByName('gun'),
    tube = obj.getObjectByName('tube');
  turret.rotation.y = v.ty || 0;
  gun.rotation.x = v.tp || 0;
  // Retroceso del tubo: golpe atrás y vuelta lenta.
  u.recoil = Math.max(0, (u.recoil || 0) - dt * 1.6);
  tube.position.z = 0.42 * Math.pow(u.recoil, 2.2);
  // Orugas y ruedas: avanzan con la velocidad; al girar quieto, cada lado va al revés.
  const spin = (v.steer || 0) * 1.6;
  u.track += speed * dt;
  u.left = (u.left || 0) + (speed + spin) * dt;
  u.right = (u.right || 0) + (speed - spin) * dt;
  u.treadMat.map.offset.y = (u.left + u.right) * 0.5 * 1.4;
  for (const m of obj.children) if (m.name === 'wheel') m.rotation.x -= ((m.position.x < 0 ? speed + spin : speed - spin) * dt) / 0.33;
}
// Disparo del cañón: retroceso del tubo y sacudida del casco.
export function fireArmor(obj) {
  const u = obj.userData;
  u.recoil = 1;
  u.kv = (u.kv || 0) + 0.9;
}
