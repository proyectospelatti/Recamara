import * as T from 'three';
import { shadow, camoFor, materialFor } from './parts.js';
import { height } from './map.js';
import { LOOSE } from './shared.js';
import { loose, footing, char, weather, jerry } from './jeep.js';
import { blenderParts } from './modelos.js';
import raw from './modelos/cuatri.bin';

// Cuatriciclo táctico hecho en Blender (blender/cuatri.py) sobre las vistas de referencia: carrocería
// camuflada, defensa y parrillas de caño, malacate, amortiguadores y ruedas de barro.
// Orientación: frente hacia -Z, ruedas apoyadas en y = 0.
const PIVOT = [0, 0.93, -0.34]; // eje de la dirección: de ahí cuelga el manubrio
const WHEELS = [
  ['wfL', -0.54, 0.31, -0.685, true],
  ['wfR', 0.54, 0.31, -0.685, true],
  ['wrL', -0.54, 0.31, 0.685, false],
  ['wrR', 0.54, 0.31, 0.685, false],
];
const cache = [];
let parts = null,
  glass = null;
// Ópticas y espejos: brillan solos, así se leen también en la sombra.
const lens = () =>
  (glass ??= {
    faro: new T.MeshStandardMaterial({ color: 0xc9d3da, emissive: 0xe8eef2, emissiveIntensity: 0.22, roughness: 0.1, metalness: 0.35 }),
    stop: new T.MeshStandardMaterial({ color: 0xb3190f, emissive: 0x7a0d06, emissiveIntensity: 0.7, roughness: 0.2 }),
    guino: new T.MeshStandardMaterial({ color: 0xf08a24, emissive: 0x7a3a06, emissiveIntensity: 0.5, roughness: 0.22 }),
    espejo: new T.MeshStandardMaterial({ color: 0xaebcc2, roughness: 0.06, metalness: 0.95 }),
  });
function pieces(node, team) {
  parts ??= blenderParts(raw, 2);
  const paint = new T.Color(team ? 0x9c8761 : 0x5d634c);
  return parts
    .filter((p) => p.node === node)
    .map(({ mat, geo }) => {
      const g = geo.clone(),
        c = g.attributes.color;
      if (mat === 'paint') {
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * paint.r, c.getY(i) * paint.g, c.getZ(i) * paint.b);
        weather(g, 0.2);
      }
      const m = new T.Mesh(g, mat === 'paint' ? camoFor('paint', team, -0.25, 0.7) : lens()[mat] || materialFor(mat));
      m.castShadow = m.receiveShadow = true;
      return m;
    });
}
const data = (o) => ({
  isQuad: true,
  frontWheels: [o.getObjectByName('wfL'), o.getObjectByName('wfR')],
  rearWheels: [o.getObjectByName('wrL'), o.getObjectByName('wrR')],
  handlebar: o.getObjectByName('handlebar'),
  roll: 0,
  pitch: 0,
  spinAngle: 0,
});
export function quad(team = 0) {
  if (!cache[team]) {
    const root = new T.Group();
    root.add(shadow(1.95, 2.85));
    for (const n of ['cuerpo', 'tubos', 'mecanica']) root.add(...pieces(n, team));
    const bar = new T.Group();
    bar.name = 'handlebar';
    bar.position.set(...PIVOT);
    for (const m of pieces('manubrio', team)) {
      m.geometry.translate(...PIVOT.map((q) => -q));
      bar.add(m);
    }
    root.add(bar);
    const tyre = pieces('rueda', team);
    for (const [name, x, y, z] of WHEELS) {
      const pivot = new T.Group(),
        spin = new T.Group();
      spin.add(...tyre.map((m) => m.clone()));
      pivot.add(spin);
      pivot.name = name;
      pivot.position.set(x, y, z);
      root.add(pivot);
    }
    // Dos bidones atrás, cada uno con su correa: con unos tiros salen volando.
    const can = team ? 0x8a774f : 0x626a42,
      [tall, flat] = LOOSE.quad;
    loose(root, team, LOOSE.quad, 0, ({ add }) => jerry(add, can, tall.at, 0.34, 0.24, 0.155, Math.PI / 2), 'polymer');
    // El otro va acostado, con la cara estampada para arriba.
    loose(root, team, LOOSE.quad, 1, ({ add }) => jerry(add, can, flat.at, 0.3, 0.34, 0.17), 'polymer').geometry.rotateX(-Math.PI / 2);
    cache[team] = root;
  }
  const out = cache[team].clone();
  out.userData = data(out);
  return out;
}

// Posiciona el cuatriciclo en el mundo, sigue el relieve y anima ruedas, manubrio e inclinación.
export function updateQuad(obj, d, dt, steer = 0) {
  const u = obj.userData;
  if (!u?.isQuad) return;
  obj.visible = true;
  char(obj, d.hp <= 0);
  const speed = d.speed || 0;
  const accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  // Inclinación del terreno bajo los ejes del cuatriciclo.
  const sy = Math.sin(d.yaw),
    cy = Math.cos(d.yaw),
    fd = 0.85,
    wd = 0.52;
  const hf = height(d.x - sy * fd, d.z - cy * fd),
    hb = height(d.x + sy * fd, d.z + cy * fd),
    hl = height(d.x - cy * wd, d.z + sy * wd),
    hr = height(d.x + cy * wd, d.z - sy * wd);
  const tPitch = Math.atan2(hf - hb, fd * 2),
    tRoll = Math.atan2(hr - hl, wd * 2);
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00055, -0.09, 0.09);
  const squat = T.MathUtils.clamp(accel * 0.0055, -0.06, 0.06);
  // Apoyado en las cuatro ruedas: la altura sale de los ejes, no del punto del medio.
  const rest = (hf + hb + hl + hr) / 4;
  if (u.y === undefined || Math.abs(d.y - u.y) > 4) {
    u.pitch = tPitch;
    u.roll = tRoll;
    u.y = rest;
  }
  const k = 1 - Math.exp(-dt * 8);
  u.pitch += (tPitch + squat - u.pitch) * k;
  u.roll += (tRoll + lean - u.roll) * k;
  u.y += (rest - u.y) * (1 - Math.exp(-dt * 24));
  obj.position.set(d.x, u.y + 0.01 - (d.hp <= 0 ? 0.14 : 0), d.z);
  obj.rotation.set(u.pitch, d.yaw, u.roll + (d.hp <= 0 ? 0.08 : 0), 'YXZ');
  u.spinAngle = (u.spinAngle || 0) - (speed * dt) / 0.31;
  footing(obj, [...u.frontWheels, ...u.rearWheels], 0.09);
  const ang = steer * 0.45;
  for (const w of u.frontWheels) {
    w.rotation.y = -ang;
    const sp = w.children[0];
    if (sp?.rotation) sp.rotation.x = u.spinAngle;
  }
  // Con el freno de mano las ruedas traseras quedan trabadas y patinan.
  if (!d.hand) u.rearSpin = (u.rearSpin || 0) - (speed * dt) / 0.31;
  for (const w of u.rearWheels) {
    const sp = w.children[0];
    if (sp?.rotation) sp.rotation.x = u.rearSpin || 0;
  }
  if (u.handlebar) u.handlebar.rotation.y = -ang * 0.85;
}
