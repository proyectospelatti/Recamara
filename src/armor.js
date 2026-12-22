// Blindado de orugas con torreta. Frente hacia -Z, como el 4×4.
import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { tilt, weather, char } from './jeep.js';
import { CANNON } from './shared.js';

const black = 0x1d201d,
  steel = 0x5c5e55,
  dark = 0x34362f,
  rubber = 0x262723;
let treadTex = null;
const cache = [];

// Oruga de eslabones: el contorno pasa por la rueda motriz, las ruedas de apoyo, la tensora
// y los rodillos de retorno. Cada eslabón es una instancia que recorre ese contorno.
const LINK = 0.17,
  TRACK_X = 1.28,
  // [z, y, radio] de cada rueda, más medio espesor del eslabón
  WHEELS = [
    [-3.0, 0.62, 0.33],
    ...[0, 1, 2, 3, 4, 5].map((i) => [-2.3 + i * 0.92, 0.38, 0.33]),
    ...[-1.5, 0, 1.5].map((z) => [z, 0.86, 0.09]),
    [3.0, 0.6, 0.28],
  ];
let loop = null,
  linkParts = null;
// Contorno cerrado en el plano (z, y), en sentido horario, con puntos cada pocos centímetros.
function trackLoop() {
  if (loop) return loop;
  const pts = [];
  for (const [z, y, r] of WHEELS)
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      pts.push([z + Math.cos(a) * (r + 0.03), y + Math.sin(a) * (r + 0.03)]);
    }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lower = [],
    upper = [];
  for (const p of pts) {
    while (lower.length > 1 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length > 1 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1)).reverse(); // horario
  const acc = [0];
  for (let i = 1; i <= hull.length; i++) {
    const a = hull[i - 1],
      b = hull[i % hull.length];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = acc[hull.length],
    count = Math.round(length / LINK),
    // Tabla de muestras equidistantes para ubicar cada eslabón sin buscar
    steps = count * 8,
    table = new Float32Array(steps * 2);
  for (let k = 0, j = 0; k < steps; k++) {
    const d = (k / steps) * length;
    while (acc[j + 1] < d) j++;
    const a = hull[j],
      b = hull[(j + 1) % hull.length],
      f = (d - acc[j]) / (acc[j + 1] - acc[j] || 1);
    table[k * 2] = a[0] + (b[0] - a[0]) * f;
    table[k * 2 + 1] = a[1] + (b[1] - a[1]) * f;
  }
  return (loop = { length, count, steps, table });
}
// Eslabón: zapata con grampa hacia afuera, guía central hacia adentro y pernos a los lados.
function linkMesh() {
  if (!linkParts) {
    const { b, rod, end } = parts(1);
    b(dark, [0, 0, 0], [0.54, 0.045, LINK * 0.86]);
    b(rubber, [0, 0.032, 0], [0.5, 0.03, 0.045]);
    b(steel, [0, -0.05, 0], [0.06, 0.07, LINK * 0.55]);
    for (const s of [-1, 1]) rod(steel, [s * 0.27, 0, LINK * 0.43], [s * 0.3, 0, LINK * 0.43], 0.022, 0.022, 6);
    const m = end('tread');
    linkParts = { geometry: m.geometry, material: m.material };
  }
  const { count } = trackLoop(),
    belts = [];
  for (const s of [-1, 1]) {
    const m = new T.InstancedMesh(linkParts.geometry, linkParts.material, count);
    m.name = s < 0 ? 'trackL' : 'trackR';
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.side = s;
    belts.push(m);
  }
  return belts;
}
const _m = new T.Matrix4(),
  _q = new T.Quaternion(),
  _p = new T.Vector3(),
  _e = new T.Euler(),
  _one = new T.Vector3(1, 1, 1);
