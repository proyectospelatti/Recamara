import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor, V } from './parts.js';
import { loose, rubber, weather, updateJeep, turn, bent, bar, sheet, cut, rounded, rib, pack, bedroll, lamp, shackle, flap, jerry, ammoBox, winch, solid } from './jeep.js';
import { plate, loft, crown, wing } from './bodywork.js';
import { sleeve } from './sleeve.js';
import { cloth } from './gloves.js';
import { hull, wheel } from './livianos.js';
import { HMG, LOOSE } from './shared.js';
// Camioneta 4×4 de cabina simple levantada, con una ametralladora pesada 12,7 sobre pedestal en
// la caja. Frente hacia -Z; ejes a z = ±1,575. Diseño propio, con las proporciones de una pickup real.
const AXLE = 1.575,
  black = 0x1b1e1d,
  dark = 0x2c2e2b,
  steel = 0x757a74,
  worn = 0x8d9189,
  gunmetal = 0x2b2f31,
  parked = 0x3d4240;
const cache = [];

// Ametralladora pesada: cajón de mecanismos, camisa perforada, caño largo con freno de boca, cinta
// y cajón de munición. Origen en el muñón; el caño va hacia -Z.
export function heavyGun(name = 'gun') {
  const g = group();
  g.name = name;
  const { b, e, rod, ring, end } = parts(1);
  // Cajón con tapa de alimentación, bisagra y remaches
  b(gunmetal, [0, 0, 0.03], [0.105, 0.135, 0.56], null, 0.008);
  b(parked, [0, 0.078, -0.03], [0.098, 0.034, 0.34], null, 0.012);
  b(gunmetal, [0, 0.096, -0.12], [0.05, 0.014, 0.12], null, 0.005);
  rod(steel, [-0.055, 0.074, -0.205], [0.055, 0.074, -0.205], 0.011, 0.011, 8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) rod(steel, [s * 0.052, -0.045, -0.2 + i * 0.09], [s * 0.0575, -0.045, -0.2 + i * 0.09], 0.008, 0.007, 7);
    b(parked, [s * 0.055, 0.02, 0.1], [0.008, 0.05, 0.3]);
  }
  // Manija de carga a la derecha y placa trasera
  rod(steel, [0.055, 0.02, 0.05], [0.13, 0.02, 0.05], 0.011, 0.011, 8);
  e(black, [0.135, 0.02, 0.05], [0.02, 0.02, 0.02]);
  b(parked, [0, 0, 0.32], [0.115, 0.145, 0.03], null, 0.006);
  // Empuñaduras dobles con el gatillo de mariposa en el medio
  for (const s of [-1, 1]) {
    rod(gunmetal, [s * 0.045, 0.055, 0.33], [s * 0.095, 0.062, 0.43], 0.011, 0.011, 8);
    rod(gunmetal, [s * 0.045, -0.05, 0.33], [s * 0.095, -0.062, 0.43], 0.011, 0.011, 8);
    rod(0x4a3524, [s * 0.095, -0.062, 0.43], [s * 0.095, 0.062, 0.43], 0.019, 0.019, 12);
    for (const y of [-0.064, 0.064]) rod(gunmetal, [s * 0.095, y - 0.004, 0.43], [s * 0.095, y + 0.004, 0.43], 0.0205, 0.0205, 12);
  }
  b(steel, [0, 0.005, 0.355], [0.07, 0.03, 0.014], null, 0.004);
  // Camisa perforada y caño pesado
  rod(gunmetal, [0, 0.005, -0.25], [0, 0.005, -0.31], 0.052, 0.046, 16);
  rod(parked, [0, 0.005, -0.3], [0, 0.005, -0.62], 0.041, 0.041, 16);
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (k % 2) * 0.39,
        z = -0.345 - k * 0.075,
        c = Math.cos(a),
        s = Math.sin(a);
      rod(0x0b0d0d, [c * 0.0405, 0.005 + s * 0.0405, z], [c * 0.0418, 0.005 + s * 0.0418, z], 0.0125, 0.0125, 9);
    }
  ring(steel, [0, 0.005, -0.622], 0.038, 0.006, [0, 0, 0], 18);
  rod(gunmetal, [0, 0.005, -0.6], [0, 0.005, -1.4], 0.024, 0.02, 16);
  for (let i = 0; i < 9; i++) ring(gunmetal, [0, 0.005, -0.68 - i * 0.026], 0.0245, 0.0035, [0, 0, 0], 14);
  // Asa de transporte
  rod(steel, [0.02, 0.03, -0.66], [0.07, 0.085, -0.66], 0.007, 0.007, 7);
  rod(0x4a3524, [0.07, 0.085, -0.72], [0.07, 0.085, -0.6], 0.014, 0.014, 10);
  // Freno de boca con ventanas
  rod(gunmetal, [0, 0.005, -1.38], [0, 0.005, -HMG.muzzle], 0.031, 0.033, 14);
  for (const z of [-1.42, -1.465]) for (const s of [-1, 1]) b(0x0b0d0d, [s * 0.029, 0.005, z], [0.012, 0.03, 0.022]);
  rod(0x070808, [0, 0.005, -HMG.muzzle - 0.001], [0, 0.005, -HMG.muzzle - 0.002], 0.013, 0.013, 12);
  // Alza circular tipo antiaérea adelante y ocular atrás, sobre la línea de mira (y = HMG.up)
  const up = HMG.up;
  rod(gunmetal, [0, 0.085, -0.2], [0, up - 0.062, -0.2], 0.007, 0.007, 7);
  ring(black, [0, up, -0.2], 0.062, 0.0032, [0, 0, 0], 32);
  ring(black, [0, up, -0.2], 0.026, 0.0018, [0, 0, 0], 24);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a);
    rod(black, [c * 0.026, up + s * 0.026, -0.2], [c * 0.062, up + s * 0.062, -0.2], 0.0016, 0.0016, 5);
  }
  e(0xe8b04a, [0, up, -0.2], [0.0028, 0.0028, 0.0028], null, 8);
  for (const s of [-1, 1]) rod(gunmetal, [s * 0.03, 0.09, 0.2], [s * 0.03, up - 0.03, 0.2], 0.005, 0.005, 6);
  rod(gunmetal, [-0.03, up - 0.035, 0.2], [0.03, up - 0.035, 0.2], 0.005, 0.005, 6);
  // Cajón de munición a la izquierda, sobre su bandeja, con la cinta que entra al mecanismo
  b(0x4d5237, [-0.225, -0.075, 0.0], [0.16, 0.21, 0.31], null, 0.012);
  b(0x3f442d, [-0.225, 0.034, 0.0], [0.168, 0.018, 0.318], null, 0.006);
  b(0xc9b468, [-0.306, -0.07, 0.0], [0.002, 0.03, 0.17]);
  b(gunmetal, [-0.14, -0.13, 0.0], [0.24, 0.014, 0.12]);
  for (let i = 0; i < 9; i++) {
    const u = i / 8,
      x = -0.2 + u * 0.155,
      y = 0.045 + 0.055 * Math.sin(u * Math.PI * 0.62);
    rod(0xb98a3c, [x, y, 0.055], [x, y, -0.03], 0.0105, 0.0105, 8);
    rod(0xa3603a, [x, y, -0.03], [x, y, -0.085], 0.0085, 0.002, 8);
    b(0x33372f, [x, y, 0.02], [0.014, 0.024, 0.02]);
  }
  const m = end('steel');
  m.name = 'heavy';
  g.add(m);
  const flash = group();
  flash.name = 'muzzle';
  flash.position.set(0, 0.005, -HMG.muzzle);
  g.add(flash);
  return g;
}

