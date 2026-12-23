// Blindado de orugas con torreta. Frente hacia -Z, como el 4×4.
import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { tilt, weather, char, turn, bent, sheet, cut, rounded, rib, pack, bedroll, lamp, shackle, jerry, ammoBox, solid } from './jeep.js';
import { plate } from './bodywork.js';
import { heavyGun } from './truck.js';
import { CANNON, TOP } from './shared.js';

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
// Eslabón: cuerpo de acero con los cantos caídos, dos almohadillas de goma biseladas con la
// garra en el medio, diente guía que se afina hacia adentro y conectores en las puntas.
function linkMesh() {
  if (!linkParts) {
    const { rod, end, add } = parts(1),
      h = LINK * 0.45,
      // Contorno (y, z) de lado a lado en x
      slab = (c, prof, x0, x1, k = 1) => solid(add, c, [x0, x1].map((x) => prof.map(([y, z]) => [x, y, z * k])), 0.3);
    slab(dark, [[-0.02, -h], [0.012, -h], [0.022, -h * 0.72], [0.022, h * 0.72], [0.012, h], [-0.02, h]], -0.26, 0.26);
    for (const s of [-1, 1]) slab(rubber, [[0.018, -h * 0.8], [0.046, -h * 0.55], [0.046, h * 0.55], [0.018, h * 0.8]], s * 0.03, s * 0.25);
    // La base del diente y el lado de adentro de los conectores quedan tapados: no se dibujan.
    solid(add, steel, [[0.046, h * 0.62, -0.018], [0.02, h * 0.24, -0.1]].map(([x, z, y]) => [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]]), 0.3, [0, 0, 0], null, [0, 1]);
    for (const s of [-1, 1]) solid(add, steel, [0.255, 0.292].map((x, i) => [[-0.024, h * 0.8], [0.01, h * 0.62], [0.026, h * 1.2], [-0.01, h * 1.4]].map(([y, z]) => [s * x, y * (i ? 0.8 : 1), h + (z - h) * (i ? 0.8 : 1)])), 0.3, [0, 0, 0], null, [0, 1]);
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

// Lo chico (bulones, bisagras, manijas) va en una malla aparte que se apaga sola de lejos: los
// blindados no pasan por trimDetail.
const FINE = 70;
function nearby(mesh) {
  const lod = new T.LOD();
  lod.addLevel(mesh, 0);
  lod.addLevel(new T.Object3D(), FINE);
  return lod;
}
function build(team) {
  const v = group(),
    { b, rod, split, add } = parts(1),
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
  // Glacis: se angosta adelante, entre las orugas, con el canto biselado
  cut(add, olive, (q) => {
    q.moveTo(-1.0, 0.89), q.lineTo(1.0, 0.89), q.lineTo(1.0, 0.46), q.lineTo(1.25, 0.26), q.lineTo(1.25, -0.89), q.lineTo(-1.25, -0.89), q.lineTo(-1.25, 0.26), q.lineTo(-1.0, 0.46);
  }, 0.12, 0.022, [0, gCY, gCZ], [gA - rad, 0, 0], 2);
  // Nariz: chapa inferior y cordón de soldadura en la unión
  solid(add, olive, [-1.0, -0.98, 0.98, 1.0].map((x, i) => [[0.93, -3.36], [0.9, -3.44], [0.84, -3.46], [0.52, -3.14], [0.5, -3.04], [0.8, -3.2]].map(([y, z]) => [x, y + (i % 3 ? 0 : 0.01), z + (i % 3 ? 0 : 0.02)])), 0.5);
  for (let i = 0; i < 3; i++) rib(add, lit, glacisPt(-1.12, 0.38 - i * 0.33, 0.058), glacisPt(1.12, 0.38 - i * 0.33, 0.058), 0.05, 0.03, [0, Math.cos(gA), Math.sin(gA)]); // rompeolas
  // Costados bajo el glacis y paredes internas de los guardabarros
  for (const s of [-1, 1]) {
    plate(add, olive, s * 1.235, 0.03, (q) => {
      q.moveTo(-1.85, 1.0), q.lineTo(-1.85, 1.44), q.lineTo(-2.83, 1.07), q.lineTo(-2.83, 1.045);
    }, 0.004);
    plate(add, dark, s * 0.985, 0.03, (q) => {
      q.moveTo(-2.6, 1.15), q.lineTo(-2.6, 1.28), q.lineTo(-2.84, 1.205), q.lineTo(-3.08, 1.115), q.lineTo(-3.28, 0.995), q.lineTo(-3.42, 0.85), q.lineTo(-3.34, 0.85), q.lineTo(-2.9, 0.95);
    }, 0.004);
  }
  b(olive, [0, 1.53, 1.0], [2.62, 0.08, 3.9], null, 0.02); // techo
  b(olive, [0, 1.15, 3.04], [2.5, 0.78, 0.1], [-0.12, 0, 0], 0.02); // trasera inclinada
  // Escotilla y periscopios del conductor (adelante, izquierda) y rejillas del motor (derecha)
  const tiltQ = [gA - rad, 0, 0],
    up = [0, Math.cos(gA), Math.sin(gA)];
  cut(add, dark, rounded(0.66, 0.6, 0.16), 0.06, 0.018, glacisPt(-0.62, 0.45, 0.075), tiltQ, 5);
  bent(add, black, [glacisPt(-0.72, 0.52, 0.1), glacisPt(-0.72, 0.52, 0.15), glacisPt(-0.52, 0.52, 0.15), glacisPt(-0.52, 0.52, 0.1)], 0.012, 7, 0.03, false, 2);
  for (const x of [-0.82, -0.42]) rod(black, glacisPt(x - 0.05, 0.77, 0.09), glacisPt(x + 0.05, 0.77, 0.09), 0.026, 0.026, 9);
  // Periscopios: cabezal con techito y vidrio hundido
  for (let i = 0; i < 3; i++) {
    const x = -0.8 + i * 0.18;
    b(dark, glacisPt(x, 0.19, 0.115), [0.15, 0.085, 0.09], [gA, 0, 0], 0.018);
    b(0x5d8fa6, glacisPt(x, 0.143, 0.118), [0.108, 0.044, 0.008], [gA, 0, 0]);
  }
  // Rejilla del motor: marco y aletas acostadas
  cut(add, dark, (q) => {
    rounded(0.82, 0.82, 0.05)(q);
    const o = new T.Path();
    o.moveTo(-0.35, -0.35), o.lineTo(-0.35, 0.35), o.lineTo(0.35, 0.35), o.lineTo(0.35, -0.35);
    q.holes.push(o);
  }, 0.035, 0.008, glacisPt(0.68, 0.42, 0.07), tiltQ, 2);
  b(black, glacisPt(0.68, 0.42, 0.058), [0.72, 0.01, 0.72], [gA, 0, 0]);
  for (let i = 0; i < 10; i++) b(olive, glacisPt(0.68, 0.12 + i * 0.067, 0.076), [0.71, 0.012, 0.046], [gA + 0.5, 0, 0]);
  // Escotillas de la tropa en el techo, detrás de la torreta
  for (const s of [-1, 1]) for (const z of [1.65, 2.4]) {
    cut(add, lit, rounded(0.7, 0.62, 0.09), 0.045, 0.014, [s * 0.5, 1.585, z], [-rad, 0, 0], 3);
    for (const d of [-0.2, 0.2]) {
      rod(dark, [s * 0.865, 1.598, z + d - 0.05], [s * 0.865, 1.598, z + d + 0.05], 0.022, 0.022, 8);
      b(dark, [s * 0.79, 1.61, z + d], [0.13, 0.014, 0.06]);
    }
    bent(add, black, [[s * 0.24, 1.6, z - 0.09], [s * 0.24, 1.645, z - 0.09], [s * 0.24, 1.645, z + 0.09], [s * 0.24, 1.6, z + 0.09]], 0.011, 7, 0.03, false, 2);
  }
  for (const s of [-1, 1]) {
    // Faldones finos sobre las orugas, dejan ver la mitad de las ruedas
    // Seis paños sueltos, con la punta de abajo recortada, bisagra arriba y sus bulones
    for (let i = 0; i < 6; i++) {
      const z = -2.42 + i * 1.008,
        w = 0.497;
      cut(add, olive, (q) => {
        const a = i < 5 ? 0.05 : 0.16,
          c = i ? 0.05 : 0.16;
        q.moveTo(-w, 0.205), q.lineTo(-w, a - 0.205), q.quadraticCurveTo(-w, -0.205, a - w, -0.205);
        q.lineTo(w - c, -0.205), q.quadraticCurveTo(w, -0.205, w, c - 0.205), q.lineTo(w, 0.205);
      }, 0.05, 0.01, [s * 1.56, 1.105, z], [0, rad, 0], 2);
      rib(add, lit, [s * 1.584, 1.09, z - 0.4], [s * 1.584, 1.09, z + 0.4], 0.05, 0.014, [s, 0, 0]);
      for (const d of [-0.32, 0.32]) {
        b(dark, [s * 1.587, 1.255, z + d], [0.012, 0.09, 0.07]);
        rod(dark, [s * 1.596, 1.292, z + d - 0.045], [s * 1.596, 1.292, z + d + 0.045], 0.015, 0.015, 5);
        turn(add, steel, [[0, 0.018], [0.01, 0.016], [0.013, 0]], [s * 1.592, 1.24, z + d], [s, 0, 0], 6);
      }
    }
    // Guardabarros: repisa sobre la oruga que baja adelante y atrás, con su goma
    const shelf = [[1.0, 3.36], [1.13, 3.27], [1.245, 3.08], [1.29, 2.85], [1.29, -2.6], [1.215, -2.84], [1.12, -3.08], [1.0, -3.28], [0.85, -3.42]];
    sheet(add, olive, shelf.slice(4), s * 1.0, s * 1.576, 0.016);
    sheet(add, olive, shelf.slice(2, 5), s * 1.25, s * 1.54, 0.016);
    sheet(add, olive, shelf.slice(0, 3), s * 1.0, s * 1.576, 0.016);
    sheet(add, rubber, [[0.9, -3.4], [0.78, -3.455], [0.62, -3.475]], s * 1.02, s * 1.58, 0.014);
    sheet(add, rubber, [[0.62, 3.44], [0.8, 3.42], [1.04, 3.345]], s * 1.02, s * 1.58, 0.014);
    for (const q of [1.12, 1.3, 1.48]) {
      turn(add, steel, [[0, 0.018], [0.01, 0.016], [0.013, 0]], [s * q, 0.87, -3.43], [0, 0.5, -1], 6);
      turn(add, steel, [[0, 0.018], [0.01, 0.016], [0.013, 0]], [s * q, 1.02, 3.365], [0, 0.4, 1], 6);
    }
    // Troneras de tiro a los lados del compartimento de la tropa
    for (const z of [0.9, 1.6, 2.3]) {
      turn(add, dark, [[0, 0.08], [0.02, 0.078], [0.03, 0.06], [0.03, 0.036], [0.012, 0]], [s * 1.305, 1.42, z], [s, 0, 0], 11);
    }
    // Faros blindados sobre el glacis y ganchos de remolque
    b(dark, glacisPt(s * 0.95, 0.24, 0.085), [0.13, 0.06, 0.16], [gA, 0, 0], 0.012);
    lamp(add, 0xe8e0bf, dark, [s * 0.95, 1.4, -2.42], [0, -0.06, -1], 0.062, 0.11, 14);
    shackle(add, 0x8a4030, dark, [s * 0.72, 0.74, -3.33], -1, 1.7);
    // Portones traseros con depósito de combustible abultado
    cut(add, olive, rounded(0.78, 0.68, 0.11), 0.16, 0.045, [s * 0.5, 1.12, 3.12], [-0.12, 0, 0], 4);
    for (const y of [0.92, 1.32]) {
      b(dark, [s * 0.9, y, 3.13 + (1.12 - y) * 0.12], [0.14, 0.08, 0.05], [-0.12, 0, 0], 0.012);
      rod(dark, [s * 0.94, y - 0.07, 3.15 + (1.12 - y) * 0.12], [s * 0.94, y + 0.07, 3.135 + (1.12 - y) * 0.12], 0.026, 0.026, 9);
    }
    bent(add, black, [[s * 0.2, 1.0, 3.2], [s * 0.2, 1.0, 3.25], [s * 0.2, 1.16, 3.23], [s * 0.2, 1.16, 3.18]], 0.012, 7, 0.03, false, 2);
    turn(add, dark, [[0, 0.05], [0.012, 0.05], [0.02, 0.04], [0.02, 0]], [s * 0.66, 1.34, 3.17], [0, 0.12, 1], 12); // tapa del depósito
    shackle(add, 0x8a4030, dark, [s * 0.72, 0.68, 3.09], 1, 1.7);
    // Cajas de herramientas sobre los guardabarros
    cut(add, s < 0 ? olive : lit, rounded(0.21, 0.17, 0.02), 1.4, 0.012, [s * 1.432, 1.39, -0.6], null, 2);
    b(dark, [s * 1.432, 1.482, -0.6], [0.225, 0.016, 1.43], null, 0.006);
    for (const z of [-1.05, -0.15]) {
      b(steel, [s * 1.541, 1.45, z], [0.012, 0.07, 0.05], null, 0.004);
      b(black, [s * 1.432, 1.4, z + 0.15], [0.23, 0.19, 0.03], null, 0.006);
    }
    // Luces traseras: reja sobre dos lentes redondas
    b(dark, [s * 1.09, 1.39, 3.06], [0.24, 0.12, 0.05], [-0.12, 0, 0], 0.015);
    lamp(add, 0xa43a26, dark, [s * 1.14, 1.39, 3.095], [0, 0.12, 1], 0.036, 0.04, 10);
    lamp(add, 0xd98a30, dark, [s * 1.04, 1.39, 3.095], [0, 0.12, 1], 0.03, 0.04, 10);
  }
  // Escape sobre el guardabarros derecho con su chapa perforada, y bidones atados a la izquierda
  bent(add, 0x4a3a2f, [[1.28, 1.42, 0.32], [1.43, 1.42, 0.36], [1.43, 1.42, 0.98], [1.5, 1.43, 1.12]], 0.052, 12, 0.09, false, 4);
  sheet(add, dark, [[1.36, 0.45], [1.36, 0.95]].map(([, z]) => [1.492, z]), 1.34, 1.52, 0.01);
  for (let i = 0; i < 6; i++) b(black, [1.43, 1.505, 0.5 + i * 0.08], [0.13, 0.003, 0.03]);
  for (const z of [0.5, 0.9]) b(steel, [1.43, 1.4, z], [0.15, 0.2, 0.024], null, 0.006);
  for (const z of [0.42, 0.78]) jerry(add, team ? 0x7d6b47 : 0x474e36, [-1.432, 1.51, z], 0.32, 0.42, 0.155, rad);
  b(black, [-1.432, 1.5, 0.6], [0.166, 0.03, 0.7], null, 0.005);
  // Eslabones de repuesto en el frente, defensa de faros, caja de herramientas y bidones.
  for (let i = 0; i < 6; i++) {
    const x = -0.44 + i * 0.176;
    b(dark, glacisPt(x, -0.64, 0.085), [0.155, 0.045, 0.32], [gA, 0, 0], 0.014);
    for (const q of [-0.075, 0.075]) b(rubber, glacisPt(x, -0.64 + q, 0.112), [0.115, 0.024, 0.11], [gA, 0, 0]);
  }
  bent(add, black, [glacisPt(-0.58, -0.64, 0.07), glacisPt(-0.56, -0.64, 0.135), glacisPt(0.56, -0.64, 0.135), glacisPt(0.58, -0.64, 0.07)], 0.013, 7, 0.03, false, 2);
  for (const s of [-1, 1]) {
    // Defensa de caño que rodea el faro
    bent(add, black, [glacisPt(s * 0.95 - 0.13, 0.08, 0.06), glacisPt(s * 0.95 - 0.13, 0.13, 0.29), glacisPt(s * 0.95 + 0.13, 0.13, 0.29), glacisPt(s * 0.95 + 0.13, 0.08, 0.06)], 0.013, 8, 0.06, false, 3);
    for (const q of [-0.13, 0.13]) rod(black, glacisPt(s * 0.95 + q, 0.12, 0.22), glacisPt(s * 0.95 + q, 0.42, 0.06), 0.011, 0.011, 6);
    // Estribo colgado del faldón
    bent(add, black, [[s * 1.575, 0.93, -2.12], [s * 1.6, 0.74, -2.12], [s * 1.6, 0.74, -1.76], [s * 1.575, 0.93, -1.76]], 0.015, 7, 0.05, false, 3);
  }
  // Herramientas y cable de remolque sobre el techo del casco
  rod(0x6b5236, [1.02, 1.605, 0.95], [1.02, 1.605, 2.3], 0.018, 0.02, 9);
  cut(add, steel, (q) => {
    q.moveTo(-0.1, 0), q.quadraticCurveTo(-0.115, -0.03, -0.105, -0.12), q.quadraticCurveTo(-0.08, -0.22, 0, -0.27), q.quadraticCurveTo(0.08, -0.22, 0.105, -0.12), q.quadraticCurveTo(0.115, -0.03, 0.1, 0), q.lineTo(0.024, 0.03), q.lineTo(-0.024, 0.03);
  }, 0.014, 0.004, [1.02, 1.602, 2.3], [-rad, 0, 0], 3);
  bent(add, 0x6b5236, [[1.02, 1.605, 0.97], [1.02, 1.605, 0.93], [0.955, 1.605, 0.9], [0.955, 1.605, 0.84], [1.085, 1.605, 0.84], [1.085, 1.605, 0.9], [1.02, 1.605, 0.93]], 0.013, 6, 0.03, false, 2);
  rod(0x6b5236, [1.17, 1.6, 1.0], [1.17, 1.6, 2.0], 0.015, 0.019, 9);
  // Hacha: hoja que se abre en curva y cotillo
  cut(add, 0x7b2c22, (q) => {
    q.moveTo(-0.035, 0.05), q.lineTo(0.03, 0.03), q.quadraticCurveTo(0.09, 0.06, 0.12, 0.09), q.quadraticCurveTo(0.14, 0, 0.12, -0.09), q.quadraticCurveTo(0.09, -0.05, 0.03, -0.03), q.lineTo(-0.035, -0.05);
  }, 0.026, 0.009, [1.17, 1.604, 1.03], [-rad, 0, 0], 2);
  for (const x of [1.02, 1.17]) for (const z of [1.25, 1.85]) {
    b(black, [x, 1.6, z], [0.062, 0.05, 0.034], null, 0.012);
    b(steel, [x, 1.627, z], [0.03, 0.006, 0.04], null, 0.002);
  }
  // Cable de acero en una sola pieza, con ojales y abrazaderas
  const cable = [];
  for (let i = 0; i <= 8; i++) cable.push([-1.12 - 0.022 * Math.sin(i * 0.8), 1.595, 0.86 + i * 0.25]);
  bent(add, 0x4a4c47, cable, 0.021, 8, 0.1, false, 2);
  for (const [z, d] of [[0.86, -1], [2.86, 1]]) bent(add, steel, [[-1.12, 1.595, z], [-1.17, 1.595, z + d * 0.06], [-1.17, 1.595, z + d * 0.13], [-1.07, 1.595, z + d * 0.13], [-1.07, 1.595, z + d * 0.06], [-1.12, 1.595, z]], 0.014, 7, 0.04, false, 2);
  for (const z of [1.1, 1.85, 2.6]) b(steel, [-1.125, 1.602, z], [0.09, 0.05, 0.03], null, 0.01);
  const [hull, bits] = split('armor', 0.2);
  for (const m of [hull, bits]) {
    m.material = camoFor('armor', team);
    weather(m.geometry);
  }
  v.add(hull, nearby(bits));

  // Tren de rodaje: ruedas de apoyo, rueda motriz adelante y tensora atrás
  const wheels = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const { end: done, add: put } = parts(1);
      // Rueda doble: dos llantas de goma con la canaleta del diente guía al medio, disco embutido,
      // maza con su tapa, bulones y agujeros.
      turn(put, rubber, [[-0.19, 0.25], [-0.2, 0.31], [-0.186, 0.33], [-0.06, 0.33], [-0.05, 0.24], [0.05, 0.24], [0.06, 0.33], [0.186, 0.33], [0.2, 0.312], [0.2, 0.278]], [0, 0, 0], [1, 0, 0], 22);
      turn(put, olive, [[0.198, 0.281], [0.204, 0.258], [0.165, 0.244], [0.14, 0.215], [0.14, 0.15], [0.172, 0.112], [0.185, 0]], [0, 0, 0], [s, 0, 0], 22);
      turn(put, dark, [[0.14, 0.27], [0.14, 0]], [0, 0, 0], [-s, 0, 0], 12);
      turn(put, steel, [[0.18, 0.062], [0.215, 0.058], [0.234, 0.032], [0.237, 0]], [0, 0, 0], [s, 0, 0], 11);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2,
          q = a + 0.52;
        turn(put, black, [[0.135, 0.031], [0.145, 0.03], [0.142, 0]], [0, 0.183 * Math.cos(a), 0.183 * Math.sin(a)], [s, 0, 0], 8);
        turn(put, steel, [[0.175, 0.014], [0.197, 0.012], [0.198, 0]], [0, 0.084 * Math.cos(q), 0.084 * Math.sin(q)], [s, 0, 0], 5);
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
      const { end: done, add: put } = parts(1);
      turn(put, steel, [[-0.15, 0], [-0.15, 0.07], [-0.14, 0.09], [0.14, 0.09], [0.15, 0.07], [0.15, 0]], [0, 0, 0], [1, 0, 0], 11);
      const w = done('steel');
      w.position.set(s * 1.28, 0.86, z);
      w.name = 'wheel';
      w.userData.r = 0.09;
      v.add(w);
    }
    // Rueda motriz dentada adelante
    {
      const { end: done, add: put } = parts(1);
      // Dos coronas dentadas con la maza torneada en el medio
      const gear = (q) => {
        const n = 13;
        for (let k = 0; k < n; k++)
          for (const [d, r] of [[-0.3, 0.292], [-0.16, 0.352], [0.16, 0.352], [0.3, 0.292]]) {
            const a = ((k + d) / n) * Math.PI * 2;
            k || d > -0.3 ? q.lineTo(Math.cos(a) * r, Math.sin(a) * r) : q.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          }
      };
      for (const x of [-0.17, 0.17]) cut(put, steel, gear, 0.04, 0, [x, 0, 0], [0, rad, 0], 1);
      turn(put, dark, [[-0.17, 0.25], [-0.1, 0.2], [0.1, 0.2], [0.17, 0.25]], [0, 0, 0], [1, 0, 0], 18);
      turn(put, olive, [[0.18, 0.235], [0.2, 0.225], [0.2, 0.2], [0.17, 0.18], [0.17, 0.12], [0.2, 0.1], [0.225, 0.085], [0.235, 0.05], [0.235, 0]], [0, 0, 0], [s, 0, 0], 16);
      for (let k = 0; k < 9; k++) turn(put, steel, [[0.19, 0.015], [0.21, 0.013], [0.213, 0]], [0, 0.213 * Math.cos(k * 0.698), 0.213 * Math.sin(k * 0.698)], [s, 0, 0], 6);
      const w = done('tread');
      w.position.set(s * 1.28, 0.62, -3.0);
      w.name = 'wheel';
      w.userData.r = 0.33;
      v.add(w);
    }
    for (const [z, y, r] of [[3.0, 0.6, 0.28]]) {
      const { end: done, add: put } = parts(1);
      turn(put, steel, [[-0.2, 0.2], [-0.2, r - 0.02], [-0.18, r], [-0.06, r], [-0.05, r - 0.03], [0.05, r - 0.03], [0.06, r], [0.18, r], [0.2, r - 0.02], [0.2, 0.2]], [0, 0, 0], [1, 0, 0], 20);
      turn(put, olive, [[0.19, 0.235], [0.205, 0.225], [0.17, 0.2], [0.15, 0.17], [0.15, 0.12], [0.18, 0.09], [0.215, 0.075], [0.225, 0.04], [0.225, 0]], [0, 0, 0], [s, 0, 0], 16);
      for (let k = 0; k < 6; k++) turn(put, black, [[0.14, 0.026], [0.157, 0.025], [0.154, 0]], [0, 0.146 * Math.cos(k * 1.047), 0.146 * Math.sin(k * 1.047)], [s, 0, 0], 8);
      const w = done('tread');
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
    const { b: tb, rod: tr, split: te, add: ta } = parts(1);
    // Cuerpo soldado: frente en cuña, mejillas en diagonal, costados que se cierran hacia arriba y
    // caja trasera más angosta. Cada esquina lleva su chaflán.
    const ring = (y, w, f, zf, zc, zb, bw, zt) => {
      const half = [[f, zf], [w, zc], [w, zb], [bw, zb + 0.12], [bw - 0.03, zt]],
        pts = [];
      half.forEach(([x, z], i) => {
        const [px, pz] = i ? half[i - 1] : [-f, zf],
          [nx, nz] = i < half.length - 1 ? half[i + 1] : [-x, z];
        for (const [qx, qz] of [[px, pz], [nx, nz]]) {
          const l = Math.hypot(qx - x, qz - z);
          pts.push([x + ((qx - x) / l) * 0.03, y, z + ((qz - z) / l) * 0.03]);
        }
      });
      return [...pts, ...pts.slice().reverse().map(([x, q, z]) => [-x, q, z])];
    };
    solid(ta, olive, [
      ring(0.03, 0.96, 0.62, -1.08, -0.5, 1.12, 0.74, 1.6),
      ring(0.09, 1.045, 0.68, -1.25, -0.6, 1.16, 0.8, 1.72),
      ring(0.12, 1.06, 0.69, -1.262, -0.61, 1.17, 0.82, 1.76),
      ring(0.3, 1.065, 0.68, -1.19, -0.6, 1.17, 0.83, 1.8),
      ring(0.56, 0.95, 0.6, -1.0, -0.5, 1.15, 0.82, 1.8),
      ring(0.6, 0.93, 0.585, -0.96, -0.48, 1.13, 0.8, 1.78),
      ring(0.62, 0.89, 0.555, -0.92, -0.45, 1.1, 0.77, 1.75),
    ], 0.3);
    // Techo: plancha con el frente en ochava y cordón de soldadura alrededor
    cut(ta, lit, (q) => {
      q.moveTo(-0.5, 0.78), q.lineTo(0.5, 0.78), q.lineTo(0.82, 0.38), q.lineTo(0.82, -1.05), q.lineTo(0.72, -1.15), q.lineTo(-0.72, -1.15), q.lineTo(-0.82, -1.05), q.lineTo(-0.82, 0.38);
    }, 0.075, 0.02, [0, 0.64, 0], [-rad, 0, 0], 1);
    turn(ta, dark, [[-0.05, 1.0], [0, 1.04], [0.03, 1.04], [0.05, 0.98]], [0, 0.0, 0.1], [0, 1, 0], 30); // anillo
    for (const s of [-1, 1]) {
      // Lanzagranadas de humo: tres tubos con boca y tapa de goma sobre un soporte
      tb(dark, [s * 0.98, 0.55, -0.42], [0.1, 0.09, 0.5], [0, 0, -s * 0.5], 0.02);
      for (let i = 0; i < 3; i++) turn(ta, dark, [[0, 0.044], [0.05, 0.05], [0.2, 0.05], [0.21, 0.058], [0.25, 0.058], [0.253, 0.046], [0.225, 0]], [s * 0.97, 0.53, -0.55 + i * 0.15], [s * 0.82, 0.52, -0.22], 11);
      tb(flag, [s * 1.064, 0.2, 0.6], [0.012, 0.16, 0.5], [0, 0, s * 0.03]);
      // Placas adicionales abulonadas al frente, a los lados del cañón
      const lean = 0.42;
      cut(ta, lit, rounded(0.26, 0.32, 0.03), 0.04, 0.012, [s * 0.49, 0.33, -1.19], [lean, Math.PI, 0], 2);
      for (const [dx, dy] of [[-0.095, -0.125], [0.095, -0.125], [-0.095, 0.125], [0.095, 0.125]]) turn(ta, steel, [[0, 0.018], [0.012, 0.016], [0.016, 0]], [s * 0.49 + dx, 0.33 + dy * 0.91, -1.208 + dy * 0.41], [0, 0.41, -0.91], 6);
      bent(ta, black, [[s * 0.76, 0.66, 0.6], [s * 0.76, 0.745, 0.6], [s * 0.76, 0.745, 1.0], [s * 0.76, 0.66, 1.0]], 0.014, 7, 0.04, false, 3);
      // Ganchos de izaje soldados en las esquinas
      for (const z of [-0.3, 1.2]) bent(ta, steel, [[s * 0.85, 0.6, z - 0.05], [s * 0.89, 0.69, z - 0.05], [s * 0.89, 0.69, z + 0.05], [s * 0.85, 0.6, z + 0.05]], 0.014, 7, 0.03, false, 2);
    }
    // Mira del artillero: cabezal blindado con visera, puerta abierta y vidrio hundido
    {
      const box = (z, w, y0, y1, k) => [[-w, y0], [-w, y1 - k], [-w + k, y1], [w - k, y1], [w, y1 - k], [w, y0]].map(([x, y]) => [0.5 + x, y, z]);
      solid(ta, dark, [box(-0.08, 0.14, 0.66, 0.82, 0.04), box(-0.14, 0.18, 0.66, 0.92, 0.05), box(-0.52, 0.19, 0.66, 0.945, 0.05), box(-0.55, 0.18, 0.67, 0.93, 0.05)], 0.4);
      cut(ta, black, rounded(0.3, 0.19, 0.03), 0.02, 0.004, [0.5, 0.8, -0.552], null, 2);
      tb(0x5d8fa6, [0.5, 0.8, -0.566], [0.25, 0.135, 0.006]);
      sheet(ta, dark, [[0.95, -0.4], [0.955, -0.58], [0.93, -0.66]], 0.31, 0.69, 0.014);
      for (const s of [-1, 1]) tb(dark, [0.5 + s * 0.2, 0.8, -0.59], [0.014, 0.2, 0.1], [0, s * 0.35, 0], 0.004);
    }
    // Antenas con su base de goma
    for (const [x, z, h, r] of [[0.7, 1.5, 2.5, 0.013], [-0.76, 1.63, 1.9, 0.011]]) {
      turn(ta, black, [[0, 0.055], [0.02, 0.05], [0.03, 0.03], [0.09, 0.026], [0.1, 0.018], [0.16, 0.014]], [x, 0.61, z], [0, 1, 0], 10);
      tr(black, [x, 0.75, z], [x + Math.sign(x) * 0.05, h, z + 0.11], r, 0.005, 6);
    }
    // Lanzamisiles antitanque sobre el techo: tubo con tapas y zunchos en su cuna
    turn(ta, olive, [[0, 0], [0, 0.078], [0.02, 0.09], [0.07, 0.09], [0.08, 0.08], [0.45, 0.08], [0.46, 0.088], [0.5, 0.088], [0.51, 0.08], [1.0, 0.08], [1.01, 0.088], [1.05, 0.088], [1.06, 0.08], [1.36, 0.08], [1.37, 0.092], [1.43, 0.092], [1.45, 0.082], [1.45, 0]], [0.35, 0.95, 0.9], [0, 0, -1], 14);
    for (const z of [0.42, -0.13]) {
      tb(dark, [0.35, 0.83, z], [0.13, 0.12, 0.07], null, 0.02);
      tb(dark, [0.35, 0.75, z], [0.07, 0.14, 0.06], null, 0.01);
    }
    tb(dark, [0.35, 0.695, 0.14], [0.16, 0.03, 0.72], null, 0.01);
    // Proyector infrarrojo
    lamp(ta, 0x8a2a2a, dark, [-0.45, 0.6, -1.02], [0, 0, -1], 0.082, 0.13, 14);
    // Canasto trasero de caño, con bultos y lonas atadas
    for (const y of [0.18, 0.4, 0.62]) bent(ta, black, [[-0.8, y, 1.74], [-0.82, y, 2.26], [0.82, y, 2.26], [0.8, y, 1.74]], 0.014, 7, 0.09, false, 3);
    for (let i = 0; i < 7; i++) tr(black, [-0.75 + i * 0.25, 0.18, 2.26], [-0.75 + i * 0.25, 0.62, 2.26], 0.011, 0.011, 6);
    for (const s of [-1, 1]) for (const z of [1.92, 2.1]) tr(black, [s * 0.812, 0.18, z], [s * 0.812, 0.62, z], 0.011, 0.011, 6);
    for (let i = 0; i < 7; i++) tb(dark, [0, 0.175, 1.84 + i * 0.066], [1.6, 0.012, 0.035]);
    const cloth = team ? 0x8a7750 : 0x515640,
      cloth2 = team ? 0x6f5f42 : 0x3d4230;
    bedroll(ta, [cloth, cloth2, black, steel], [-0.76, 0.32, 2.02], [0.04, 0.32, 2.02], 0.135, [0.25, 0.75], 12);
    pack(ta, cloth2, [0.42, 0.345, 2.03], [0.68, 0.33, 0.38], null, 1, 16, 0.5);
    for (const x of [0.28, 0.56]) bent(ta, black, [[x, 0.2, 1.85], [x, 0.5, 1.84], [x, 0.53, 2.03], [x, 0.5, 2.22], [x, 0.2, 2.21]], 0.012, 6, 0.09, false, 2);
    pack(ta, cloth, [0.4, 0.56, 2.02], [0.48, 0.14, 0.3], [0, 0.12, 0], 3, 14, 0.55);
    pack(ta, cloth, [-0.42, 0.52, 2.02], [0.4, 0.15, 0.27], [0, -0.1, 0.04], 5, 14, 0.55);
    const [shell, bits] = te('armor', 0.2);
    for (const m of [shell, bits]) {
      m.material = camoFor('armor', team, -1.6);
      weather(m.geometry, 1.62);
    }
    turret.add(shell, nearby(bits));
  }
  // Cañón: pivote al frente de la torreta, a la altura del eje
  const gun = group();
  gun.name = 'gun';
  gun.position.set(0, CANNON.pivot - 1.62, -0.9);
  {
    const { b: gb, end: ge, add: ga } = parts(1);
    // Mantelete fundido: bloque que se afina y se redondea hacia el tubo
    const face = (z, w, h, k) => [[-w, -h + k], [-w, h - k], [-w + k * 0.4, h - k * 0.4], [-w + k, h], [w - k, h], [w - k * 0.4, h - k * 0.4], [w, h - k], [w, -h + k], [w - k * 0.4, -h + k * 0.4], [w - k, -h], [-w + k, -h], [-w + k * 0.4, -h + k * 0.4]].map(([x, y]) => [x, y, z]);
    solid(ga, olive, [face(0.12, 0.29, 0.19, 0.05), face(0.06, 0.31, 0.21, 0.06), face(-0.16, 0.31, 0.21, 0.07), face(-0.26, 0.285, 0.19, 0.09), face(-0.32, 0.23, 0.165, 0.1), face(-0.345, 0.18, 0.14, 0.09)], 0.6);
    for (const [x, y] of [[-0.23, 0.13], [0.23, 0.13], [-0.23, -0.13]]) turn(ga, dark, [[0, 0.022], [0.014, 0.02], [0.02, 0]], [x, y, -0.29], [0, 0, -1], 6);
    // Coaxial con su camisa ranurada
    turn(ga, dark, [[0, 0.045], [0.04, 0.045], [0.05, 0.03], [0.24, 0.03], [0.25, 0.024], [0.33, 0.024], [0.335, 0.012], [0.32, 0.012], [0.32, 0]], [0.28, -0.06, -0.27], [0, 0, -1], 10);
    // Fuelle de lona entre el mantelete y el tubo
    turn(ga, 0x33352c, [[0, 0.165], [0.02, 0.172], [0.04, 0.148], [0.06, 0.158], [0.08, 0.134], [0.1, 0.144], [0.12, 0.12], [0.14, 0.128], [0.165, 0.1], [0.17, 0.07]], [0, 0, -0.335], [0, 0, -1], 18);
    const mount = ge('armor');
    mount.material = camoFor('armor', team, -1.6);
    gun.add(mount);
  }
  const tube = group();
  tube.name = 'tube';
  {
    const { b: bb, end: done, add: put } = parts(1),
      A = [0, 0, 0],
      D = [0, 0, -1];
    // Camisa térmica con sus zunchos, evacuador de humos abultado y caño que asoma
    turn(put, steel, [[0.2, 0.078], [0.6, 0.077], [0.605, 0.086], [0.65, 0.086], [0.655, 0.076], [0.97, 0.075], [0.975, 0.086], [1.02, 0.086], [1.025, 0.075], [1.16, 0.075]], A, D, 18);
    turn(put, dark, [[1.14, 0.075], [1.17, 0.092], [1.2, 0.104], [1.26, 0.108], [1.5, 0.108], [1.55, 0.1], [1.59, 0.088], [1.6, 0.074]], A, D, 18);
    turn(put, steel, [[1.58, 0.074], [1.74, 0.073], [1.745, 0.084], [1.79, 0.084], [1.795, 0.072], [2.1, 0.071], [2.105, 0.082], [2.15, 0.082], [2.155, 0.066], [2.34, 0.064]], A, D, 18);
    // Freno de boca de dos cámaras, achatado, con lumbreras a los lados y el ánima a la vista
    const eight = (z, w, h) => [[-w, -h * 0.5], [-w, h * 0.5], [-w * 0.62, h], [w * 0.62, h], [w, h * 0.5], [w, -h * 0.5], [w * 0.62, -h], [-w * 0.62, -h]].map(([x, y]) => [x, y, z]);
    solid(put, dark, [eight(-2.33, 0.066, 0.066), eight(-2.375, 0.1, 0.082), eight(-2.49, 0.104, 0.084), eight(-2.5, 0.096, 0.079), eight(-2.515, 0.096, 0.079), eight(-2.525, 0.1, 0.082), eight(-2.615, 0.094, 0.078), eight(-2.632, 0.08, 0.068)], 0.45);
    turn(put, black, [[2.625, 0.056], [2.636, 0.055], [2.636, 0.045], [2.634, 0]], A, D, 16);
    for (const s of [-1, 1]) for (const z of [-2.435, -2.57]) bb(black, [s * 0.097, 0, z], [0.018, 0.075, 0.062], null, 0.006);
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

// Cúpula cerrada del liviano: aro torneado, seis periscopios alrededor y tapa abombada con bisagra.
function lid(team) {
  const { b: tb, rod: tr, add: ta, end } = parts(1),
    cx = TOP.x,
    cz = TOP.z;
  turn(ta, team ? 0x8c7650 : 0x4f563e, [[0, 0.4], [0.03, 0.385], [0.1, 0.36], [0.12, 0.345], [0.12, 0.29]], [cx, 0.67, cz], [0, 1, 0], 24);
  turn(ta, team ? 0xa89068 : 0x666d51, [[0.09, 0.3], [0.125, 0.3], [0.145, 0.28], [0.17, 0.17], [0.178, 0]], [cx, 0.67, cz], [0, 1, 0], 22);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.52,
      x = Math.cos(a),
      z = Math.sin(a);
    tb(dark, [cx + x * 0.345, 0.8, cz + z * 0.345], [0.075, 0.085, 0.15], [0, -a, 0]);
    tb(0x6f8590, [cx + x * 0.384, 0.805, cz + z * 0.384], [0.006, 0.045, 0.11], [0, -a, 0]);
  }
  tb(dark, [cx, 0.81, cz + 0.33], [0.2, 0.05, 0.12], null, 0.014);
  tr(steel, [cx - 0.11, 0.825, cz + 0.31], [cx + 0.11, 0.825, cz + 0.31], 0.02, 0.02, 8);
  bent(ta, black, [[cx - 0.07, 0.835, cz - 0.16], [cx - 0.07, 0.875, cz - 0.16], [cx + 0.07, 0.875, cz - 0.16], [cx + 0.07, 0.835, cz - 0.16]], 0.01, 6, 0.02, false, 2);
  return skin(end('armor'), team);
}
function skin(mesh, team) {
  mesh.material = camoFor('armor', team, -1.6);
  weather(mesh.geometry, 1.62);
  return mesh;
}
// Escotilla abierta del pesado, con el afuste circular de la ametralladora 12,7: brocal con visores,
// riel dentado sobre pilares, tapa volcada hacia atrás con su acolchado, y el arma con escudo.
// Todo en el marco de la torreta; TOP (shared.js) da el centro, el radio y la altura del muñón.
const PIVOT = TOP.y - 1.62;
function hatch(team) {
  const olive = team ? 0x8c7650 : 0x4f563e,
    lit = team ? 0xa89068 : 0x666d51,
    g = group(),
    { b, rod, add, end } = parts(1),
    cx = TOP.x,
    cz = TOP.z,
    around = (n, from, fn) => {
      for (let i = 0; i < n; i++) {
        const a = from + (i / n) * Math.PI * 2;
        fn(Math.cos(a), Math.sin(a), a);
      }
    };
  // Brocal: pared gruesa con cordón de soldadura abajo, labio de goma arriba y el hueco oscuro
  turn(add, olive, [[0, 0.47], [0.012, 0.462], [0.022, 0.445], [0.11, 0.43], [0.125, 0.42], [0.13, 0.405], [0.13, 0.36]], [cx, 0.685, cz], [0, 1, 0], 32);
  turn(add, black, [[0.118, 0.372], [0.14, 0.378], [0.146, 0.366], [0.138, 0.352], [0.11, 0.35], [0.036, 0.35]], [cx, 0.685, cz], [0, 1, 0], 32);
  // Visores alrededor: marco, vidrio hundido y techito
  around(8, 0.39, (x, z, a) => {
    b(dark, [cx + x * 0.437, 0.758, cz + z * 0.437], [0.034, 0.07, 0.16], [0, -a, 0], 0.008);
    b(0x6f8590, [cx + x * 0.4555, 0.756, cz + z * 0.4555], [0.004, 0.036, 0.118], [0, -a, 0]);
  });
  // Pilares y riel circular con su cremallera por dentro
  around(8, 0, (x, z) => {
    rod(dark, [cx + x * 0.445, 0.77, cz + z * 0.445], [cx + x * 0.468, 0.862, cz + z * 0.468], 0.017, 0.014, 8);
    turn(add, steel, [[0, 0.016], [0.008, 0.015], [0.011, 0]], [cx + x * 0.468, 0.879, cz + z * 0.468], [0, 1, 0], 6);
  });
  turn(add, dark, [[0, 0.448], [0, 0.492], [0.006, 0.498], [0.014, 0.498], [0.02, 0.49], [0.02, 0.448], [0, 0.448]], [cx, 0.86, cz], [0, 1, 0], 40);
  around(48, 0, (x, z, a) => b(steel, [cx + x * 0.446, 0.87, cz + z * 0.446], [0.012, 0.018, 0.03], [0, -a, 0]));
  // Tapa volcada: disco con el borde doblado, acolchado cosido adentro, manija y traba
  const lz = cz + 0.83;
  turn(add, olive, [[-0.012, 0], [0, 0.3], [0.008, 0.352], [0.022, 0.36], [0.05, 0.36], [0.055, 0.35], [0.05, 0.338], [0.03, 0.33], [0.03, 0]], [cx, 0.735, lz], [0, 1, -0.1], 28);
  turn(add, 0x2b2c26, [[0.02, 0.31], [0.05, 0.3], [0.062, 0.27], [0.066, 0.12], [0.058, 0]], [cx, 0.735, lz], [0, 1, -0.1], 24);
  for (const s of [-1, 1]) {
    bent(add, 0x1a1b17, [[cx + s * 0.1, 0.79, lz - 0.27], [cx + s * 0.11, 0.808, lz], [cx + s * 0.1, 0.825, lz + 0.26]], 0.006, 5, 0.1, false, 3);
    // Bisagra: orejas, perno y resorte
    b(dark, [cx + s * 0.13, 0.765, cz + 0.45], [0.05, 0.07, 0.1], null, 0.012);
  }
  rod(steel, [cx - 0.18, 0.785, cz + 0.465], [cx + 0.18, 0.785, cz + 0.465], 0.016, 0.016, 9);
  for (let i = 0; i < 9; i++) turn(add, black, [[0, 0.02], [0.004, 0.027], [0.008, 0.02]], [cx - 0.06 + i * 0.014, 0.785, cz + 0.465], [1, 0, 0], 9);
  bent(add, black, [[cx - 0.06, 0.805, lz + 0.14], [cx - 0.06, 0.85, lz + 0.15], [cx + 0.06, 0.85, lz + 0.15], [cx + 0.06, 0.805, lz + 0.14]], 0.009, 6, 0.025, false, 3);
  // Dos cajones de cinta de repuesto sobre el techo, atados
  for (const [x, z, r] of [[0.3, 1.16, 0.05], [0.53, 1.15, -0.08]]) ammoBox(add, 0x4d5237, 0x3f442d, [x, 0.795, z], [0.17, 0.2, 0.3], r);
  bent(add, black, [[0.19, 0.7, 1.16], [0.2, 0.905, 1.16], [0.63, 0.905, 1.15], [0.64, 0.7, 1.15]], 0.007, 5, 0.03, false, 2);
  g.add(skin(end('armor'), team));

  // Lo que gira: carro sobre el riel, brazo, horquilla y arma
  const ride = group();
  ride.name = 'topmount';
  ride.position.set(cx, 0, cz);
  {
    const { b: q, rod: r, add: put, end: fin } = parts(1),
      gm = 0x2b2f31,
      R = TOP.reach;
    // Fondo de la escotilla: oscuro, con el asiento volcado que apenas se adivina (va acá porque la
    // chapa de la torreta le pondría polvo encima)
    turn(put, 0x040504, [[0, 0.356], [0, 0]], [0, 0.722, 0], [0, 1, 0], 26);
    turn(put, 0x15170f, [[0, 0.15], [0.012, 0.16], [0.03, 0.15], [0.036, 0.11], [0.034, 0]], [0, 0.72, 0.13], [0, 1, 0], 18);
    for (const s of [-1, 1]) r(0x191b18, [s * 0.09, 0.735, 0.0], [s * 0.05, 0.728, -0.3], 0.012, 0.012, 7);
    // Zapata curva que abraza el riel, con rodillos y el freno de giro
    const shoe = (y0, y1, r0, r1) => [-0.62, -0.4, -0.2, 0, 0.2, 0.4, 0.62].map((a) => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]].map(([d, y]) => [Math.sin(a) * d, y, -Math.cos(a) * d]));
    solid(put, gm, shoe(0.884, 0.906, 0.436, 0.512), 0.5);
    solid(put, gm, shoe(0.846, 0.9, 0.502, 0.514), 0.5);
    for (const a of [-0.5, 0.5]) {
      const x = Math.sin(a) * 0.47,
        z = -Math.cos(a) * 0.47;
      turn(put, steel, [[0, 0.03], [0.012, 0.032], [0.02, 0.028], [0.022, 0.012], [0.03, 0]], [x, 0.905, z], [0, 1, 0], 12);
    }
    r(steel, [0.3, 0.875, -0.43], [0.36, 0.875, -0.52], 0.012, 0.012, 8);
    turn(put, black, [[0, 0.02], [0.02, 0.026], [0.05, 0.02], [0.055, 0]], [0.36, 0.875, -0.52], [0.55, 0, -0.83], 10);
    // Brazo fundido: sale del carro y sube hasta la horquilla, con una cartela a cada lado
    const arm = (y, z, w, h) => [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z]];
    solid(put, gm, [arm(0.9, -0.42, 0.13, 0.016), arm(0.905, -0.5, 0.1, 0.03), arm(0.93, -0.58, 0.066, 0.055), arm(0.965, -R - 0.04, 0.052, 0.06)], 0.45);
    r(gm, [0, 0.93, -R], [0, PIVOT - 0.2, -R], 0.052, 0.044, 16);
    turn(put, steel, [[0, 0.062], [0.012, 0.066], [0.03, 0.066], [0.04, 0.058], [0.04, 0]], [0, PIVOT - 0.235, -R], [0, 1, 0], 18);
    for (const s of [-1, 1]) {
      cut(put, gm, (c) => {
        c.moveTo(0, 0), c.lineTo(0.16, 0), c.quadraticCurveTo(0.05, 0.03, 0.02, 0.13), c.lineTo(0, 0.13);
      }, 0.014, 0.003, [s * 0.045, 0.925, -R + 0.03], [0, -rad, 0], 4);
      q(gm, [s * 0.082, PIVOT - 0.09, -R], [0.022, 0.2, 0.11], null, 0.008);
      r(steel, [s * 0.07, PIVOT, -R], [s * 0.11, PIVOT, -R], 0.026, 0.024, 12);
    }
    q(gm, [0, PIVOT - 0.185, -R], [0.19, 0.04, 0.14], null, 0.01);
    // Traba de elevación: arco graduado con su perilla
    bent(put, steel, [[0.118, PIVOT - 0.16, -R + 0.03], [0.118, PIVOT - 0.12, -R + 0.13], [0.118, PIVOT - 0.03, -R + 0.16]], 0.007, 6, 0.06, false, 4);
    // Bolsa de vainas colgada a la derecha
    pack(put, team ? 0x7d6b47 : 0x474c38, [0.15, PIVOT - 0.2, -R + 0.02], [0.13, 0.2, 0.2], null, 4, 10, 0.6);
    ride.add(fin('steel'));
  }
  const gun = heavyGun('topgun');
  gun.position.set(0, PIVOT, -TOP.reach);
  {
    const { b: q, rod: r, add: put, end: fin } = parts(1),
      s0 = TOP.guard,
      lean = 0.3;
    // Escudo: chapa central baja, recortada para el caño y el alza, y dos alas con ventana
    cut(put, olive, (c) => {
      c.moveTo(-0.2, s0.low + 0.04), c.quadraticCurveTo(-0.2, s0.low, -0.16, s0.low), c.lineTo(0.16, s0.low), c.quadraticCurveTo(0.2, s0.low, 0.2, s0.low + 0.04);
      c.lineTo(0.2, s0.mid), c.lineTo(0.07, s0.mid), c.quadraticCurveTo(0.055, s0.mid - 0.02, 0.055, 0.005), c.absarc(0, 0.005, 0.055, 0, Math.PI, true), c.quadraticCurveTo(-0.055, s0.mid - 0.02, -0.07, s0.mid), c.lineTo(-0.2, s0.mid);
    }, 0.013, 0.003, [0, 0, s0.z], null, 5);
    for (const s of [-1, 1]) {
      const at = (x, y, d = 0) => [s * (0.19 + x * Math.cos(lean) + d * Math.sin(lean)), y, s0.z + x * Math.sin(lean) - d * Math.cos(lean)],
        turnY = [0, s > 0 ? -lean : lean, 0],
        W = (s0.w - 0.19) / Math.cos(lean);
      cut(put, olive, (c) => {
        const X = (v) => s * v;
        c.moveTo(X(0), s0.low + 0.02), c.lineTo(X(W - 0.09), s0.low + 0.02), c.quadraticCurveTo(X(W), s0.low + 0.03, X(W), s0.low + 0.13);
        c.lineTo(X(W), s0.high - 0.09), c.quadraticCurveTo(X(W), s0.high, X(W - 0.09), s0.high), c.lineTo(X(0.05), s0.high), c.quadraticCurveTo(X(0), s0.high, X(0), s0.high - 0.05);
        const o = new T.Path(),
          x0 = 0.045,
          x1 = W - 0.045,
          y0 = 0.1,
          y1 = s0.high - 0.045;
        o.moveTo(X(x0), y0), o.lineTo(X(x0), y1), o.lineTo(X(x1 - 0.04), y1), o.quadraticCurveTo(X(x1), y1, X(x1), y1 - 0.04), o.lineTo(X(x1), y0);
        c.holes.push(o);
      }, 0.013, 0.003, at(0, 0), turnY, 5);
      // Marco abulonado de la ventana, nervio y tirantes a la cuna
      for (const [x, y] of [[0.02, 0.09], [0.02, 0.2], [0.02, 0.31], [W - 0.022, 0.09], [W - 0.022, 0.2], [W * 0.5, 0.078], [W * 0.5, 0.319]]) turn(put, steel, [[0, 0.011], [0.006, 0.01], [0.009, 0]], at(x, y, 0.006), [s * Math.sin(lean), 0, -Math.cos(lean)], 6);
      rib(put, lit, at(0.05, -0.1, 0.007), at(W - 0.05, -0.1, 0.007), 0.035, 0.01, [s * Math.sin(lean), 0, -Math.cos(lean)]);
      rib(put, lit, at(0.05, -0.2, 0.007), at(W - 0.07, -0.2, 0.007), 0.035, 0.01, [s * Math.sin(lean), 0, -Math.cos(lean)]);
      bent(put, dark, [[s * 0.055, -0.03, -0.12], [s * 0.13, -0.05, -0.2], [s * 0.19, -0.06, s0.z + 0.012]], 0.01, 7, 0.05, false, 3);
      bent(put, dark, [[s * 0.055, -0.05, -0.16], [s * 0.14, -0.2, -0.26], at(0.1, -0.24, -0.01)], 0.01, 7, 0.05, false, 3);
    }
    void q, void r;
    const shield = skin(fin('armor'), team);
    shield.name = 'shield';
    gun.add(shield);
    // Vidrio blindado de las dos ventanas, en una sola malla
    const P = [];
    for (const s of [-1, 1]) {
      const W = (s0.w - 0.19) / Math.cos(lean),
        c = [[0.03, 0.09], [W - 0.03, 0.09], [W - 0.03, s0.high - 0.03], [0.03, s0.high - 0.03]].map(([x, y]) => [s * (0.19 + x * Math.cos(lean)), y, s0.z + x * Math.sin(lean)]);
      P.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3));
    geo.computeVertexNormals();
    const pane = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x9cc0b4, transparent: true, opacity: 0.17, roughness: 0.08, metalness: 0.3, depthWrite: false, side: T.DoubleSide }));
    pane.name = 'glass';
    gun.add(pane);
  }
  ride.add(gun);
  g.add(ride);
  return g;
}
const caps = [[], []];
export function armor(team,light=false) {
  const src = (cache[team] ??= build(team));
  const v = src.clone();
  v.getObjectByName('turret').add((caps[+light][team] ??= light ? lid(team) : hatch(team)).clone());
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
    const { b: eb, end: ee, add: ea } = parts(1);
    // Faldones laterales con bloques ERA biselados montados por fuera del faldón, con riel y bulones.
    for (const sign of [-1, 1]) {
      eb(dark, [sign * 1.56, 1.09, 0.0], [0.06, 0.62, 5.95], null, 0.015);
      eb(black, [sign * 1.58, 0.77, 0.0], [0.05, 0.08, 5.95]);
      for (let i = 0; i < 6; i++) {
        const z = -2.5 + i;
        // Bloque con la cara de afuera biselada, un nervio al medio y bulones de sujeción
        cut(ea, eraCol, rounded(0.93, 0.57, 0.045), 0.12, 0.03, [sign * 1.64, 1.09, z], [0, rad, 0], 1);
        rib(ea, eraCol, [sign * 1.698, 1.09, z - 0.34], [sign * 1.698, 1.09, z + 0.34], 0.06, 0.013, [sign, 0, 0]);
        for (const dy of [-0.2, 0.2])
          for (const dz of [-0.36, 0.36]) turn(ea, boltCol, [[0, 0.028], [0.006, 0.026], [0.02, 0.017], [0.024, 0]], [sign * 1.698, 1.09 + dy, z + dz], [sign, 0, 0], 5);
      }
    }
    const hullEra = ee('armor');
    hullEra.material = camoFor('armor', team);
    weather(hullEra.geometry);
    v.add(hullEra);
    if (!team) {
      const { b: tb, end: te, add: ta } = parts(1);
      for (const sign of [-1, 1]) {
        tb(dark, [sign * 1.0, 0.47, 0.12], [0.1, 0.56, 1.58], null, 0.02);
        for (const z of [-0.375, 0.12, 0.615]) {
          cut(ta, turretEraCol, rounded(0.475, 0.55, 0.04), 0.34, 0.04, [sign * 1.15, 0.47, z], [0, rad, 0], 1);
          rib(ta, turretEraCol, [sign * 1.319, 0.36, z], [sign * 1.319, 0.58, z], 0.05, 0.012, [sign, 0, 0]);
          for (const [dy, dz] of [[0.18, -0.15], [0.18, 0.15], [-0.18, -0.15], [-0.18, 0.15]]) turn(ta, boltCol, [[0, 0.025], [0.006, 0.024], [0.018, 0.015], [0.021, 0]], [sign * 1.319, 0.47 + dy, z + dz], [sign, 0, 0], 5);
        }
      }
      const tEra = te('armor');
      weather(tEra.geometry, 1.62);
      turret.add(tEra);
    } else {
      // Lanzamisiles ATGM detallado: soporte, tubo con aros, banda táctica, mira y tapa oscura.
      const { b: pb, end: pe, add: pa } = parts(1);
      pb(dark, [0, 0.85, 0.08], [0.16, 0.44, 0.24], null, 0.02);
      const M = [0, 1.15, 0],
        F = [0, 0, -1];
      turn(pa, black, [[-1.0, 0], [-0.985, 0.1], [-1.0, 0.118], [-0.97, 0.128]], M, F, 20);
      turn(pa, 0x454c38, [[-0.97, 0.128], [-0.96, 0.15], [-0.9, 0.152], [-0.885, 0.135], [-0.48, 0.135], [-0.47, 0.15], [-0.42, 0.15], [-0.41, 0.135], [0.41, 0.135], [0.42, 0.15], [0.47, 0.15], [0.48, 0.135], [0.555, 0.135]], M, F, 20);
      turn(pa, 0xd4a442, [[0.555, 0.138], [0.64, 0.138]], M, F, 20);
      turn(pa, 0x454c38, [[0.64, 0.135], [0.885, 0.135], [0.9, 0.152], [0.96, 0.152], [0.975, 0.138], [0.965, 0.118]], M, F, 20);
      turn(pa, black, [[0.965, 0.118], [0.95, 0.112], [0.945, 0.05], [0.955, 0]], M, F, 20);
      // Cuna, mira con parasol y manija de apunte
      for (const z of [-0.2, 0.2]) pb(dark, [0, 1.02, z], [0.2, 0.1, 0.07], null, 0.03);
      cut(pa, dark, rounded(0.17, 0.17, 0.04), 0.32, 0.015, [-0.2, 1.1, -0.18], null, 3);
      turn(pa, dark, [[0, 0.07], [0.05, 0.074], [0.055, 0.066], [0.02, 0.06]], [-0.2, 1.1, -0.34], F, 14);
      turn(pa, 0x5d8fa6, [[0.018, 0.06], [0.026, 0.035], [0.028, 0]], [-0.2, 1.1, -0.34], F, 14);
      const pod = pe('metal');
      turret.add(pod);
    }
    v.getObjectByName('tube').scale.set(0.55, 0.55, 1);
    // El casco liviano es el mismo achicado en largo: las ruedas de apoyo se compensan para que
    // sigan siendo redondas (la matriz lleva el estirón entre la posición y el giro).
    for (const m of v.children)
      if (m.name === 'wheel' && Math.abs(m.position.z) < 2.9) {
        m.matrixAutoUpdate = false;
        m.userData.round = 1 / 0.82;
        turnRound(m);
      }
  }
  v.userData = { recoil: 0, belts, left: 0, right: 0 };
  return v;
}

