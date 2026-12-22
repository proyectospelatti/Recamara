import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor, V } from './parts.js';
import { loose, rubber, weather, updateJeep, turn, bent, bar, sheet, cut, rounded, rib, pack, bedroll, lamp, shackle, flap, jerry, ammoBox, winch, solid } from './jeep.js';
import { plate, loft, crown, wing } from './bodywork.js';
import { sleeve } from './sleeve.js';
import { cloth } from './gloves.js';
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
    { b, e, rod, ring, end, add, split } = parts(1),
    paint = team ? 0x9a8762 : 0x596049,
    lit = team ? 0xab9871 : 0x687057,
    shade = team ? 0x6d5f45 : 0x3c4233;
  const out = (s) => [s, 0, 0];
  v.add(shadow(3.5, 7.5));
  // Chasis de largueros, ejes, diferenciales, amortiguadores y elásticos
  for (const s of [-1, 1]) b(black, [s * 0.42, 0.63, 0.05], [0.09, 0.15, 4.9]);
  for (const z of [-2.1, -0.7, 0.55, 2.2]) b(black, [0, 0.63, z], [0.84, 0.09, 0.1]);
  for (const z of [-AXLE, AXLE]) {
    rod(black, [-0.76, 0.46, z], [0.76, 0.46, z], 0.052);
    e(black, [z < 0 ? 0.2 : 0, 0.46, z], [0.17, 0.15, 0.15]);
    for (const s of [-1, 1]) {
      rod(z < 0 ? 0xa8412e : 0x3a4c3a, [s * 0.56, 0.48, z + 0.12], [s * 0.5, 0.92, z + 0.16], 0.03, 0.03, 9);
      for (let i = 0; i < 3; i++) b(dark, [s * 0.52, 0.56 + i * 0.018, z], [0.06, 0.012, 1.0 - i * 0.22]);
    }
  }
  rod(steel, [0.18, 0.5, -1.4], [0.02, 0.56, 1.5], 0.032, 0.032, 10);
  rod(0x5d4a3a, [-0.3, 0.55, 0.4], [-0.52, 0.52, 2.5], 0.035, 0.035, 10);
  b(dark, [-0.3, 0.55, 0.5], [0.2, 0.13, 0.55], null, 0.04);
  // Costados delanteros: guardabarros con pasarrueda, hasta la puerta
  const arch = (s, z, r) => {
    s.lineTo(z + r, 0.62);
    s.absarc(z, 0.5, r, 0.22, Math.PI - 0.22, false);
  };
  for (const s of [-1, 1]) {
    plate(add, paint, s * 0.885, 0.07, (q) => {
      q.moveTo(-0.79, 0.62);
      arch(q, -AXLE, 0.57);
      q.lineTo(-2.42, 0.62);
      q.lineTo(-2.5, 0.78);
      q.lineTo(-2.5, 1.1);
      q.quadraticCurveTo(-2.47, 1.165, -2.36, 1.175);
      q.lineTo(-0.79, 1.235);
    });
    // Puerta con el marco de la ventanilla abierta
    plate(add, paint, s * 0.893, 0.07, (q) => {
      q.moveTo(0.27, 0.6);
      q.lineTo(-0.775, 0.6);
      q.lineTo(-0.775, 1.235);
      q.lineTo(0.27, 1.25);
    });
    // Parante trasero de la cabina y zócalo
    plate(add, paint, s * 0.885, 0.07, (q) => {
      q.moveTo(0.42, 0.6);
      q.lineTo(0.285, 0.6);
      q.lineTo(0.285, 1.25);
      q.lineTo(0.42, 1.25);
    });
    // Se inclina hacia adentro para encontrarse con el techo
    const post = [[0.918, 1.24, 0.275], [0.918, 1.24, 0.41], [0.775, 1.925, 0.35], [0.775, 1.925, 0.215]],
      flat = [0, 1, 2, 3].map((i) => [s * post[i][0], post[i][1], post[i][2]]),
      deep = flat.map(([x, y, z]) => [x - s * 0.06, y, z]),
      quads = [flat, deep, [flat[0], flat[3], deep[3], deep[0]], [flat[1], flat[2], deep[2], deep[1]]],
      pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(quads.flatMap(([a, b2, c, d]) => [a, b2, c, a, c, d, a, c, b2, a, d, c].flat()), 3));
    pg.computeVertexNormals();
    add(pg, paint, [0, 0, 0]);
    b(black, [s * 0.86, 0.575, -0.18], [0.1, 0.07, 1.22], null, 0.015);
    bent(add, black, [[s * 0.78, 0.57, -0.84], [s * 0.985, 0.5, -0.78], [s * 0.985, 0.5, 0.4], [s * 0.78, 0.57, 0.46]], 0.03, 11, 0.12);
    for (const z of [-0.6, 0.22]) rod(black, [s * 0.8, 0.56, z], [s * 0.985, 0.5, z], 0.02, 0.02, 8);
    // Nervio de estampado, moldura, manija y bisagras
    rib(add, lit, [s * 0.927, 1.08, -0.75], [s * 0.927, 1.08, 0.25], 0.03, 0.012, out(s));
    rib(add, lit, [s * 0.927, 0.72, -0.75], [s * 0.927, 0.72, 0.25], 0.024, 0.009, out(s));
    rib(add, lit, [s * 0.914, 1.06, 0.98], [s * 0.914, 1.06, 0.5], 0.03, 0.012, out(s));
    rib(add, lit, [s * 0.914, 1.06, 2.17], [s * 0.914, 1.06, 2.54], 0.03, 0.012, out(s));
    cut(add, shade, rounded(0.2, 0.062, 0.02), 0.012, 0.003, [s * 0.93, 1.14, 0.12], [0, s * rad, 0], 2);
    bent(add, black, [[s * 0.93, 1.15, 0.045], [s * 0.955, 1.15, 0.055], [s * 0.955, 1.15, 0.185], [s * 0.93, 1.15, 0.195]], 0.009, 7, 0.02, false, 2);
    rod(steel, [s * 0.93, 1.125, 0.19], [s * 0.94, 1.125, 0.19], 0.009, 0.009, 8);
    for (const y of [0.78, 1.1]) {
      b(shade, [s * 0.93, y, -0.785], [0.014, 0.075, 0.09], null, 0.004);
      rod(black, [s * 0.942, y - 0.042, -0.785], [s * 0.942, y + 0.042, -0.785], 0.011, 0.011, 8);
    }
    // Parante delantero, marco superior y burlete de la ventanilla
    rod(paint, [s * 0.86, 1.22, -0.98], [s * 0.735, 1.9, -0.47], 0.028, 0.023, 10);
    rod(paint, [s * 0.735, 1.905, -0.48], [s * 0.745, 1.905, 0.28], 0.036, 0.036, 10);
    b(black, [s * 0.888, 1.244, -0.25], [0.05, 0.016, 1.02]);
    plate(add, black, s * 0.86, 0.02, (q) => {
      q.moveTo(-0.8, 1.23);
      q.lineTo(-0.72, 1.23);
      q.lineTo(-0.72, 1.45);
    }, 0);
    // Espejo
    bent(add, black, [[s * 0.88, 1.24, -0.75], [s * 1.0, 1.275, -0.76], [s * 1.12, 1.3, -0.76], [s * 1.12, 1.53, -0.76], [s * 1.0, 1.52, -0.76], [s * 0.83, 1.35, -0.86]], 0.0095, 7, 0.05, false, 3);
    cut(add, black, rounded(0.15, 0.225, 0.035), 0.055, 0.016, [s * 1.09, 1.42, -0.738], null, 3);
    cut(add, 0x9fb2ba, rounded(0.12, 0.19, 0.024), 0.006, 0, [s * 1.09, 1.42, -0.71], null, 3);
    // Caja de carga: costado con pasarrueda, reborde y ganchos
    plate(add, paint, s * 0.88, 0.07, (q) => {
      q.moveTo(2.58, 0.66);
      arch(q, AXLE, 0.57);
      q.lineTo(0.46, 0.62);
      q.lineTo(0.46, 1.3);
      q.lineTo(2.58, 1.3);
    });
    b(black, [s * 0.875, 1.315, 1.52], [0.11, 0.035, 2.14], null, 0.012);
    for (const z of [0.75, 1.55, 2.35]) ring(steel, [s * 0.925, 1.24, z], 0.03, 0.007, [0, rad, 0], 9);
    b(shade, [s * 0.838, 1.13, 1.52], [0.02, 0.32, 2.1]);
    b(shade, [s * 0.7, 1.045, AXLE], [0.28, 0.2, 1.0], null, 0.06);
    // Aletines negros sobre las cuatro ruedas
    for (const z of [-AXLE, AXLE]) {
      const lip = [[0.9, 0.566], [0.93, 0.584], [0.99, 0.59], [1.02, 0.58], [1.024, 0.552]];
      wing(add, black, s, [0.5, z], -1.33, 1.33, lip, 20);
      wing(add, black, -s, [0.5, z], -1.33, 1.33, lip.map(([x, r]) => [-x + 0.004, r - 0.012]), 12);
      b(black, [s * 0.76, 1.09, z], [0.24, 0.02, 0.9]);
      b(black, [s * 0.66, 0.86, z], [0.03, 0.46, 1.1]);
      for (const d of [-1, 1]) b(black, [s * 0.76, 0.95, z + d * 0.5], [0.24, 0.32, 0.02], [d * 0.45, 0, 0]);
      for (let i = 0; i < 7; i++) {
        const a = -1.14 + i * 0.38;
        turn(add, steel, [[0, 0.012], [0.01, 0.01], [0.013, 0]], [s * 0.955, 0.5 + 0.586 * Math.cos(a), z + 0.586 * Math.sin(a)], [0, Math.cos(a), Math.sin(a)], 6);
      }
      flap(add, [s * 0.86, 0.67, z + 0.605], 0.28, 0.36);
    }
    // Faro, giro y luz trasera
    // Marco rectangular con el faro redondo hundido, giro al costado y luz de posición
    cut(add, black, rounded(0.31, 0.215, 0.03), 0.05, 0.012, [s * 0.665, 0.97, -2.503], null, 3);
    lamp(add, 0xe9e6d2, black, [s * 0.665, 0.97, -2.532], [0, 0, -1], 0.082, 0.03, 20, steel);
    cut(add, black, rounded(0.085, 0.215, 0.02), 0.05, 0.01, [s * 0.866, 0.97, -2.503], null, 2);
    cut(add, 0xf29635, rounded(0.064, 0.12, 0.016), 0.03, 0.01, [s * 0.866, 1.002, -2.522], null, 2);
    cut(add, 0xe9e6d2, rounded(0.064, 0.052, 0.014), 0.03, 0.01, [s * 0.866, 0.903, -2.522], null, 2);
    // Farol trasero: marco negro con tres lentes
    cut(add, black, rounded(0.095, 0.37, 0.018), 0.035, 0.008, [s * 0.866, 1.03, 2.592], null, 2);
    for (const [y, h, c] of [[1.115, 0.16, 0xa92f22], [0.985, 0.07, 0xf29635], [0.895, 0.07, 0xf0ead0]]) cut(add, c, rounded(0.073, h, 0.014), 0.024, 0.009, [s * 0.866, y, 2.61], null, 1);
  }
  // Trompa: panel, parrilla hundida con barras y capó abovedado con toma de aire
  b(paint, [0, 0.79, -2.47], [1.72, 0.16, 0.08], null, 0.02);
  b(0x0d0f0f, [0, 0.98, -2.45], [1.02, 0.24, 0.06]);
  b(black, [0, 1.095, -2.5], [1.06, 0.035, 0.05], null, 0.012);
  b(black, [0, 0.87, -2.5], [1.06, 0.03, 0.05], null, 0.012);
  for (let i = 0; i < 4; i++) b(dark, [0, 0.91 + i * 0.05, -2.505], [1.02, 0.018, 0.035]);
  for (let i = -5; i <= 5; i++) b(dark, [i * 0.095, 0.985, -2.485], [0.012, 0.22, 0.03]);
  loft(add, paint, [
    { z: -2.53, p: crown(0.87, 1.085, 0.05, 0.0) },
    { z: -2.52, p: crown(0.875, 1.135, 0.05, 0.004) },
    { z: -2.46, p: crown(0.88, 1.178, 0.05, 0.014) },
    { z: -2.2, p: crown(0.885, 1.205, 0.05, 0.03) },
    { z: -1.6, p: crown(0.885, 1.232, 0.05, 0.042) },
    { z: -1.0, p: crown(0.885, 1.255, 0.05, 0.048) },
    { z: -0.88, p: crown(0.885, 1.24, 0.05, 0.03) },
  ]);
  for (const s of [-1, 1]) {
    rod(shade, [s * 0.79, 1.197, -2.44], [s * 0.79, 1.262, -0.95], 0.005, 0.005, 5); // unión del capó
    for (const [z0, y0, z1, y1] of [[-2.2, 1.227, -1.6, 1.2645], [-1.6, 1.2645, -1.02, 1.2905]]) rib(add, lit, [s * 0.42, y0, z0], [s * 0.42, y1, z1], 0.04, 0.011, [0, 1, 0]);
    b(black, [s * 0.32, 1.283, -1.02], [0.3, 0.012, 0.07]);
    rod(black, [s * 0.12, 1.29, -0.98], [s * 0.55, 1.43, -0.86], 0.007, 0.007, 6); // limpiaparabrisas
  }
  // Toma de aire: joroba que nace del capó y se abre adelante, con su reja
  {
    const hump = (w, y, base) => [[-w - 0.03, base], [-w, y - 0.02], [-w + 0.03, y], [0, y + 0.006], [w - 0.03, y], [w, y - 0.02], [w + 0.03, base]];
    loft(add, paint, [
      { z: -1.86, p: hump(0.185, 1.326, 1.24) },
      { z: -1.84, p: hump(0.2, 1.336, 1.24) },
      { z: -1.7, p: hump(0.205, 1.34, 1.25) },
      { z: -1.5, p: hump(0.2, 1.327, 1.26) },
      { z: -1.32, p: hump(0.17, 1.285, 1.265) },
    ]);
    b(0x0b0d0d, [0, 1.287, -1.855], [0.35, 0.07, 0.006]);
    for (let i = 0; i < 3; i++) b(dark, [0, 1.272 + i * 0.019, -1.862], [0.35, 0.006, 0.01]);
    bent(add, black, [[-0.215, 1.245, -1.862], [-0.186, 1.326, -1.862], [0.186, 1.326, -1.862], [0.215, 1.245, -1.862]], 0.007, 6, 0.03, false, 3);
  }
  // Mampara, tablero, volante y consola
  b(shade, [0, 0.94, -0.9], [1.68, 0.62, 0.05]);
  b(black, [0, 1.21, -0.79], [1.66, 0.11, 0.26], null, 0.045);
  b(dark, [0, 1.08, -0.72], [1.62, 0.2, 0.14], null, 0.03);
  b(black, [-0.41, 1.265, -0.745], [0.36, 0.07, 0.12], null, 0.03);
  for (let i = 0; i < 3; i++) rod(i === 1 ? 0xd9d3b6 : 0xb9b498, [-0.52 + i * 0.11, 1.225, -0.653], [-0.52 + i * 0.11, 1.225, -0.647], 0.04, 0.04, 14);
  b(0x23312c, [0.02, 1.14, -0.648], [0.2, 0.07, 0.008]);
  for (const x of [-0.68, 0.2, 0.68]) b(0x0c0e0e, [x, 1.18, -0.65], [0.13, 0.05, 0.01]);
  rod(black, [-0.41, 1.12, -0.72], [-0.41, 1.26, -0.57], 0.032, 0.032, 10);
  rod(black, [0.02, 0.78, -0.42], [0.04, 1.06, -0.36], 0.012, 0.01, 8);
  e(black, [0.04, 1.075, -0.357], [0.026, 0.026, 0.026]);
  b(dark, [0, 0.8, -0.3], [0.2, 0.12, 0.7], null, 0.03);
  // Radio con su soporte
  b(0x3e4334, [0.13, 0.99, -0.64], [0.24, 0.09, 0.16], null, 0.012);
  // Piso, butacas con cinturón y tapizado de puertas
  b(dark, [0, 0.7, -0.25], [1.66, 0.05, 1.3]);
  for (const s of [-1, 1]) {
    // Butacas con el respaldo de hombros redondos y el cojín abultado
    cut(add, 0x4c4a40, rounded(0.5, 0.5, 0.09), 0.15, 0.04, [s * 0.41, 0.88, -0.1], [-rad, 0, 0], 2);
    cut(add, 0x4c4a40, rounded(0.48, 0.56, 0.13), 0.13, 0.04, [s * 0.41, 1.2, 0.17], [0.13, 0, 0], 3);
    cut(add, 0x3f3d35, rounded(0.26, 0.14, 0.05), 0.08, 0.025, [s * 0.41, 1.55, 0.225], [0.1, 0, 0], 2);
    rod(black, [s * 0.66, 1.62, 0.26], [s * 0.6, 0.98, 0.12], 0.012, 0.012, 6);
    b(dark, [s * 0.845, 0.95, -0.25], [0.02, 0.5, 0.98]);
    b(black, [s * 0.825, 1.1, -0.22], [0.05, 0.05, 0.4], null, 0.015);
  }
  // Pared trasera con luneta y techo
  b(paint, [0, 0.93, 0.385], [1.72, 0.68, 0.05]);
  b(paint, [0, 1.845, 0.31], [1.44, 0.11, 0.06], null, 0.02);
  for (const s of [-1, 1]) b(paint, [s * 0.67, 1.54, 0.35], [0.2, 0.62, 0.05], [-0.1, 0, s * 0.08]);
  loft(add, paint, [
    { z: -0.555, p: crown(0.735, 1.885, 0.06, 0.012) },
    { z: -0.53, p: crown(0.755, 1.93, 0.06, 0.022) },
    { z: -0.44, p: crown(0.768, 1.955, 0.06, 0.03) },
    { z: -0.1, p: crown(0.772, 1.965, 0.06, 0.036) },
    { z: 0.24, p: crown(0.768, 1.952, 0.06, 0.03) },
    { z: 0.335, p: crown(0.755, 1.925, 0.06, 0.02) },
    { z: 0.36, p: crown(0.735, 1.87, 0.06, 0.01) },
  ]);
  b(dark, [0, 1.905, -0.1], [1.42, 0.02, 0.76]); // tapizado del techo
  for (const s of [-1, 1]) rod(lit, [s * 0.4, 1.985, -0.4], [s * 0.4, 1.985, 0.22], 0.011, 0.011, 6);
  // Barra de luces en el techo
  for (const s of [-1, 1]) rod(black, [s * 0.6, 1.95, -0.42], [s * 0.6, 2.03, -0.44], 0.012, 0.012, 7);
  bar(add, black, [[2.008, -0.425], [2.008, -0.475], [2.018, -0.488], [2.082, -0.488], [2.092, -0.475], [2.088, -0.43], [2.07, -0.41], [2.03, -0.41]], 0.66, 0.012);
  for (let i = 0; i < 6; i++) {
    cut(add, 0xe2dfca, rounded(0.176, 0.052, 0.016), 0.02, 0.008, [-0.525 + i * 0.21, 2.05, -0.492], null, 1);
  }
  // Snorkel por el parante derecho y antena látigo
  bent(add, black, [[0.86, 1.13, -1.62], [0.955, 1.16, -1.44], [0.965, 1.2, -1.02], [0.83, 1.93, -0.5]], 0.043, 12, 0.13, false, 5);
  // Boca del snorkel: cabezal que se abre hacia adelante, con reja
  solid(add, black, [[1.9, 0.042, -0.47, -0.545], [1.955, 0.052, -0.455, -0.57], [2.0, 0.058, -0.45, -0.6], [2.08, 0.058, -0.455, -0.605], [2.1, 0.046, -0.475, -0.59]].map(([y, w, z1, z0]) => [[0.825 - w, y, z0 + 0.012], [0.825 - w + 0.012, y, z0], [0.825 + w - 0.012, y, z0], [0.825 + w, y, z0 + 0.012], [0.825 + w, y, z1 - 0.025], [0.825 + w - 0.03, y, z1], [0.825 - w + 0.03, y, z1], [0.825 - w, y, z1 - 0.025]]), 0.7);
  for (let i = 0; i < 4; i++) b(dark, [0.825, 2.014 + i * 0.018, -0.604], [0.085, 0.006, 0.01]);
  rod(black, [-0.86, 1.22, -1.15], [-0.86, 1.3, -1.15], 0.02, 0.014, 8);
  rod(black, [-0.86, 1.3, -1.15], [-0.93, 2.75, -0.95], 0.006, 0.003, 5);
  // Paragolpes con malacate y defensa de caños
  bar(add, black, [[0.585, -2.5], [0.585, -2.625], [0.608, -2.658], [0.65, -2.66], [0.66, -2.65], [0.7, -2.65], [0.71, -2.66], [0.752, -2.658], [0.775, -2.625], [0.775, -2.5]], 0.94, 0.035, 0.07);
  sheet(add, dark, [[0.47, -2.22], [0.48, -2.38], [0.525, -2.5], [0.6, -2.58]], -0.58, 0.58, 0.018);
  for (const x of [-0.34, 0, 0.34]) rib(add, dark, [x, 0.471, -2.28], [x, 0.505, -2.47], 0.05, 0.014, [0, -1, -0.2]);
  winch(add, [0, 0.853, -2.58], -1, 0.135, 0.088);
  for (const s of [-1, 1]) {
    bent(add, black, [[s * 0.44, 1.13, -2.622], [s * 0.89, 1.12, -2.59], [s * 0.9, 0.75, -2.575]], 0.022, 10, 0.12);
    for (const x of [0.44, 0.9]) b(black, [s * x, 0.781, -2.58 - (x < 0.5 ? 0.035 : 0)], [0.1, 0.014, 0.09], null, 0.004);
    lamp(add, 0xddd8bc, black, [s * 0.25, 1.085, -2.668], [0, 0, -1], 0.062, 0.07, 14);
    rod(black, [s * 0.25, 1.19, -2.625], [s * 0.25, 1.14, -2.64], 0.011, 0.011, 7);
    shackle(add, 0x9c3b28, black, [s * 0.74, 0.68, -2.65], -1);
  }
  bent(add, black, [[-0.44, 0.76, -2.625], [-0.44, 1.205, -2.62], [0.44, 1.205, -2.62], [0.44, 0.76, -2.625]], 0.03, 12, 0.12, false, 5);
  rod(black, [-0.44, 0.955, -2.623], [0.44, 0.955, -2.623], 0.02, 0.02, 10);
  // Caja: piso acanalado, frente, compuerta con cadenas y paragolpes trasero
  b(dark, [0, 0.925, 1.52], [1.72, 0.05, 2.14]);
  for (let i = -7; i <= 7; i++) b(0x3b3d37, [i * 0.112, 0.953, 1.52], [0.05, 0.014, 2.1]);
  b(paint, [0, 1.12, 0.475], [1.7, 0.38, 0.05]);
  b(paint, [0, 1.09, 2.59], [1.62, 0.4, 0.06], null, 0.015);
  // Estampado de la compuerta: marco de media caña, manija embutida, bisagras y trabas
  for (const s of [-1, 1]) {
    rib(add, lit, [s * 0.68, 0.97, 2.619], [s * 0.68, 1.18, 2.619], 0.032, 0.011, [0, 0, 1]);
    rib(add, lit, [s * 0.12, 0.96, 2.619], [s * 0.62, 1.17, 2.619], 0.032, 0.011, [0, 0, 1]);
    rib(add, lit, [s * 0.12, 1.17, 2.619], [s * 0.62, 0.96, 2.619], 0.032, 0.011, [0, 0, 1]);
    b(shade, [s * 0.5, 0.9, 2.626], [0.09, 0.07, 0.014], null, 0.005);
    rod(black, [s * 0.5 - 0.055, 0.875, 2.636], [s * 0.5 + 0.055, 0.875, 2.636], 0.014, 0.014, 8);
    b(shade, [s * 0.77, 1.25, 2.626], [0.06, 0.045, 0.014], null, 0.005);
    shackle(add, 0x9c3b28, black, [s * 0.74, 0.65, 2.68], 1);
  }
  cut(add, shade, rounded(0.24, 0.075, 0.02), 0.012, 0.003, [0, 1.225, 2.624], null, 2);
  bent(add, black, [[-0.09, 1.23, 2.628], [-0.085, 1.23, 2.652], [0.085, 1.23, 2.652], [0.09, 1.23, 2.628]], 0.009, 7, 0.02, false, 2);
  bar(add, black, [[0.58, 2.56], [0.58, 2.66], [0.6, 2.69], [0.632, 2.692], [0.64, 2.684], [0.67, 2.684], [0.678, 2.692], [0.7, 2.69], [0.72, 2.66], [0.72, 2.56]], 0.92, 0.03, -0.05);
  b(steel, [0, 0.725, 2.64], [0.6, 0.008, 0.1]);
  b(black, [0, 0.545, 2.6], [0.15, 0.13, 0.05], null, 0.01);
  turn(add, dark, [[0, 0.036], [0.05, 0.03], [0.06, 0.022], [0.06, 0]], [0, 0.535, 2.62], [0, 0, 1], 12);
  bent(add, steel, [[0, 0.535, 2.665], [0, 0.49, 2.7], [0, 0.49, 2.76], [0, 0.555, 2.77], [0, 0.575, 2.735]], 0.015, 8, 0.04, false, 3);
  // Arco antivuelco pegado a la cabina
  for (const s of [-1, 1]) {
    rod(black, [s * 0.79, 1.5, 0.51], [s * 0.82, 1.3, 1.05], 0.026, 0.026, 10);
  }
  bent(add, black, [[-0.8, 0.95, 0.52], [-0.785, 1.97, 0.5], [0.785, 1.97, 0.5], [0.8, 0.95, 0.52]], 0.034, 12, 0.15, false, 5);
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
  const [body, fine] = split('paint');
  for (const m of [body, fine]) {
    weather(m.geometry);
    m.material = camoFor('paint', team);
  }
  body.name = 'body';
  v.add(body, fine);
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
      const wheel = rubber();
      wheel.position.set(0.86 * s, 0.46, z);
      wheel.scale.setScalar(1.07);
      wheel.name = 'wheel';
      v.add(wheel);
    }
  for (const z of [2.71, -2.69]) {
    const tag = label(team ? 'V2 • 612' : 'V1 • 610');
    tag.scale.set(0.42, 0.088, 1);
    tag.position.set(z > 0 ? -0.5 : 0.42, 0.655, z > 0 ? 2.695 : -2.664);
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