export function truck(team) {
  if (cache[team]) return cache[team].clone();
  const v = group(),
    { b, rod, end, add } = parts(1);
  v.add(shadow(3.5, 7.5));
  hull(v, 'truck', team, weather);
  // Pedestal: base abulonada, columna con refuerzos y muñón
  const pz = HMG.z;
  b(gunmetal, [0, 0.968, pz], [0.52, 0.024, 0.52], null, 0.006);
  for (const x of [-1, 1]) for (const z of [-1, 1]) rod(steel, [x * 0.21, 0.98, pz + z * 0.21], [x * 0.21, 1.0, pz + z * 0.21], 0.02, 0.02, 6);
  turn(add, gunmetal, [[0, 0.1], [0.018, 0.1], [0.034, 0.078], [0.45, 0.07], [0.455, 0.077], [0.485, 0.077], [0.49, 0.068], [0.95, 0.058], [0.98, 0.058]], [0, 0.97, pz], [0, 1, 0], 16);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    // Cartela triangular con el canto curvo y un agujero que la aliviana
    cut(add, gunmetal, (q) => {
      q.moveTo(0.05, 0);
      q.lineTo(0.25, 0);
      q.lineTo(0.25, 0.03);
      q.quadraticCurveTo(0.11, 0.09, 0.065, 0.42);
      q.lineTo(0.05, 0.42);
      const o = new T.Path();
      o.absarc(0.112, 0.07, 0.024, 0, Math.PI * 2, true);
      q.holes.push(o);
    }, 0.018, 0.003, [0, 0.978, pz], [0, -a, 0], 4);
  }
  turn(add, steel, [[0, 0.058], [0.008, 0.08], [0.02, 0.086], [0.045, 0.086], [0.055, 0.08], [0.06, 0]], [0, 1.93, pz], [0, 1, 0], 20);
  bent(add, steel, [[0.08, 1.96, pz], [0.15, 1.96, pz], [0.165, 1.9, pz]], 0.009, 7, 0.03, false, 3);
  // Carga: cajones de munición, bidones y lona atada contra la compuerta y la cabina
  const wood = 0x6f5a3c;
  ammoBox(add, 0x4d5237, 0x3f442d, [0.66, 1.052, 2.38], [0.24, 0.2, 0.32]);
  loose(v, team, LOOSE.truck, 4, ({ add, b }) => {
    ammoBox(add, 0x4d5237, 0x3f442d, [-0.66, 1.052, 2.38], [0.24, 0.2, 0.32]);
    b(0xc9b468, [-0.66, 1.085, 2.216], [0.13, 0.03, 0.002]);
  });
  loose(v, team, LOOSE.truck, 3, ({ add }) => ammoBox(add, 0x4d5237, 0x3f442d, [0.65, 1.266, 2.4], [0.17, 0.17, 0.27], 0.18));
  // Cajón de madera: tablas separadas, listones clavados y agarraderas de soga
  loose(v, team, LOOSE.truck, 2, ({ add, b }) => {
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) b(i % 2 ? wood : 0x675337, [-0.62 + s * 0.165, 0.99 + i * 0.075, 0.72], [0.018, 0.07, 0.4]);
    for (const s of [-1, 1]) b(i % 2 ? 0x675337 : wood, [-0.62, 0.99 + i * 0.075, 0.72 + s * 0.193], [0.31, 0.07, 0.016]);
    b(i % 2 ? 0x775f3f : wood, [-0.62 + (i - 1) * 0.119, 1.187, 0.72], [0.114, 0.018, 0.41]);
  }
  b(0x3a2f20, [-0.62, 1.06, 0.72], [0.32, 0.2, 0.375]);
  for (const z of [0.6, 0.84]) {
    b(0x52422c, [-0.62, 1.2, z], [0.35, 0.014, 0.045]);
    for (const s of [-1, 1]) b(0x52422c, [-0.62 + s * 0.18, 1.07, z], [0.014, 0.23, 0.045]);
  }
  bent(add, 0xa08c62, [[-0.69, 1.1, 0.927], [-0.68, 1.055, 0.945], [-0.56, 1.055, 0.945], [-0.55, 1.1, 0.927]], 0.009, 6, 0.04, false, 3);
  });
  [0.52, 0.7].forEach((x, i) => loose(v, team, LOOSE.truck, i, ({ add }) => jerry(add, team ? 0x7d6b47 : 0x474e36, [x, 1.182, 0.67], 0.32, 0.46, 0.155, rad)));
  // Vainas servidas en el piso
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      r = 0.24 + 0.021 * i,
      x = Math.cos(a) * r * 0.85 + 0.05,
      z = pz + Math.sin(a) * r;
    rod(0xb98a3c, [x, 0.972, z], [x + 0.075 * Math.cos(i * 1.7), 0.972, z + 0.075 * Math.sin(i * 1.7)], 0.0105, 0.0105, 7);
  }
  // Lo atornillado al piso de la caja: pedestal, munición y vainas servidas
  const fixed = end('metal');
  weather(fixed.geometry);
  fixed.name = 'body';
  fixed.userData.dents = true;
  v.add(fixed);
  // Lona y red enrolladas (malla mate aparte)
  {
    const { add: ca, end: ce } = parts(1),
      net = team ? 0x85754f : 0x4b5238;
    loose(v, team, LOOSE.truck, 5, ({ add: ca }) => bedroll(ca, [net, team ? 0x6a5c40 : 0x363c2a, black, steel], [-0.6, 2.05, 0.12], [0.6, 2.052, 0.12], 0.076, [0.2, 0.8], 12), 'canvas');
    // Bolsas de arena sobre el piso, contra los costados
    for (let i = 0; i < 4; i++) pack(ca, team ? 0xa8956b : 0x7d7657, [(i % 2 ? 1 : -1) * 0.7, 1.198, 1.4 + (i > 1 ? 0.33 : 0)], [0.24, 0.125, 0.33], [0, i * 0.09, 0], i + 1, 12, 0.74);
    const tarp = ce('canvas');
    weather(tarp.geometry);
    tarp.name = 'tarp';
    v.add(tarp);
  }
  // Vidrios: parabrisas y luneta
  const glass = new T.MeshStandardMaterial({ color: 0x9fb4b9, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.4, depthWrite: false, side: T.DoubleSide });
  const pane = (pts) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    const m = new T.Mesh(g, glass);
    m.name = 'glass';
    v.add(m);
  };
  pane([[0.84, 1.265, -0.945], [-0.84, 1.265, -0.945], [-0.73, 1.89, -0.51], [0.73, 1.89, -0.51]]);
  pane([[-0.62, 1.27, 0.385], [0.62, 1.27, 0.385], [0.58, 1.8, 0.325], [-0.58, 1.8, 0.325]]);
  // Volante
  {
    const { rod: r, ring: o, end: fin } = parts(1);
    o(black, [0, 0, 0], 0.177, 0.018);
    for (let i = 0; i < 3; i++) r(dark, [0, 0, 0], [0.17 * Math.sin(i * 2.094), -0.17 * Math.cos(i * 2.094), 0], 0.017);
    r(black, [0, 0, -0.03], [0, 0, 0.024], 0.056);
    const helm = fin('rubber');
    helm.name = 'helm';
    helm.position.set(-0.41, 1.265, -0.556);
    v.add(helm);
  }
  for (const s of [-1, 1])
    for (const z of [-AXLE, AXLE]) {
      const w = wheel(team);
      w.position.set(0.878 * s, 0.43, z);
      w.name = 'wheel';
      v.add(w);
    }
  for (const z of [2.71, -2.69]) {
    const tag = label(team ? 'V2 • 612' : 'V1 • 610');
    tag.scale.set(0.36, 0.075, 1);
    tag.position.set(z > 0 ? 0 : 0.36, z > 0 ? 0.62 : 0.6, z > 0 ? 2.736 : -2.499);
    if (z < 0) tag.rotation.y = Math.PI;
    v.add(tag);
  }
  // Montaje giratorio: horquilla (gira con el artillero) y arma (cabecea dentro de la horquilla)
  const mount = group();
  mount.name = 'mount';
  mount.position.set(0, HMG.y, HMG.z);
  {
    const { b: q, rod: r, end: fin } = parts(1);
    r(gunmetal, [0, -0.44, 0], [0, -0.2, 0], 0.045, 0.05, 14);
    q(gunmetal, [0, -0.185, 0], [0.19, 0.04, 0.14], null, 0.01);
    for (const s of [-1, 1]) {
      q(gunmetal, [s * 0.082, -0.09, 0], [0.022, 0.2, 0.11], null, 0.008);
      r(steel, [s * 0.07, 0, 0], [s * 0.108, 0, 0], 0.026, 0.024, 12);
    }
    const yoke = fin('steel');
    yoke.name = 'yoke';
    mount.add(yoke, heavyGun());
  }
  v.add(mount);
  cache[team] = v;
  return v.clone();
}

