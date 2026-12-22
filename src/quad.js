import * as T from 'three';
import { parts, shadow, camoFor, label, rad } from './parts.js';
import { height } from './map.js';
import { char, weather } from './jeep.js';
import { loft, wing, can } from './bodywork.js';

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
  const pivot = new T.Group();
  const spin = new T.Group();
  pivot.add(spin);
  // Neumático ATV ancho y con dibujo agresivo (tread PBR).
  const r = 0.31,
    w = 0.25;
  // Balón de baja presión: perfil redondeado, no un cilindro.
  const mud = 0x3a332a,
    profile = [[0.165, 0.09], [0.2, 0.122], [0.25, 0.128], [0.285, 0.112], [0.298, 0.075], [0.301, 0]],
    half = profile.map(([y, x]) => new T.Vector2(y, x)),
    full = half.concat(half.slice(0, -1).reverse().map((p) => new T.Vector2(p.x, -p.y))).reverse();
  const tyre = parts(1);
  tyre.add(new T.LatheGeometry(full, 26), rubber, [0, 0, 0], [0, 0, -Math.PI / 2]);
  // Tacos en V alternados y taco lateral, con barro seco pegado.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2,
      cy = Math.cos(a),
      cz = Math.sin(a);
    for (const s of [-1, 1]) {
      const a2 = a + (s > 0 ? 0.157 : 0);
      tyre.b(i % 5 === 0 ? mud : black, [s * 0.052, Math.cos(a2) * 0.302, Math.sin(a2) * 0.302], [0.1, 0.03, 0.036], [a2, s * 0.42, 0]);
      tyre.b(black, [s * 0.116, cy * 0.278, cz * 0.278], [0.03, 0.036, 0.034], [a, 0, s * 0.7]);
    }
  }
  spin.add(tyre.end('tread'));
  // Llanta beadlock metálica con 5 pernos.
  const rim = parts(1);
  rim.rod(dark, [-0.085, 0, 0], [0.085, 0, 0], 0.17, 0.17, 20);
  rim.ring(steel, [-0.095, 0, 0], 0.145, 0.014, [0, Math.PI / 2, 0], 14);
  rim.ring(steel, [0.095, 0, 0], 0.145, 0.014, [0, Math.PI / 2, 0], 14);
  for (let s of [-1, 1]) {
    rim.rod(chrome, [s * (0.095), 0, 0], [s * (0.112), 0, 0], 0.045, 0.04, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      rim.rod(chrome, [s * (0.088), Math.sin(a) * 0.085, Math.cos(a) * 0.085], [s * (0.103), Math.sin(a) * 0.085, Math.cos(a) * 0.085], 0.011, 0.011, 6);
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

  // 1) Carrocería: nariz, tanque y cola en superficies continuas, y guardabarros que envuelven la rueda
  const body = parts(1),
    shade = team ? 0x6a5a3e : 0x3b4032,
    hull = (w, yt, yb) => {
      const half = [[0, yt + 0.008], [w * 0.45, yt], [w * 0.78, yt - 0.022], [w * 0.95, yt - 0.07], [w, (yt + yb) / 2], [w * 0.94, yb + 0.03], [w * 0.8, yb]];
      return [...half.slice(1).reverse().map(([x, y]) => [-x, y]), ...half];
    };
  loft(body.add, olive, [
    { z: -0.9, p: hull(0.17, 0.76, 0.66) },
    { z: -0.885, p: hull(0.25, 0.81, 0.61) },
    { z: -0.83, p: hull(0.305, 0.85, 0.58) },
    { z: -0.7, p: hull(0.33, 0.875, 0.57) },
    { z: -0.52, p: hull(0.31, 0.89, 0.57) },
    { z: -0.42, p: hull(0.26, 0.905, 0.58) },
    { z: -0.34, p: hull(0.225, 0.945, 0.6) },
    { z: -0.22, p: hull(0.225, 0.968, 0.6) },
    { z: -0.08, p: hull(0.205, 0.955, 0.6) },
    { z: 0.02, p: hull(0.16, 0.9, 0.62) },
    { z: 0.09, p: hull(0.13, 0.82, 0.64) },
  ]);
  loft(body.add, olive, [
    { z: 0.12, p: hull(0.15, 0.79, 0.62) },
    { z: 0.3, p: hull(0.22, 0.8, 0.62) },
    { z: 0.6, p: hull(0.3, 0.79, 0.62) },
    { z: 0.85, p: hull(0.31, 0.775, 0.64) },
    { z: 0.93, p: hull(0.27, 0.76, 0.66) },
    { z: 0.945, p: hull(0.2, 0.74, 0.69) },
  ]);
  for (const s of [-1, 1]) {
    // Aletas laterales con toma de aire y rejilla
    body.b(lit, [s * 0.245, 0.77, -0.24], [0.05, 0.2, 0.42], [0.1, s * 0.1, -s * 0.12], 0.02);
    for (let i = 0; i < 4; i++) body.b(black, [s * 0.274, 0.72 + i * 0.032, -0.27], [0.01, 0.014, 0.2], [0.1, s * 0.1, -s * 0.12], 0.003);
    for (const [z, a0, a1] of [[-0.66, -1.12, 1.02], [0.64, -1.0, 1.2]]) {
      const rows = [[0.27, 0.44], [0.32, 0.452], [0.42, 0.458], [0.54, 0.456], [0.615, 0.444], [0.652, 0.422], [0.662, 0.392]];
      wing(body.add, olive, s, [0.31, z], a0, a1, rows, 18);
      wing(body.add, black, -s, [0.31, z], a0, a1, rows.map(([x, r]) => [-x, r - 0.012]), 12);
      // Ribete de goma del borde, nervio estampado y remaches
      for (let i = 0; i < 14; i++) {
        const p = a0 + ((a1 - a0) * i) / 14,
          q = a0 + ((a1 - a0) * (i + 1)) / 14;
        body.rod(black, [s * 0.662, 0.31 + Math.cos(p) * 0.392, z + Math.sin(p) * 0.392], [s * 0.662, 0.31 + Math.cos(q) * 0.392, z + Math.sin(q) * 0.392], 0.0115, 0.0115, 7);
        if (i > 1 && i < 12) body.rod(lit, [s * 0.47, 0.31 + Math.cos(p) * 0.459, z + Math.sin(p) * 0.459], [s * 0.47, 0.31 + Math.cos(q) * 0.459, z + Math.sin(q) * 0.459], 0.009, 0.009, 6);
      }
      for (const p of [-0.75, -0.25, 0.25, 0.75]) body.rod(steel, [s * 0.59, 0.31 + Math.cos(p) * 0.45, z + Math.sin(p) * 0.45], [s * 0.59, 0.31 + Math.cos(p) * 0.459, z + Math.sin(p) * 0.459], 0.009, 0.008, 6);
      // Banda del bando y faldón de barro
      wing(body.add, accent, s, [0.31, z], -0.16, 0.16, [[0.36, 0.4615], [0.45, 0.4625], [0.55, 0.461]], 4);
      body.b(black, [s * 0.47, 0.31 + Math.cos(a1) * 0.4 - 0.05, z + Math.sin(a1) * 0.44 + 0.012], [0.3, 0.16, 0.012], [0.12, 0, 0], 0.004);
    }
    // Unión entre los guardabarros, sobre el estribo
    body.b(shade, [s * 0.4, 0.575, 0.0], [0.13, 0.03, 0.62], [0, 0, -s * 0.2], 0.012);
    body.b(shade, [s * 0.32, 0.66, 0.0], [0.03, 0.17, 0.5], [0, 0, -s * 0.25], 0.012);
  }
  const bodyMesh = body.end('paint');
  bodyMesh.material = camoFor('paint', team);
  weather(bodyMesh.geometry, 0.22);
  bodyMesh.name = 'body';
  root.add(bodyMesh);

  // 2) Partes de polímero texturado (asiento, estribos, parrilla de la nariz y equipo)
  const poly = parts(1);
  // Asiento largo: más angosto adelante, con escalón para el acompañante, ribetes y costuras
  const pew = (w, y) => {
    const half = [[0, y + 0.012], [w * 0.55, y + 0.008], [w * 0.86, y - 0.01], [w, y - 0.045], [w * 0.97, y - 0.1]];
    return [...half.slice(1).reverse().map(([x, q]) => [-x, q]), ...half];
  };
  loft(poly.add, seatCol, [
    { z: -0.05, p: pew(0.08, 0.86) },
    { z: -0.03, p: pew(0.115, 0.905) },
    { z: 0.06, p: pew(0.135, 0.9) },
    { z: 0.22, p: pew(0.165, 0.872) },
    { z: 0.36, p: pew(0.178, 0.876) },
    { z: 0.42, p: pew(0.178, 0.905) },
    { z: 0.52, p: pew(0.175, 0.922) },
    { z: 0.66, p: pew(0.165, 0.918) },
    { z: 0.7, p: pew(0.14, 0.89) },
    { z: 0.71, p: pew(0.12, 0.85) },
  ]);
  for (const z of [0.1, 0.18, 0.26, 0.34]) poly.b(0x0e0f0e, [0, 0.889 - (z > 0.15 ? 0.006 : 0), z], [0.24, 0.006, 0.007]);
  for (const s of [-1, 1]) {
    poly.rod(0x5a5c52, [s * 0.163, 0.855, 0.1], [s * 0.18, 0.855, 0.4], 0.004, 0.004, 5);
    // Estribos con garras, taloneras y defensa lateral de caño
    poly.b(black, [s * 0.36, 0.39, 0.02], [0.27, 0.05, 0.66], null, 0.018);
    for (let i = 0; i < 8; i++) for (const q of [-1, 0, 1]) poly.b(0x0d0f0e, [s * 0.36 + q * 0.08, 0.42, -0.24 + i * 0.072], [0.05, 0.016, 0.018], [0, q * 0.5, 0], 0.004);
    poly.b(black, [s * 0.36, 0.47, 0.31], [0.24, 0.14, 0.02], [-0.3, 0, 0], 0.008);
    poly.b(black, [s * 0.36, 0.47, -0.27], [0.24, 0.14, 0.02], [0.3, 0, 0], 0.008);
  }
  // Tapa de tanque con cadenita, y tomas de aire
  poly.rod(black, [0, 0.965, -0.22], [0, 1.0, -0.22], 0.05, 0.046, 18);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283;
    poly.b(0x2a2d2b, [Math.cos(a) * 0.048, 0.985, -0.22 + Math.sin(a) * 0.048], [0.008, 0.026, 0.008], [0, -a, 0], 0.002);
  }
  // Nariz: parrilla de panal, marco y radiador
  poly.b(0x0b0d0c, [0, 0.655, -0.875], [0.34, 0.15, 0.04], [0.12, 0, 0], 0.012);
  for (let i = -4; i <= 4; i++) poly.b(0x2a2e2b, [i * 0.036, 0.655, -0.897], [0.006, 0.14, 0.01], [0.12, 0, i % 2 ? 0.35 : -0.35]);
  for (let i = 0; i < 4; i++) poly.b(0x2a2e2b, [0, 0.6 + i * 0.036, -0.9], [0.32, 0.006, 0.01], [0.12, 0, 0]);
  // Cofre trasero con nervios, trabas y manija
  poly.b(dark, [0, 0.95, 0.8], [0.5, 0.2, 0.3], null, 0.035);
  poly.b(black, [0, 1.045, 0.8], [0.515, 0.04, 0.315], null, 0.016);
  for (const x of [-0.18, -0.06, 0.06, 0.18]) poly.b(black, [x, 0.95, 0.8], [0.018, 0.185, 0.312], null, 0.006);
  for (const x of [-0.12, 0.12]) {
    poly.b(0x6b6f68, [x, 1.02, 0.962], [0.04, 0.055, 0.012], null, 0.004);
    poly.b(black, [x, 1.0, 0.97], [0.03, 0.02, 0.01], null, 0.003);
  }
  poly.rod(black, [-0.05, 1.075, 0.8], [0.05, 1.075, 0.8], 0.009, 0.009, 7);
  // Lona enrollada adelante, con vueltas a la vista en las puntas y correas con hebilla
  const cloth = team ? 0x85724c : 0x4c523a,
    fold = team ? 0x6b5b3b : 0x3a402c;
  for (let i = 0; i < 9; i++) poly.rod(i % 2 ? cloth : fold, [-0.32 + i * 0.071, 0.985 + 0.004 * Math.sin(i * 2), -0.6], [-0.249 + i * 0.071, 0.985 + 0.004 * Math.sin(i * 2 + 1), -0.6], 0.073 + 0.004 * Math.sin(i * 2.3), 0.075, 16);
  for (const s of [-1, 1]) for (const r of [0.022, 0.042, 0.06]) poly.ring(fold, [s * 0.32, 0.985, -0.6], r, 0.0045, [0, rad, 0], 18);
  for (const x of [-0.18, 0.18]) {
    poly.ring(black, [x, 0.985, -0.6], 0.079, 0.008, [0, rad, 0], 20);
    poly.b(steel, [x, 1.05, -0.645], [0.034, 0.026, 0.01], [0.9, 0, 0], 0.003);
  }
  // Bidón de combustible atrás y funda con el fusil atravesada en la parrilla de adelante
  can(poly, team ? 0x7a6844 : 0x434a33, [0.42, 0.985, 0.78], 0.27, 0.33, 0.13, rad);
  poly.b(cloth, [0.02, 0.945, -0.77], [0.62, 0.075, 0.13], [0, 0.04, 0], 0.03);
  poly.b(fold, [-0.27, 0.945, -0.782], [0.09, 0.083, 0.142], [0, 0.04, 0], 0.03);
  poly.b(black, [-0.4, 0.945, -0.79], [0.19, 0.036, 0.095], [0, 0.1, 0], 0.014);
  for (const x of [-0.08, 0.18]) poly.b(black, [x, 0.945, -0.772], [0.028, 0.083, 0.138], [0, 0.04, 0], 0.012);
  root.add(...poly.split('polymer', 0.09));

  // 3) Chasis tubular, suspensión, escape, racks y paragolpes (steel PBR)
  const met = parts(1);
  // Chasis y cubrecárter (skid plate)
  met.b(dark, [0, 0.36, 0.0], [0.44, 0.06, 1.32]);
  met.b(steel, [0, 0.44, -0.78], [0.4, 0.04, 0.3], [0.55, 0, 0]);
  // Motor a la vista: cárter, cilindro con aletas, tapa de embrague y arranque
  met.b(dark, [0, 0.5, -0.02], [0.34, 0.22, 0.42], null, 0.03);
  for (let i = 0; i < 7; i++) met.b(steel, [0, 0.6 + i * 0.022, -0.1], [0.24, 0.008, 0.2], null, 0.003);
  for (const s of [-1, 1]) {
    met.rod(steel, [s * 0.16, 0.5, 0.05], [s * 0.2, 0.5, 0.05], 0.085, 0.078, 20);
    for (let i = 0; i < 6; i++) {
      const q = i * 1.047;
      met.rod(chrome, [s * 0.198, 0.5 + 0.066 * Math.sin(q), 0.05 + 0.066 * Math.cos(q)], [s * 0.207, 0.5 + 0.066 * Math.sin(q), 0.05 + 0.066 * Math.cos(q)], 0.007, 0.007, 6);
    }
    met.rod(rackCol, [s * 0.5, 0.42, -0.3], [s * 0.5, 0.42, 0.34], 0.017, 0.017, 10);
    for (const z of [-0.3, 0.34]) met.rod(rackCol, [s * 0.5, 0.42, z], [s * 0.24, 0.37, z * 0.8], 0.016, 0.016, 9);
    // Dirección, discos de freno y pinzas
    met.rod(chrome, [s * 0.08, 0.42, -0.56], [s * 0.4, 0.33, -0.56], 0.009, 0.009, 8);
    for (const z of [-0.66, 0.64]) {
      met.rod(chrome, [s * 0.36, 0.31, z], [s * 0.368, 0.31, z], 0.088, 0.088, 22);
      met.b(black, [s * 0.364, 0.375, z + 0.04], [0.045, 0.055, 0.07], null, 0.008);
    }
  }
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
  met.rod(black, [0.26, 0.64, 0.88], [0.26, 0.65, 0.95], 0.036, 0.03, 14);
  for (let i = 0; i < 6; i++) met.b(0x3a3d3b, [0.3, 0.6 + i * 0.01, 0.5 + i * 0.065], [0.014, 0.05, 0.05], [0.12, 0, 0], 0.004);
  // Paragolpes delantero tubular (bullbar)
  met.rod(rackCol, [-0.42, 0.52, -0.96], [0.42, 0.52, -0.96], 0.024);
  met.rod(rackCol, [-0.34, 0.68, -0.94], [0.34, 0.68, -0.94], 0.022);
  for (const s of [-1, 1]) {
    met.rod(rackCol, [s * 0.42, 0.52, -0.96], [s * 0.34, 0.68, -0.94], 0.022);
    met.rod(rackCol, [s * 0.28, 0.45, -0.78], [s * 0.28, 0.52, -0.96], 0.02);
    met.rod(rackCol, [s * 0.26, 0.64, -0.8], [s * 0.26, 0.68, -0.94], 0.02);
  }
  // Malacate, protección de faros y resortes de los amortiguadores
  met.rod(steel, [-0.1, 0.56, -0.9], [0.1, 0.56, -0.9], 0.045, 0.045, 12);
  for (let i = 0; i < 6; i++) met.ring(0x8c8f88, [-0.08 + i * 0.032, 0.56, -0.9], 0.047, 0.006, [0, Math.PI / 2, 0], 10);
  met.b(dark, [0, 0.56, -0.87], [0.32, 0.12, 0.05], null, 0.01);
  for (const s of [-1, 1]) {
    met.rod(rackCol, [s * 0.34, 0.68, -0.94], [s * 0.36, 0.86, -0.86], 0.018);
    for (let i = 0; i < 6; i++) {
      const t = i / 6 + 0.08;
      met.ring(0x1c1e1c, [s * (0.32 + 0.1 * t), 0.64 - 0.28 * t, -0.62 - 0.04 * t], 0.043, 0.008, [Math.PI / 2, 0, s * 0.34], 10);
      met.ring(0x1c1e1c, [s * (0.34 + 0.1 * t), 0.64 - 0.28 * t, 0.58 + 0.06 * t], 0.045, 0.008, [Math.PI / 2, 0, s * 0.34], 10);
    }
  }
  // Parrilla portaequipaje delantera
  for (const s of [-1, 1]) met.rod(rackCol, [s * 0.4, 0.88, -0.84], [s * 0.4, 0.88, -0.36], 0.014);
  for (const z of [-0.84, -0.68, -0.52, -0.36]) met.rod(rackCol, [-0.4, 0.88, z], [0.4, 0.88, z], 0.013);
  // Parrilla portaequipaje trasera
  for (const s of [-1, 1]) met.rod(rackCol, [s * 0.44, 0.82, 0.56], [s * 0.44, 0.82, 0.96], 0.014);
  for (const z of [0.56, 0.76, 0.96]) met.rod(rackCol, [-0.44, 0.82, z], [0.44, 0.82, z], 0.013);
  root.add(...met.split('steel', 0.09));

  // 4) Faros delanteros y luces traseras
  const lights = parts(1);
  for (const s of [-1, 1]) {
    // Faros: carcasa que sigue la nariz, dos ópticas y aro luminoso
    lights.b(black, [s * 0.225, 0.765, -0.865], [0.14, 0.095, 0.06], [0.1, -s * 0.38, 0], 0.03);
    for (const [dx, r] of [[-0.03, 0.03], [0.034, 0.024]]) {
      const x = s * (0.225 + dx),
        z = -0.905 + (dx + 0.03) * 0.42;
      lights.rod(chrome, [x, 0.765, z + 0.01], [x, 0.765, z - 0.008], r * 0.8, r * 1.1, 18);
      lights.rod(0xfff6d6, [x, 0.765, z - 0.004], [x, 0.765, z - 0.022], r, r * 0.86, 18);
    }
    lights.b(0xf29635, [s * 0.225, 0.708, -0.885], [0.09, 0.013, 0.02], [0.1, -s * 0.38, 0], 0.004);
    // Luces traseras de freno
    lights.b(black, [s * 0.21, 0.72, 0.93], [0.13, 0.065, 0.04], [0, s * 0.2, 0], 0.012);
    lights.b(0xc93524, [s * 0.21, 0.728, 0.95], [0.1, 0.026, 0.012], [0, s * 0.2, 0], 0.005);
    lights.b(0xf29635, [s * 0.21, 0.703, 0.95], [0.1, 0.014, 0.012], [0, s * 0.2, 0], 0.004);
  }
  root.add(lights.end('metal'));
  // Chapa de identificación y antena
  const tag = label(team ? 'Q2 • 31' : 'Q1 • 30');
  tag.scale.set(0.2, 0.05, 1);
  tag.position.set(0, 0.7, 0.957);
  root.add(tag);
  const whip = parts(1);
  whip.rod(black, [0.27, 0.8, 0.93], [0.27, 0.86, 0.93], 0.012, 0.009, 8);
  whip.rod(black, [0.27, 0.86, 0.93], [0.29, 1.95, 1.0], 0.004, 0.002, 5);
  root.add(whip.end('metal'));

  // 5) Manubrio articulado (pivota con la dirección)
  const handlebar = new T.Group();
  handlebar.name = 'handlebar';
  handlebar.position.set(0, 0.93, -0.34);
  const hb = parts(1);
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
