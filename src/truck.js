import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor, V } from './parts.js';
import { rubber, weather, updateJeep, forearm, upperArm, place } from './jeep.js';
import { HMG } from './shared.js';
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

// Chapa recortada con la silueta lateral (z, y), de espesor t, centrada en x.
function plate(add, c, x, t, pts, bevel = 0.012, holes = []) {
  const s = new T.Shape();
  pts(s);
  for (const h of holes) {
    const p = new T.Path();
    h(p);
    s.holes.push(p);
  }
  const g = new T.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 14 });
  g.rotateY(-rad);
  g.translate(x + (t - bevel * 2) / 2, 0, 0);
  add(g, c, [0, 0, 0]);
}
// Superficie continua entre secciones: cada una es una z y su perfil de puntos (x, y).
function loft(add, c, rows) {
  const n = rows[0].p.length,
    pos = [],
    uv = [],
    idx = [];
  rows.forEach(({ z, p }) => p.forEach(([x, y, dz = 0]) => (pos.push(x, y, z + dz), uv.push(x * 0.5, z * 0.5))));
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + 1,
        d = a + n,
        e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  add(g, c, [0, 0, 0]);
}
// Perfil de tapa abovedada: del borde izquierdo al derecho, con esquinas redondeadas.
const crown = (w, y, r, up, n = 9) =>
  Array.from({ length: n * 2 + 1 }, (_, i) => {
    const u = (i - n) / n,
      x = Math.sign(u) * w * Math.min(1, Math.abs(u) * 1.06),
      edge = Math.max(0, (Math.abs(x) - (w - r)) / r);
    return [x, y + up * (1 - (x / w) ** 2) - r * (1 - Math.sqrt(Math.max(0, 1 - edge * edge)))];
  });