const aim = new T.Vector3(),
  inv = new T.Quaternion();
// Igual que el 4×4 (suspensión, ruedas, volante) más la ametralladora, que apunta en el mundo:
// aunque la camioneta esté inclinada, el caño va exactamente adonde mira el artillero.
export function updateTruck(obj, v, dt, steer = 0) {
  updateJeep(obj, v, dt, steer);
  const mount = obj.getObjectByName('mount');
  if (!mount) return;
  const gun = mount.getObjectByName('gun'),
    dead = v.hp <= 0,
    yaw = v.yaw + (v.ty || 0),
    tp = dead ? -0.42 : v.tp || 0,
    u = obj.userData;
  aim.set(-Math.sin(yaw) * Math.cos(tp), Math.sin(tp), -Math.cos(yaw) * Math.cos(tp)).applyQuaternion(inv.copy(obj.quaternion).invert());
  mount.rotation.y = Math.atan2(-aim.x, -aim.z);
  gun.rotation.x = Math.asin(T.MathUtils.clamp(aim.y, -1, 1));
  // Retroceso: el arma se corre hacia atrás en la cuna y vuelve.
  u.kick = Math.max(0, (u.kick || 0) - dt * 14);
  gun.position.z = 0.028 * (u.kick || 0);
  gun.position.y = 0.003 * (u.kick || 0) * Math.sin((u.shots || 0) * 2.1);
}
export function kickTruck(obj) {
  if (!obj) return;
  // En el tanque, kick es la sacudida del casco: la ametralladora de la escotilla va aparte.
  if (obj.userData.belts) return void ((obj.userData.topKick = 1), (obj.userData.topShots = (obj.userData.topShots || 0) + 1));
  obj.userData.kick = 1;
  obj.userData.shots = (obj.userData.shots || 0) + 1;
}