// Ubica los eslabones de un lado según cuánto avanzó la oruga (metros).
function placeLinks(mesh, travel) {
  const { length, count, steps, table } = trackLoop(),
    pitch = length / count;
  for (let i = 0; i < count; i++) {
    let d = (i * pitch - travel) % length;
    if (d < 0) d += length;
    const f = (d / length) * steps,
      k = Math.floor(f) % steps,
      n = (k + 1) % steps,
      t = f - Math.floor(f),
      z = table[k * 2] + (table[n * 2] - table[k * 2]) * t,
      y = table[k * 2 + 1] + (table[n * 2 + 1] - table[k * 2 + 1]) * t,
      // Dirección del tramo: un poco más allá en el contorno
      ahead = ((k + 4) % steps) * 2,
      back = ((k - 4 + steps) % steps) * 2,
      tz = table[ahead] - table[back],
      ty = table[ahead + 1] - table[back + 1];
    _e.set(Math.atan2(-ty, tz), 0, 0);
    _q.setFromEuler(_e);
    _p.set(mesh.userData.side * TRACK_X, y, z);
    mesh.setMatrixAt(i, _m.compose(_p, _q, _one));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function build(team) {
  const v = group(),
    { b, rod, ring, e, end } = parts(),
    olive = team ? 0x8c7650 : 0x4f563e,
    lit = team ? 0xa89068 : 0x666d51,
    flag = team ? 0xdb7d36 : 0x509cb6;
  v.add(shadow(4.2, 8.2));
  // Casco bajo: frente largo muy inclinado hacia abajo (-0.36 rad) con nervios rompeolas,
  // laterales verticales, techo con escotillas de la tropa y portones traseros con depósitos.
  const gA = -0.36,
    gCY = 1.19,
    gCZ = -2.55;
  const glacisPt = (lx, lz, lift = 0.06) => [
    lx,
    gCY - lz * Math.sin(gA) + lift * Math.cos(gA),
    gCZ + lz * Math.cos(gA) + lift * Math.sin(gA),
  ];
  b(dark, [0, 0.72, 0.1], [2.3, 0.5, 6.0]);
  b(olive, [0, 1.22, 0.55], [2.62, 0.6, 4.9], null, 0.03); // laterales y techo
  b(olive, [0, gCY, gCZ], [2.5, 0.12, 1.78], [gA, 0, 0], 0.02); // glacis largo
  b(olive, [0, 0.72, -3.28], [2.4, 0.44, 0.14], [-0.9, 0, 0], 0.02); // frente inferior
  for (let i = 0; i < 4; i++) b(lit, glacisPt(0, 0.35 - i * 0.35, 0.075), [2.3, 0.035, 0.06], [gA, 0, 0]); // nervios
  b(olive, [0, 1.53, 1.0], [2.62, 0.08, 3.9], null, 0.02); // techo
  b(olive, [0, 1.15, 3.04], [2.5, 0.78, 0.1], [-0.12, 0, 0], 0.02); // trasera inclinada
  // Escotilla y periscopios del conductor (adelante, izquierda) y rejillas del motor (derecha)
  b(dark, glacisPt(-0.62, 0.45, 0.08), [0.6, 0.06, 0.6], [gA, 0, 0], 0.03);
  for (let i = 0; i < 3; i++) b(0x5d8fa6, glacisPt(-0.8 + i * 0.18, 0.18, 0.11), [0.12, 0.05, 0.03], [gA, 0, 0]);
  for (let i = 0; i < 7; i++) b(black, glacisPt(0.38 + i * 0.1, 0.3, 0.068), [0.05, 0.02, 0.75], [gA, 0, 0]);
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
    // Faros blindados sobre el glacis y ganchos de remolque
    const hl = glacisPt(s * 0.95, 0.35, 0.12);
    b(dark, hl, [0.2, 0.14, 0.14], [gA, 0, 0], 0.03);
    rod(0xe8e0bf, glacisPt(s * 0.95, 0.27, 0.12), glacisPt(s * 0.95, 0.25, 0.12), 0.05);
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
  // Eslabones de repuesto en el frente, defensa de faros, caja de herramientas y bidones.
  for (let i = 0; i < 6; i++) {
    b(dark, glacisPt(-0.44 + i * 0.176, -0.66, 0.1), [0.15, 0.05, 0.3], [gA, 0, 0], 0.012);
    b(steel, glacisPt(-0.44 + i * 0.176, -0.66, 0.135), [0.05, 0.03, 0.12], [gA, 0, 0]);
  }
  b(black, glacisPt(0, -0.66, 0.14), [1.12, 0.02, 0.05], [gA, 0, 0]);
  for (const s of [-1, 1]) {
    for (const dx of [-0.14, 0.14]) rod(black, glacisPt(s * 0.95 + dx, 0.12, 0.06), glacisPt(s * 0.95 + dx, 0.2, 0.26), 0.014, 0.014, 6);
    rod(black, glacisPt(s * 0.95 - 0.14, 0.2, 0.26), glacisPt(s * 0.95 + 0.14, 0.2, 0.26), 0.014, 0.014, 6);
    // Uniones de los faldones, bulones y estribo
    for (let i = 0; i < 5; i++) b(black, [s * 1.597, 1.09, -1.92 + i * 1.0], [0.008, 0.38, 0.018]);
    for (let i = 0; i < 12; i++) rod(steel, [s * 1.594, 0.95, -2.75 + i * 0.52], [s * 1.606, 0.95, -2.75 + i * 0.52], 0.02, 0.02, 6);
    rod(black, [s * 1.6, 0.78, -2.1], [s * 1.6, 0.78, -1.75], 0.016, 0.016, 6);
    // Guardabarros de goma adelante y atrás
    b(rubber, [s * 1.29, 0.98, -3.34], [0.56, 0.26, 0.03], [0.35, 0, 0], 0.01);
    b(rubber, [s * 1.29, 0.92, 3.2], [0.56, 0.36, 0.03], [-0.12, 0, 0], 0.01);
  }
  // Herramientas y cable de remolque sobre el techo del casco
  rod(0x6b5236, [1.02, 1.6, 0.9], [1.02, 1.6, 2.3], 0.02, 0.02, 8);
  b(steel, [1.02, 1.6, 2.42], [0.2, 0.016, 0.24], null, 0.005);
  rod(0x6b5236, [1.14, 1.6, 1.0], [1.14, 1.6, 2.0], 0.018, 0.018, 8);
  b(steel, [1.14, 1.61, 0.96], [0.07, 0.06, 0.18], null, 0.01);
  for (let i = 0; i < 8; i++) rod(0x4a4c47, [-1.08 - 0.03 * Math.sin(i * 0.8), 1.6, 0.8 + i * 0.26], [-1.08 - 0.03 * Math.sin((i + 1) * 0.8), 1.6, 0.8 + (i + 1) * 0.26], 0.022, 0.022, 7);
  const hull = end('armor');
  hull.material = camoFor('armor', team);
  weather(hull.geometry);
  v.add(hull);

  // Tren de rodaje: ruedas de apoyo, rueda motriz adelante y tensora atrás
  const wheels = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const { rod: r, ring: rg0, end: done } = parts(1);
      r(rubber, [-0.2, 0, 0], [0.2, 0, 0], 0.33, 0.33, 24);
      // Disco pintado, hundido en la goma, con maza, bulones y agujeros.
      r(olive, [-0.205, 0, 0], [0.205, 0, 0], 0.255, 0.255, 22);
      rg0(steel, [s * 0.206, 0, 0], 0.25, 0.012, [0, rad, 0], 22);
      r(dark, [-0.225, 0, 0], [0.225, 0, 0], 0.1, 0.1, 14);
      r(steel, [-0.24, 0, 0], [0.24, 0, 0], 0.05, 0.05, 10);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        r(black, [s * 0.2, 0.18 * Math.cos(a), 0.18 * Math.sin(a)], [s * 0.208, 0.18 * Math.cos(a), 0.18 * Math.sin(a)], 0.03, 0.03, 8);
        r(steel, [s * 0.22, 0.075 * Math.cos(a + 0.5), 0.075 * Math.sin(a + 0.5)], [s * 0.234, 0.075 * Math.cos(a + 0.5), 0.075 * Math.sin(a + 0.5)], 0.013, 0.013, 6);
      }
      const w = done('tread');
      w.position.set(s * 1.28, 0.38, -2.3 + i * 0.92);
      w.name = 'wheel';
      w.userData.r = 0.33;
      v.add(w);
      wheels.push(w);
    }
    // Rodillos de retorno que sostienen la oruga arriba
    for (const z of [-1.5, 0, 1.5]) {
      const { rod: r3, end: done } = parts(1);
      r3(steel, [-0.14, 0, 0], [0.14, 0, 0], 0.09, 0.09, 10);
      const w = done('steel');
      w.position.set(s * 1.28, 0.86, z);
      w.name = 'wheel';
      w.userData.r = 0.09;
      v.add(w);
    }
    // Rueda motriz dentada adelante
    {
      const { rod: r4, b: b4, end: done } = parts(1);
      r4(steel, [-0.18, 0, 0], [0.18, 0, 0], 0.3, 0.3, 16);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        b4(dark, [0, 0.33 * Math.cos(a), 0.33 * Math.sin(a)], [0.3, 0.08, 0.06], [a, 0, 0]);
      }
      const w = done('steel');
      w.position.set(s * 1.28, 0.62, -3.0);
      w.name = 'wheel';
      w.userData.r = 0.33;
      v.add(w);
    }
    for (const [z, y, r] of [[3.0, 0.6, 0.28]]) {
      const { rod: r2, ring: rg, end: done } = parts(1);
      r2(steel, [-0.2, 0, 0], [0.2, 0, 0], r, r, 14);
      rg(dark, [s * 0.21, 0, 0], r * 0.75, 0.04, [0, rad, 0], 12);
      const w = done('steel');
      w.position.set(s * 1.28, y, z);
      w.name = 'wheel';
      w.userData.r = r;
      v.add(w);
    }
  }
  // Torreta: gira sobre el centro del casco
  const turret = group();
  turret.name = 'turret';
  turret.position.set(0, 1.62, 0);
  {
    const { b: tb, rod: tr, ring: tg, end: te } = parts(1);
    tb(olive, [0, 0.28, 0.15], [1.9, 0.56, 2.3], null, 0.05);
    tb(lit, [0, 0.62, 0.2], [1.7, 0.12, 1.9], null, 0.03);
    tb(olive, [0, 0.3, -1.0], [1.6, 0.46, 0.5], [-0.35, 0, 0], 0.04); // frente inclinado hacia atrás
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
    // Canasto trasero con bultos, tubo a tubo, y lonas atadas.
    for (const y of [0.18, 0.4, 0.62]) {
      tr(black, [-0.82, y, 2.26], [0.82, y, 2.26], 0.014, 0.014, 6);
      for (const s of [-1, 1]) tr(black, [s * 0.82, y, 1.78], [s * 0.82, y, 2.26], 0.014, 0.014, 6);
    }
    for (let i = 0; i < 6; i++) tr(black, [-0.82 + i * 0.328, 0.18, 2.26], [-0.82 + i * 0.328, 0.62, 2.26], 0.012, 0.012, 6);
    tb(dark, [0, 0.17, 2.02], [1.62, 0.02, 0.46]);
    const cloth = team ? 0x8a7750 : 0x515640,
      cloth2 = team ? 0x6f5f42 : 0x3d4230;
    tr(cloth, [-0.74, 0.32, 2.0], [0.02, 0.32, 2.0], 0.13, 0.135, 14);
    tb(black, [-0.56, 0.32, 2.0], [0.035, 0.275, 0.275], null, 0.06);
    tb(black, [-0.16, 0.32, 2.0], [0.035, 0.275, 0.275], null, 0.06);
    tb(cloth2, [0.42, 0.36, 2.02], [0.68, 0.34, 0.38], null, 0.09);
    tb(black, [0.42, 0.36, 2.02], [0.035, 0.35, 0.39], null, 0.05);
    tb(cloth, [0.36, 0.58, 2.02], [0.5, 0.12, 0.3], null, 0.05);
    // Placas atornilladas del frente, manijas y borde de la escotilla.
    for (const s of [-1, 1]) {
      tb(lit, [s * 0.56, 0.33, -1.24], [0.44, 0.3, 0.05], [-0.35, 0, 0], 0.012);
      for (const [dx, dy] of [[-0.17, -0.1], [0.17, -0.1], [-0.17, 0.1], [0.17, 0.1]]) tr(steel, [s * 0.56 + dx, 0.33 + dy, -1.265 - dy * 0.36], [s * 0.56 + dx, 0.33 + dy, -1.285 - dy * 0.36], 0.018, 0.018, 6);
      tr(black, [s * 0.8, 0.7, 0.75], [s * 0.8, 0.7, 1.15], 0.014, 0.014, 6);
      for (const z of [0.75, 1.15]) tr(black, [s * 0.8, 0.62, z], [s * 0.8, 0.7, z], 0.014, 0.014, 6);
    }
    tg(steel, [-0.45, 0.8, 0.55], 0.36, 0.022, [rad, 0, 0], 24);
    tr(black, [-0.76, 0.66, 1.5], [-0.8, 1.9, 1.6], 0.012, 0.005, 6); // segunda antena
    const shell = te('armor');
    shell.material = camoFor('armor', team);
    weather(shell.geometry, 1.62);
    turret.add(shell);
  }
  // Cañón: pivote al frente de la torreta, a la altura del eje
  const gun = group();
  gun.name = 'gun';
  gun.position.set(0, CANNON.pivot - 1.62, -0.9);
  {
    const { b: gb, rod: gr, end: ge } = parts(1);
    gb(olive, [0, 0, -0.1], [0.62, 0.42, 0.42], null, 0.05); // mantelete
    gr(dark, [0.28, -0.06, -0.25], [0.28, -0.06, -0.6], 0.035); // coaxial
    // Fuelle de lona entre el mantelete y el tubo.
    for (let i = 0; i < 4; i++) gr(0x33352c, [0, 0, -0.3 - i * 0.045], [0, 0, -0.34 - i * 0.045], 0.15 - i * 0.012, 0.155 - i * 0.012, 14);
    const mount = ge('armor');
    mount.material = camoFor('armor', team);
    gun.add(mount);
  }
  const tube = group();
  tube.name = 'tube';
  {
    const { rod: r, b: bb, end: done } = parts(1);
    r(steel, [0, 0, -0.2], [0, 0, -2.4], 0.075, 0.068, 14);
    r(dark, [0, 0, -1.2], [0, 0, -1.55], 0.1, 0.1, 14); // evacuador de humos
    // Camisa térmica con sus zunchos y freno de boca con lumbreras.
    for (const z of [-0.62, -0.98, -1.75, -2.12]) r(dark, [0, 0, z], [0, 0, z - 0.03], 0.086, 0.086, 14);
    bb(dark, [0, 0, -2.5], [0.2, 0.16, 0.26], null, 0.025);
    r(black, [0, 0, -2.63], [0, 0, -2.634], 0.048, 0.048, 14);
    for (const s of [-1, 1]) bb(black, [s * 0.1, 0, -2.5], [0.02, 0.1, 0.16]);
    tube.add(done('steel'));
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

export function armor(team,light=false) {
  const src = (cache[team] ??= build(team));
  const v = src.clone();
  // Cada blindado lleva sus propias orugas: cada lado avanza por separado.
  const belts = linkMesh();
  for (const b of belts) {
    placeLinks(b, 0);
    v.add(b);
  }
  if (light) {
    v.scale.set(0.88, 1, 0.82);
    const turret = v.getObjectByName('turret');
    const eraCol = team ? 0x515943 : 0x877d60,
      turretEraCol = 0x726b52,
      boltCol = 0x2a2d27;
    const { b: eb, rod: er, end: ee } = parts(1);
    // Faldones laterales con bloques ERA biselados montados por fuera del faldón, con riel y bulones.
    for (const sign of [-1, 1]) {
      eb(dark, [sign * 1.56, 1.09, 0.0], [0.06, 0.62, 5.95], null, 0.015);
      eb(black, [sign * 1.58, 0.77, 0.0], [0.05, 0.08, 5.95]);
      for (let i = 0; i < 6; i++) {
        const z = -2.5 + i;
        eb(eraCol, [sign * 1.64, 1.09, z], [0.12, 0.56, 0.92], null, 0.025);
        eb(dark, [sign * 1.7, 1.09, z], [0.02, 0.05, 0.86]);
        for (const dy of [-0.21, 0.21])
          for (const dz of [-0.36, 0.36])
            er(boltCol, [sign * 1.69, 1.09 + dy, z + dz], [sign * 1.715, 1.09 + dy, z + dz], 0.022, 0.022, 6);
      }
    }
    const hullEra = ee('armor');
    hullEra.material = camoFor('armor', team);
    weather(hullEra.geometry);
    v.add(hullEra);
    if (!team) {
      const { b: tb, rod: tr, end: te } = parts(1);
      for (const sign of [-1, 1]) {
        tb(dark, [sign * 1.0, 0.47, 0.12], [0.1, 0.56, 1.58], null, 0.02);
        tb(turretEraCol, [sign * 1.15, 0.47, 0.12], [0.34, 0.55, 1.48], null, 0.035);
        for (const z of [-0.42, 0.12, 0.66]) {
          tb(black, [sign * 1.32, 0.47, z], [0.02, 0.5, 0.04]);
          tr(boltCol, [sign * 1.32, 0.64, z], [sign * 1.345, 0.64, z], 0.02, 0.02, 6);
          tr(boltCol, [sign * 1.32, 0.3, z], [sign * 1.345, 0.3, z], 0.02, 0.02, 6);
        }
      }
      const tEra = te('armor');
      weather(tEra.geometry, 1.62);
      turret.add(tEra);
    } else {
      // Lanzamisiles ATGM detallado: soporte, tubo con aros, banda táctica, mira y tapa oscura.
      const { b: pb, rod: pr, ring: pg, end: pe } = parts(1);
      pb(dark, [0, 0.85, 0.08], [0.16, 0.44, 0.24], null, 0.02);
      pr(0x454c38, [0, 1.15, 0.96], [0, 1.15, -0.96], 0.135, 0.135, 18);
      for (const z of [-0.94, -0.45, 0.45, 0.94]) pg(dark, [0, 1.15, z], 0.142, 0.02, [0, 0, 0], 18);
      pr(0xd4a442, [0, 1.15, -0.64], [0, 1.15, -0.56], 0.139, 0.139, 18);
      pr(black, [0, 1.15, -0.965], [0, 1.15, -0.99], 0.112, 0.112, 16);
      pr(black, [0, 1.15, 0.965], [0, 1.15, 1.0], 0.125, 0.12, 16);
      pb(dark, [-0.18, 1.08, -0.2], [0.16, 0.16, 0.3], null, 0.02);
      pr(0x5d8fa6, [-0.18, 1.08, -0.35], [-0.18, 1.08, -0.365], 0.055, 0.055, 12);
      const pod = pe('metal');
      turret.add(pod);
    }
    v.getObjectByName('tube').scale.set(0.55, 0.55, 1);
  }
  v.userData = { recoil: 0, belts, left: 0, right: 0 };
  return v;
}

export function updateArmor(obj, v, dt) {
  if (!obj || !v) return;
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
  if (turret) turret.rotation.y = v.ty || 0;
  if (gun) gun.rotation.x = v.tp || 0;
  // Retroceso del tubo: golpe atrás y vuelta lenta.
  u.recoil = Math.max(0, (u.recoil || 0) - dt * 1.6);
  if (tube) tube.position.z = 0.42 * Math.pow(u.recoil, 2.2);
  // Orugas y ruedas: avanzan con la velocidad; al girar quieto, cada lado va al revés.
  // Destruido, todo queda quieto.
  const spin = v.hp > 0 ? (v.steer || 0) * 1.6 * (speed < -0.2 ? -1 : 1) : 0,
    go = v.hp > 0 ? speed : 0,
    left = (go + spin) * dt,
    right = (go - spin) * dt;
  u.track += go * dt;
  u.left = (u.left || 0) + left;
  u.right = (u.right || 0) + right;
  // Los eslabones se recolocan solo si se movieron y el blindado está a la vista.
  if ((left || right || !u.placed) && obj.visible) {
    for (const b of u.belts) placeLinks(b, b.userData.side < 0 ? u.left : u.right);
    u.placed = true;
  }
  for (const m of obj.children) if (m.name === 'wheel') m.rotation.x -= ((m.position.x < 0 ? left : right) / (m.userData.r || 0.33));
}
// Disparo del cañón: retroceso del tubo y sacudida del casco.
export function fireArmor(obj) {
  const u = obj.userData;
  u.recoil = 1;
  u.kv = (u.kv || 0) + 0.9;
}