// Ametralladora pesada: cajón de mecanismos, camisa perforada, caño largo con freno de boca, cinta
// y cajón de munición. Origen en el muñón; el caño va hacia -Z.
function heavyGun() {
  const g = group();
  g.name = 'gun';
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
    { b, e, rod, ring, end, add } = parts(1),
    paint = team ? 0x9a8762 : 0x596049,
    lit = team ? 0xab9871 : 0x687057,
    shade = team ? 0x6d5f45 : 0x3c4233;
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
    rod(black, [s * 0.985, 0.5, -0.78], [s * 0.985, 0.5, 0.4], 0.032, 0.032, 10);
    for (const z of [-0.6, 0.22]) rod(black, [s * 0.84, 0.55, z], [s * 0.985, 0.5, z], 0.022, 0.022, 8);
    // Nervio de estampado, moldura, manija y bisagras
    b(lit, [s * 0.922, 1.08, -0.25], [0.016, 0.022, 1.0], null, 0.006);
    b(lit, [s * 0.914, 1.06, 1.55], [0.016, 0.022, 2.0], null, 0.006);
    b(black, [s * 0.932, 1.14, 0.12], [0.028, 0.035, 0.16], null, 0.012);
    b(shade, [s * 0.927, 1.14, 0.12], [0.012, 0.06, 0.2], null, 0.004);
    for (const y of [0.78, 1.1]) b(shade, [s * 0.928, y, -0.765], [0.018, 0.07, 0.03]);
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
    rod(black, [s * 0.88, 1.27, -0.72], [s * 1.06, 1.36, -0.74], 0.013, 0.013, 8);
    b(black, [s * 1.09, 1.42, -0.74], [0.15, 0.22, 0.07], null, 0.025);
    b(0x9fb2ba, [s * 1.09, 1.42, -0.702], [0.12, 0.18, 0.006]);
    // Caja de carga: costado con pasarrueda, reborde y ganchos
    plate(add, paint, s * 0.88, 0.07, (q) => {
      q.moveTo(2.58, 0.66);
      arch(q, AXLE, 0.57);
      q.lineTo(0.46, 0.62);
      q.lineTo(0.46, 1.3);
      q.lineTo(2.58, 1.3);
    });
    b(black, [s * 0.875, 1.315, 1.52], [0.11, 0.035, 2.14], null, 0.012);
    for (const z of [0.75, 1.55, 2.35]) ring(steel, [s * 0.925, 1.24, z], 0.03, 0.007, [0, rad, 0], 12);
    b(shade, [s * 0.838, 1.13, 1.52], [0.02, 0.32, 2.1]);
    b(shade, [s * 0.7, 1.05, AXLE], [0.28, 0.2, 0.95], null, 0.05);
    // Aletines negros sobre las cuatro ruedas
    for (const z of [-AXLE, AXLE]) {
      const t = new T.TorusGeometry(0.585, 0.034, 8, 30, Math.PI - 0.34);
      t.scale(1, 1, 1.7);
      t.rotateZ(0.17);
      t.rotateY(-rad);
      add(t, black, [s * 0.93, 0.5, z]);
      b(black, [s * 0.76, 1.09, z], [0.24, 0.02, 0.9]);
      b(black, [s * 0.66, 0.86, z], [0.03, 0.46, 1.1]);
      for (const d of [-1, 1]) b(black, [s * 0.76, 0.95, z + d * 0.5], [0.24, 0.32, 0.02], [d * 0.45, 0, 0]);
      for (let i = 0; i < 7; i++) {
        const a = 0.35 + (i * (Math.PI - 0.7)) / 6;
        rod(steel, [s * 0.975, 0.5 + 0.585 * Math.sin(a), z + 0.585 * Math.cos(a)], [s * 0.99, 0.5 + 0.585 * Math.sin(a), z + 0.585 * Math.cos(a)], 0.011, 0.009, 6);
      }
      b(black, [s * 0.84, 0.4, z + 0.62], [0.27, 0.34, 0.018]); // barrero
    }
    // Faro, giro y luz trasera
    b(black, [s * 0.69, 0.97, -2.505], [0.36, 0.2, 0.05], null, 0.02);
    b(0xe9e6d2, [s * 0.67, 0.97, -2.53], [0.27, 0.145, 0.022], null, 0.02);
    b(0xf29635, [s * 0.86, 0.97, -2.515], [0.07, 0.145, 0.05], null, 0.015);
    for (const x of [0.6, 0.67, 0.74]) b(0xbfc0b4, [s * x, 0.97, -2.542], [0.004, 0.13, 0.004]);
    b(0xa92f22, [s * 0.86, 1.08, 2.6], [0.08, 0.26, 0.035], null, 0.01);
    b(0xf0ead0, [s * 0.86, 0.915, 2.6], [0.08, 0.06, 0.035], null, 0.01);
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
    rod(lit, [s * 0.42, 1.228, -2.35], [s * 0.5, 1.292, -1.05], 0.012, 0.012, 7);
    b(black, [s * 0.32, 1.283, -1.02], [0.3, 0.012, 0.07]);
    rod(black, [s * 0.12, 1.29, -0.98], [s * 0.55, 1.43, -0.86], 0.007, 0.007, 6); // limpiaparabrisas
  }
  b(paint, [0, 1.285, -1.62], [0.42, 0.055, 0.42], [0.04, 0, 0], 0.022);
  b(0x0b0d0d, [0, 1.29, -1.835], [0.36, 0.036, 0.012]);
  b(0x55201a, [0.62, 1.262, -2.12], [0.05, 0.012, 0.09]);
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
    b(0x4c4a40, [s * 0.41, 0.88, -0.1], [0.5, 0.15, 0.5], null, 0.05);
    b(0x4c4a40, [s * 0.41, 1.2, 0.17], [0.48, 0.56, 0.13], [0.13, 0, 0], 0.05);
    b(0x3f3d35, [s * 0.41, 1.55, 0.225], [0.26, 0.14, 0.08], [0.1, 0, 0], 0.03);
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
  b(black, [0, 2.05, -0.45], [1.3, 0.085, 0.075], null, 0.016);
  for (let i = 0; i < 8; i++) b(0xe2dfca, [-0.56 + i * 0.16, 2.05, -0.49], [0.13, 0.058, 0.008], null, 0.003);
  // Snorkel por el parante derecho y antena látigo
  rod(black, [0.93, 1.16, -1.5], [0.965, 1.2, -1.02], 0.045, 0.045, 10);
  rod(black, [0.965, 1.2, -1.02], [0.83, 1.95, -0.5], 0.042, 0.042, 10);
  b(black, [0.825, 2.02, -0.51], [0.11, 0.14, 0.17], null, 0.03);
  rod(black, [-0.86, 1.22, -1.15], [-0.86, 1.3, -1.15], 0.02, 0.014, 8);
  rod(black, [-0.86, 1.3, -1.15], [-0.93, 2.75, -0.95], 0.006, 0.003, 5);
  // Paragolpes con malacate y defensa de caños
  b(black, [0, 0.68, -2.58], [1.84, 0.19, 0.16], null, 0.03);
  b(dark, [0, 0.55, -2.5], [1.2, 0.03, 0.3], [-0.5, 0, 0]);
  for (const s of [-1, 1]) {
    rod(black, [s * 0.44, 0.72, -2.64], [s * 0.44, 1.16, -2.62], 0.03, 0.03, 10);
    rod(black, [s * 0.44, 1.16, -2.62], [s * 0.38, 1.205, -2.6], 0.03, 0.03, 10);
    rod(black, [s * 0.44, 1.08, -2.63], [s * 0.87, 0.92, -2.6], 0.024, 0.024, 10);
    rod(black, [s * 0.87, 0.92, -2.6], [s * 0.87, 0.72, -2.6], 0.024, 0.024, 10);
    rod(0xddd8bc, [s * 0.25, 1.1, -2.66], [s * 0.25, 1.1, -2.69], 0.068, 0.068, 16);
    rod(black, [s * 0.25, 1.1, -2.6], [s * 0.25, 1.1, -2.665], 0.055, 0.076, 16);
    ring(0x9c3b28, [s * 0.72, 0.64, -2.68], 0.045, 0.013, [rad, 0, 0], 12);
  }
  rod(black, [-0.38, 1.205, -2.6], [0.38, 1.205, -2.6], 0.03, 0.03, 10);
  rod(black, [-0.44, 0.93, -2.635], [0.44, 0.93, -2.635], 0.022, 0.022, 10);
  rod(steel, [-0.14, 0.76, -2.66], [0.14, 0.76, -2.66], 0.045, 0.045, 14);
  for (let i = 0; i < 8; i++) ring(worn, [-0.12 + i * 0.034, 0.76, -2.66], 0.046, 0.006, [0, rad, 0], 12);
  // Caja: piso acanalado, frente, compuerta con cadenas y paragolpes trasero
  b(dark, [0, 0.925, 1.52], [1.72, 0.05, 2.14]);
  for (let i = -7; i <= 7; i++) b(0x3b3d37, [i * 0.112, 0.953, 1.52], [0.05, 0.014, 2.1]);
  b(paint, [0, 1.12, 0.475], [1.7, 0.38, 0.05]);
  b(paint, [0, 1.09, 2.59], [1.62, 0.4, 0.06], null, 0.015);
  b(shade, [0, 1.1, 2.622], [1.1, 0.2, 0.012], null, 0.004);
  b(black, [0, 1.235, 2.63], [0.2, 0.045, 0.02], null, 0.008);
  b(black, [0, 0.65, 2.63], [1.8, 0.14, 0.12], null, 0.025);
  b(steel, [0, 0.725, 2.64], [0.6, 0.008, 0.1]);
  b(black, [0, 0.55, 2.62], [0.1, 0.1, 0.16]);
  // Arco antivuelco pegado a la cabina
  for (const s of [-1, 1]) {
    rod(black, [s * 0.8, 0.95, 0.52], [s * 0.78, 1.86, 0.5], 0.034, 0.034, 12);
    rod(black, [s * 0.78, 1.86, 0.5], [s * 0.66, 1.97, 0.5], 0.034, 0.034, 12);
    e(black, [s * 0.78, 1.86, 0.5], [0.035, 0.035, 0.035]);
    rod(black, [s * 0.79, 1.5, 0.51], [s * 0.82, 1.3, 1.05], 0.026, 0.026, 10);
  }
  rod(black, [-0.67, 1.97, 0.5], [0.67, 1.97, 0.5], 0.034, 0.034, 12);
  // Pedestal: base abulonada, columna con refuerzos y muñón
  const pz = HMG.z;
  b(gunmetal, [0, 0.968, pz], [0.52, 0.024, 0.52], null, 0.006);
  for (const x of [-1, 1]) for (const z of [-1, 1]) rod(steel, [x * 0.21, 0.98, pz + z * 0.21], [x * 0.21, 1.0, pz + z * 0.21], 0.02, 0.02, 6);
  rod(gunmetal, [0, 0.97, pz], [0, 1.95, pz], 0.075, 0.058, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    rod(gunmetal, [Math.cos(a) * 0.24, 0.985, pz + Math.sin(a) * 0.24], [Math.cos(a) * 0.06, 1.4, pz + Math.sin(a) * 0.06], 0.02, 0.018, 8);
  }
  rod(steel, [0, 1.93, pz], [0, 1.99, pz], 0.085, 0.085, 18);
  // Carga: cajones de munición, bidones y lona atada contra la compuerta y la cabina
  const wood = 0x6f5a3c;
  for (const s of [-1, 1]) {
    b(0x4d5237, [s * 0.66, 1.06, 2.38], [0.26, 0.2, 0.32], null, 0.014);
    b(0x3f442d, [s * 0.66, 1.168, 2.38], [0.27, 0.018, 0.33], null, 0.006);
  }
  b(0xc9b468, [-0.66, 1.07, 2.217], [0.15, 0.03, 0.002]);
  b(0x4d5237, [0.65, 1.27, 2.4], [0.2, 0.18, 0.28], [0, 0.18, 0], 0.014);
  b(wood, [-0.62, 1.07, 0.72], [0.36, 0.22, 0.4], null, 0.008);
  for (const z of [0.6, 0.84]) b(0x52422c, [-0.62, 1.07, z], [0.37, 0.23, 0.03]);
  for (const x of [0.52, 0.7]) {
    b(team ? 0x7d6b47 : 0x474e36, [x, 1.2, 0.64], [0.155, 0.46, 0.32], null, 0.03);
    b(team ? 0x6a5a3b : 0x3b412d, [x, 1.2, 0.803], [0.09, 0.28, 0.012], null, 0.004);
    b(black, [x, 1.455, 0.64], [0.03, 0.05, 0.2], null, 0.012);
  }
  // Vainas servidas en el piso
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      r = 0.24 + 0.021 * i,
      x = Math.cos(a) * r * 0.85 + 0.05,
      z = pz + Math.sin(a) * r;
    rod(0xb98a3c, [x, 0.972, z], [x + 0.075 * Math.cos(i * 1.7), 0.972, z + 0.075 * Math.sin(i * 1.7)], 0.0105, 0.0105, 7);
  }
  const body = end('paint');
  weather(body.geometry);
  body.material = camoFor('paint', team);
  body.name = 'body';
  v.add(body);
  // Lona y red enrolladas (malla mate aparte)
  {
    const { b: cb, rod: cr, end: ce } = parts(1),
      net = team ? 0x85754f : 0x4b5238;
    for (let i = 0; i < 12; i++) cr(i % 3 ? net : team ? 0x6a5c40 : 0x363c2a, [-0.6 + i * 0.1, 2.045 + 0.01 * Math.sin(i * 2.3), 0.12 + 0.01 * Math.cos(i * 1.7)], [-0.49 + i * 0.1, 2.045 + 0.01 * Math.sin(i * 2.3 + 1), 0.12], 0.07 + 0.008 * Math.sin(i * 3.1), 0.075, 9);
    for (const x of [-0.34, 0.36]) cb(black, [x, 2.045, 0.12], [0.03, 0.17, 0.17], null, 0.05);
    // Bolsas de arena sobre el piso, contra los costados
    for (let i = 0; i < 4; i++) cb(team ? 0xa8956b : 0x7d7657, [(i % 2 ? 1 : -1) * 0.7, 1.2, 1.4 + (i > 1 ? 0.33 : 0)], [0.24, 0.12, 0.31], [0, i * 0.09, 0], 0.052);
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
    tag.position.set(z > 0 ? -0.5 : 0, 0.655, z > 0 ? 2.695 : -2.668);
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
  elbow = V(0, 0, 0),
  reach = V(0, 0, 0),
  bend = V(0, 0, 0);
export function gunnerHands(obj, on) {
  if (!on) return void rig?.removeFromParent();
  const gun = obj?.getObjectByName('gun');
  if (!gun) return;
  if (!rig) {
    rig = group();
    rig.add(grips());
    for (const s of [-1, 1]) {
      const a = forearm(),
        b = upperArm();
      wrist.set(s * 0.114, -0.024, 0.505);
      shoulder.set(s * 0.215, -0.13, HMG.back + 0.1);
      reach.subVectors(wrist, shoulder);
      const d = reach.length(),
        F = 0.3,
        U = 0.31;
      reach.normalize();
      const along = (U * U - F * F + d * d) / (2 * d),
        h = Math.sqrt(Math.max(U * U - along * along, 0));
      bend.set(s * 0.75, -0.75, 0.1);
      bend.addScaledVector(reach, -bend.dot(reach)).normalize();
      elbow.copy(shoulder).addScaledVector(reach, along).addScaledVector(bend, h);
      place(a, wrist, elbow, F);
      place(b, elbow, shoulder, U);
      rig.add(a, b);
    }
  }
  if (rig.parent !== gun) gun.add(rig);
}