// Manos del artillero en primera persona: guantes en las empuñaduras y brazos hasta los hombros.
let rig;
function grips() {
  const { rod, e, end } = parts();
  for (const s of [-1, 1]) {
    const x = s * 0.095,
      z = 0.43;
    e(0x3e392c, [x + s * 0.006, -0.004, z + 0.03], [0.034, 0.05, 0.03], [0, 0, s * 0.08]);
    e(0x2b2922, [x + s * 0.026, 0.002, z + 0.026], [0.02, 0.042, 0.034], [0, s * 0.3, 0]);
    for (let i = 0; i < 4; i++) {
      const y = 0.036 - i * 0.024;
      rod(0x484336, [x + s * 0.034, y, z + 0.012], [x + s * 0.02, y - 0.002, z - 0.03], 0.0125, 0.0115, 9);
      e(0x343128, [x + s * 0.034, y, z + 0.01], [0.0145, 0.013, 0.0145]);
      rod(0x3b362c, [x + s * 0.02, y - 0.002, z - 0.03], [x - s * 0.014, y - 0.004, z - 0.03], 0.0115, 0.0105, 9);
    }
    // Pulgares sobre el gatillo de mariposa
    rod(0x494131, [x - s * 0.006, 0.026, z + 0.036], [x - s * 0.05, 0.02, z - 0.018], 0.0155, 0.013, 9);
    e(0x3d382e, [x - s * 0.05, 0.02, z - 0.02], [0.014, 0.014, 0.015]);
    e(0x33312b, [x + s * 0.014, -0.016, z + 0.062], [0.036, 0.037, 0.036]);
  }
  return end('polymer');
}
const wrist = V(0, 0, 0),
  shoulder = V(0, 0, 0),
  bend = V(0, 0, 0);
export function gunnerHands(obj, on) {
  if (!on) return void rig?.removeFromParent();
  const gun = obj?.getObjectByName('topgun') || obj?.getObjectByName('gun');
  if (!gun) return;
  if (!rig) {
    rig = group();
    rig.add(grips());
    for (const s of [-1, 1]) {
      const arm = sleeve(cloth(), 60, 24);
      wrist.set(s * 0.112, -0.022, 0.5);
      shoulder.set(s * 0.215, -0.15, HMG.back + 0.06);
      bend.set(s * 0.45, -0.55, 0.65).normalize();
      arm.userData.pose(wrist, bend, shoulder, s);
      rig.add(arm);
    }
  }
  if (rig.parent !== gun) gun.add(rig);
}