const aimDir = new T.Vector3(),
  aimInv = new T.Quaternion();
const stretch = new T.Matrix4();
function turnRound(m) {
  m.matrix.makeRotationX(m.rotation.x).premultiply(stretch.makeScale(1, 1, m.userData.round)).setPosition(m.position);
  m.matrixWorldNeedsUpdate = true;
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
  // El cañón también apunta en el mundo: inclinado en una ladera se lo ve mirar adonde va el proyectil.
  const cy = v.yaw + (v.ty || 0),
    cp = v.tp || 0;
  aimDir.set(-Math.sin(cy) * Math.cos(cp), Math.sin(cp), -Math.cos(cy) * Math.cos(cp)).applyQuaternion(aimInv.copy(obj.quaternion).invert());
  const aside = v.hp > 0 ? Math.atan2(-aimDir.x, -aimDir.z) : v.ty || 0;
  if (turret) turret.rotation.y = aside;
  if (gun) gun.rotation.x = v.hp > 0 ? Math.asin(T.MathUtils.clamp(aimDir.y, -1, 1)) : cp;
  // Ametralladora de la escotilla: apunta en el mundo, así el caño va adonde mira el artillero
  // aunque el tanque esté inclinado.
  const top = u.top === undefined ? (u.top = obj.getObjectByName('topmount') || null) : u.top;
  if (top) {
    const yaw = v.yaw + (v.ty || 0) + (v.gy || 0),
      gp = v.hp > 0 ? v.gp || 0 : -0.36,
      arm = (u.topgun ??= top.getObjectByName('topgun'));
    aimDir.set(-Math.sin(yaw) * Math.cos(gp), Math.sin(gp), -Math.cos(yaw) * Math.cos(gp)).applyQuaternion(aimInv.copy(obj.quaternion).invert());
    top.rotation.y = Math.atan2(-aimDir.x, -aimDir.z) - aside;
    arm.rotation.x = Math.asin(T.MathUtils.clamp(aimDir.y, -1, 1));
    u.topKick = Math.max(0, (u.topKick || 0) - dt * 14);
    arm.position.z = 0.028 * u.topKick - TOP.reach;
    arm.position.y = PIVOT + 0.003 * u.topKick * Math.sin((u.topShots || 0) * 2.1);
  }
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
  for (const m of obj.children)
    if (m.name === 'wheel') {
      m.rotation.x -= (m.position.x < 0 ? left : right) / (m.userData.r || 0.33);
      if (m.userData.round) turnRound(m);
    }
}
// Disparo del cañón: retroceso del tubo y sacudida del casco.
export function fireArmor(obj) {
  const u = obj.userData;
  u.recoil = 1;
  u.kv = (u.kv || 0) + 0.9;
}
