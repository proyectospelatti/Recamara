import * as T from 'three';
import { parts, shadow } from './parts.js';
import { height } from './map.js';
import { char } from './jeep.js';

// Cuatriciclo táctico (ATV militar) con texturas PBR compartidas (paint, tread, steel, polymer, rubber).
// Orientación: frente hacia -Z, ruedas apoyadas en y = 0.
const dark = 0x202422,
  black = 0x161817,
  steel = 0x7c8385,
  chrome = 0xaeb5b8,
  seatCol = 0x252625,
  rackCol = 0x2a2e2c,
  rubber = 0x1b1c1b;

const cache = [];

function makeWheel(team) {
  const { rod, ring, end } = parts();
  const pivot = new T.Group();
  const spin = new T.Group();
  pivot.add(spin);
  // Neumático ATV ancho y con dibujo agresivo (tread PBR).
  const r = 0.31,
    w = 0.25;
  rod(rubber, [-w / 2, 0, 0], [w / 2, 0, 0], r, r, 18);
  const treadMesh = end('tread');
  // Tacos laterales para silueta todoterreno realista.
  const knobs = parts();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const cy = Math.sin(a) * (r - 0.008),
      cz = Math.cos(a) * (r - 0.008);
    knobs.b(black, [0, cy, cz], [w * 0.92, 0.032, 0.055], [-a, 0, 0]);
  }
  const knobMesh = knobs.end('tread');
  spin.add(treadMesh, knobMesh);
  // Llanta beadlock metálica con 5 pernos.
  const rim = parts();
  rim.rod(dark, [-w / 2 - 0.005, 0, 0], [w / 2 + 0.005, 0, 0], 0.165, 0.165, 14);
  rim.ring(steel, [-w / 2 - 0.008, 0, 0], 0.145, 0.014, [0, Math.PI / 2, 0], 14);
  rim.ring(steel, [w / 2 + 0.008, 0, 0], 0.145, 0.014, [0, Math.PI / 2, 0], 14);
  for (let s of [-1, 1]) {
    rim.rod(chrome, [s * (w / 2 + 0.008), 0, 0], [s * (w / 2 + 0.022), 0, 0], 0.045, 0.04, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      rim.rod(chrome, [s * (w / 2 + 0.006), Math.sin(a) * 0.085, Math.cos(a) * 0.085], [s * (w / 2 + 0.019), Math.sin(a) * 0.085, Math.cos(a) * 0.085], 0.011, 0.011, 6);
    }
  }
  spin.add(rim.end('steel'));
  pivot.userData.spin = spin;
  pivot.userData.radius = r;
  return pivot;
}

export function quad(team = 0) {
  if (cache[team]) {
    const cl = cache[team].clone();
    // Reenlazar referencias de ruedas y manubrio tras el clone.
    cl.userData = {
      isQuad: true,
      frontWheels: [cl.getObjectByName('wfL'), cl.getObjectByName('wfR')].filter(Boolean),
      rearWheels: [cl.getObjectByName('wrL'), cl.getObjectByName('wrR')].filter(Boolean),
      handlebar: cl.getObjectByName('handlebar'),
      roll: 0,
      pitch: 0,
      spinAngle: 0,
    };
    return cl;
  }

  const root = new T.Group();
  root.add(shadow(1.85, 2.75));

  const olive = team ? 0x907b56 : 0x535844;
  const lit = team ? 0xa8936a : 0x676d56;
  const accent = team ? 0xdb7d36 : 0x509cb6;

  // 1) Carrocería principal (paint PBR)
  const body = parts();
  // Carenado frontal inclinado y nariz del cuatriciclo
  body.b(olive, [0, 0.72, -0.52], [0.68, 0.24, 0.62], [0.12, 0, 0], 0.045);
  body.b(lit, [0, 0.85, -0.56], [0.46, 0.06, 0.52], [0.14, 0, 0], 0.02);
  // Tanque de combustible central esculpido
  body.b(olive, [0, 0.82, -0.14], [0.42, 0.24, 0.48], [-0.08, 0, 0], 0.05);
  body.b(lit, [0, 0.94, -0.18], [0.24, 0.04, 0.34], [-0.08, 0, 0], 0.015);
  // Laterales de radiador y carenado de motor
  for (const s of [-1, 1]) {
    body.b(olive, [s * 0.26, 0.64, -0.22], [0.14, 0.22, 0.62], [0, s * 0.06, 0], 0.025);
    // Guardabarros delanteros anchos y agresivos
    body.b(olive, [s * 0.47, 0.74, -0.62], [0.34, 0.07, 0.62], [0.16, 0, -s * 0.14], 0.02);
    body.b(lit, [s * 0.48, 0.78, -0.62], [0.24, 0.02, 0.42], [0.16, 0, -s * 0.14]);
    // Guardabarros traseros
    body.b(olive, [s * 0.47, 0.73, 0.62], [0.36, 0.075, 0.68], [-0.1, 0, s * 0.12], 0.02);
    body.b(lit, [s * 0.48, 0.77, 0.62], [0.26, 0.02, 0.46], [-0.1, 0, s * 0.12]);
    // Bandas identificadoras de equipo
    body.b(accent, [s * 0.335, 0.74, -0.45], [0.018, 0.07, 0.3], [0.12, 0, 0]);
    body.b(accent, [s * 0.34, 0.72, 0.44], [0.018, 0.065, 0.26]);
  }
  // Carenado trasero bajo asiento
  body.b(olive, [0, 0.68, 0.56], [0.64, 0.2, 0.58], [-0.06, 0, 0], 0.035);
  const bodyMesh = body.end('paint');
  bodyMesh.name = 'body';
  root.add(bodyMesh);

  // 2) Partes de polímero texturado (asiento, reposapiés, faldones, caja frontal)
  const poly = parts();
  // Asiento ergonómico largo (conductor + pasajero)
  poly.b(seatCol, [0, 0.82, 0.26], [0.34, 0.12, 0.76], [0.02, 0, 0], 0.045);
  poly.b(seatCol, [0, 0.87, 0.52], [0.31, 0.08, 0.26], [-0.06, 0, 0], 0.03);
  // Reposapiés y protectores inferiores (nerf bars)
  for (const s of [-1, 1]) {
    poly.b(black, [s * 0.36, 0.39, 0.02], [0.26, 0.055, 0.66], null, 0.015);
    poly.b(dark, [s * 0.48, 0.47, 0.02], [0.05, 0.16, 0.58], null, 0.012);
    // Faldones guardabarros traseros
    poly.b(black, [s * 0.47, 0.52, 0.94], [0.28, 0.24, 0.028]);
  }
  // Tapa de tanque
  poly.rod(black, [0, 0.955, -0.22], [0, 0.99, -0.22], 0.045, 0.042, 10);
  // Parrilla / caja negra frontal (radiador)
  poly.b(black, [0, 0.62, -0.84], [0.42, 0.24, 0.05]);
  // Maleta táctica en la parrilla trasera
  poly.b(dark, [0, 0.87, 0.86], [0.56, 0.18, 0.28], null, 0.02);
  root.add(poly.end('polymer'));

  // 3) Chasis tubular, suspensión, escape, racks y paragolpes (steel PBR)
  const met = parts();
  // Chasis y cubrecárter (skid plate)
  met.b(dark, [0, 0.36, 0.0], [0.44, 0.06, 1.32]);
  met.b(steel, [0, 0.44, -0.78], [0.4, 0.04, 0.3], [0.55, 0, 0]);
  // Bloque motor visible
  met.b(dark, [0, 0.5, -0.05], [0.36, 0.26, 0.44], null, 0.02);
  met.b(steel, [0, 0.54, 0.1], [0.39, 0.14, 0.18]);
  // Brazos de suspensión A-arms + amortiguadores helicoidales
  for (const s of [-1, 1]) {
    // Delanteros
    met.rod(dark, [s * 0.18, 0.39, -0.68], [s * 0.48, 0.31, -0.66], 0.022);
    met.rod(dark, [s * 0.18, 0.48, -0.64], [s * 0.48, 0.38, -0.66], 0.02);
    met.rod(accent, [s * 0.32, 0.64, -0.62], [s * 0.42, 0.36, -0.66], 0.032, 0.032, 8);
    // Traseros
    met.rod(dark, [s * 0.2, 0.38, 0.22], [s * 0.48, 0.31, 0.64], 0.024);
    met.rod(accent, [s * 0.34, 0.64, 0.58], [s * 0.44, 0.36, 0.64], 0.034, 0.034, 8);
  }
  // Eje trasero rígido
  met.rod(steel, [-0.52, 0.31, 0.64], [0.52, 0.31, 0.64], 0.03);
  // Tubo de escape con silenciador cromado lado derecho
  met.rod(steel, [0.16, 0.52, -0.08], [0.24, 0.58, 0.45], 0.024);
  met.rod(chrome, [0.24, 0.58, 0.45], [0.26, 0.64, 0.88], 0.044, 0.04, 10);
  met.rod(black, [0.26, 0.64, 0.88], [0.26, 0.65, 0.93], 0.036, 0.03, 10);
  // Paragolpes delantero tubular (bullbar)
  met.rod(rackCol, [-0.42, 0.52, -0.96], [0.42, 0.52, -0.96], 0.024);
  met.rod(rackCol, [-0.34, 0.68, -0.94], [0.34, 0.68, -0.94], 0.022);
  for (const s of [-1, 1]) {
    met.rod(rackCol, [s * 0.42, 0.52, -0.96], [s * 0.34, 0.68, -0.94], 0.022);
    met.rod(rackCol, [s * 0.28, 0.45, -0.78], [s * 0.28, 0.52, -0.96], 0.02);
    met.rod(rackCol, [s * 0.26, 0.64, -0.8], [s * 0.26, 0.68, -0.94], 0.02);
  }
  // Parrilla portaequipaje delantera
  for (const s of [-1, 1]) met.rod(rackCol, [s * 0.4, 0.88, -0.84], [s * 0.4, 0.88, -0.36], 0.014);
  for (const z of [-0.84, -0.68, -0.52, -0.36]) met.rod(rackCol, [-0.4, 0.88, z], [0.4, 0.88, z], 0.013);
  // Parrilla portaequipaje trasera
  for (const s of [-1, 1]) met.rod(rackCol, [s * 0.44, 0.82, 0.56], [s * 0.44, 0.82, 0.96], 0.014);
  for (const z of [0.56, 0.76, 0.96]) met.rod(rackCol, [-0.44, 0.82, z], [0.44, 0.82, z], 0.013);
  root.add(met.end('steel'));

  // 4) Faros delanteros y luces traseras
  const lights = parts();
  for (const s of [-1, 1]) {
    // Faros LED delanteros
    lights.rod(black, [s * 0.22, 0.76, -0.82], [s * 0.22, 0.76, -0.86], 0.068, 0.068, 12);
    lights.rod(0xfff6d6, [s * 0.22, 0.76, -0.86], [s * 0.22, 0.76, -0.872], 0.056, 0.056, 12);
    // Luces traseras de freno
    lights.b(black, [s * 0.22, 0.72, 0.86], [0.11, 0.055, 0.02]);
    lights.b(0xc93524, [s * 0.22, 0.72, 0.872], [0.09, 0.04, 0.014]);
  }
  root.add(lights.end('metal'));

  // 5) Manubrio articulado (pivota con la dirección)
  const handlebar = new T.Group();
  handlebar.name = 'handlebar';
  handlebar.position.set(0, 0.93, -0.34);
  const hb = parts();
  hb.rod(dark, [0, -0.1, 0], [0, 0.14, -0.02], 0.022);
  // Tablero / velocímetro central
  hb.b(black, [0, 0.18, -0.04], [0.16, 0.075, 0.065], [0.35, 0, 0], 0.01);
  hb.b(0x4c7c66, [0, 0.19, -0.008], [0.11, 0.04, 0.01], [0.35, 0, 0]);
  // Barra transversal y puños
  hb.rod(steel, [-0.18, 0.14, 0.0], [0.18, 0.14, 0.0], 0.016);
  for (const s of [-1, 1]) {
    hb.rod(steel, [s * 0.18, 0.14, 0.0], [s * 0.36, 0.16, 0.07], 0.015);
    hb.rod(rubber, [s * 0.3, 0.155, 0.048], [s * 0.43, 0.165, 0.098], 0.021);
    // Palancas de freno / embrague
    hb.rod(chrome, [s * 0.26, 0.145, -0.015], [s * 0.38, 0.15, 0.01], 0.008);
    // Espejos retrovisores
    hb.rod(black, [s * 0.24, 0.15, 0.01], [s * 0.31, 0.29, 0.0], 0.008);
    hb.b(black, [s * 0.32, 0.31, 0.0], [0.09, 0.055, 0.02], [0, -s * 0.25, 0], 0.008);
  }
  handlebar.add(hb.end('steel'));
  root.add(handlebar);

  // 6) Cuatro ruedas anchas (delanteras giran con steer)
  const frontWheels = [];
  const rearWheels = [];
  const pos = [
    ['wfL', -0.5, 0.31, -0.66, true],
    ['wfR', 0.5, 0.31, -0.66, true],
    ['wrL', -0.5, 0.31, 0.64, false],
    ['wrR', 0.5, 0.31, 0.64, false],
  ];
  for (const [name, x, y, z, front] of pos) {
    const w = makeWheel(team);
    w.name = name;
    w.position.set(x, y, z);
    root.add(w);
    if (front) frontWheels.push(w);
    else rearWheels.push(w);
  }

  cache[team] = root;
  const out = root.clone();
  out.userData = {
    isQuad: true,
    frontWheels: [out.getObjectByName('wfL'), out.getObjectByName('wfR')].filter(Boolean),
    rearWheels: [out.getObjectByName('wrL'), out.getObjectByName('wrR')].filter(Boolean),
    handlebar: out.getObjectByName('handlebar'),
    roll: 0,
    pitch: 0,
    spinAngle: 0,
  };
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
    tRoll = Math.atan2(hl - hr, wd * 2);
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00055, -0.09, 0.09);
  const squat = T.MathUtils.clamp(accel * 0.0055, -0.06, 0.06);
  if (u.y === undefined || Math.abs(d.y - u.y) > 4) {
    u.pitch = tPitch;
    u.roll = tRoll;
    u.y = d.y;
  }
  const k = 1 - Math.exp(-dt * 8);
  u.pitch += (tPitch + squat - u.pitch) * k;
  u.roll += (tRoll + lean - u.roll) * k;
  u.y += (d.y - u.y) * (1 - Math.exp(-dt * 18));
  obj.position.set(d.x, u.y + 0.01 - (d.hp <= 0 ? 0.14 : 0), d.z);
  obj.rotation.set(u.pitch, d.yaw, u.roll + (d.hp <= 0 ? 0.08 : 0), 'YXZ');
  u.spinAngle = (u.spinAngle || 0) - (speed * dt) / 0.31;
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
