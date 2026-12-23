// Blindado de orugas con torreta. Frente hacia -Z, como el 4×4.
import * as T from 'three';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { tilt, weather, char, turn, bent, sheet, cut, rounded, rib, pack, bedroll, lamp, shackle, jerry, ammoBox, solid } from './jeep.js';
import { plate } from './bodywork.js';
import { heavyGun } from './truck.js';
import { CANNON, TOP } from './shared.js';
import { pieces } from './livianos.js';
import raw from './modelos/blindados.bin';

const black = 0x1d201d,
  steel = 0x5c5e55,
  dark = 0x34362f,
  rubber = 0x262723;
const cache = {};

// Oruga de eslabones: el contorno pasa por la rueda motriz, las ruedas de apoyo, la tensora
// y los rodillos de retorno. Cada eslabón es una instancia que recorre ese contorno.
// wheels: [z, y, radio, pieza del modelo]; x: centro de la oruga; w: ancho respecto del eslabón entero.
const LINK = 0.17,
  RUN = {
    tank: {
      x: 1.24,
      w: 0.88,
      wheels: [[-2.98, 0.62, 0.28, 'tensora'], ...[0, 1, 2, 3, 4, 5, 6].map((i) => [-2.3 + i * 0.77, 0.436, 0.36, 'rueda']), ...[-1.55, 0, 1.55].map((z) => [z, 0.87, 0.09, 'rodillo']), [3.0, 0.64, 0.3, 'motriz']],
    },
    ifv: {
      x: 1.11,
      w: 0.68,
      wheels: [[-2.36, 0.56, 0.26, 'motriz'], ...[0, 1, 2, 3, 4, 5].map((i) => [-1.85 + i * 0.74, 0.376, 0.3, 'rueda']), ...[-1.1, 0, 1.1].map((z) => [z, 0.75, 0.08, 'rodillo']), [2.38, 0.56, 0.24, 'tensora']],
    },
  },
  loops = {};
let linkParts = null;
// Contorno cerrado en el plano (z, y), en sentido horario, con puntos cada pocos centímetros.
function trackLoop(kind) {
  if (loops[kind]) return loops[kind];
  const pts = [];
  for (const [z, y, r] of RUN[kind].wheels)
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
  return (loops[kind] = { length, count, steps, table });
}
// Eslabón: cuerpo de acero con los cantos caídos, dos almohadillas de goma biseladas con la
// garra en el medio, diente guía que se afina hacia adentro y conectores en las puntas.
function linkMesh(kind) {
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
  const { count } = trackLoop(kind),
    belts = [];
  for (const s of [-1, 1]) {
    const m = new T.InstancedMesh(linkParts.geometry, linkParts.material, count);
    m.name = s < 0 ? 'trackL' : 'trackR';
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.side = s;
    m.userData.run = kind;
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
  const { length, count, steps, table } = trackLoop(mesh.userData.run),
    { x, w } = RUN[mesh.userData.run],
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
    _p.set(mesh.userData.side * x, y, z);
    mesh.setMatrixAt(i, _m.compose(_p, _q, _one.set(w, 1, 1)));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// Tanque y blindado liviano hechos en Blender (blender/blindados.py): casco, torreta fundida,
// mantelete y tubo, más las piezas que se abren (tapa del conductor y rampa de la tropa).
const HATCH = { tank: [0, 1.5, -1.84], ifv: [-0.56, 1.56, -0.75] },
  RAMP = [0, 0.6, 2.62];
function build(team, kind) {
  const v = group(),
    take = (node, floor, base = 0) => pieces(kind, node, team, (g) => weather(g, base), raw, 4.4, floor, 1),
    hinge = (name, node, at) => {
      const g = group();
      g.name = name;
      g.position.set(...at);
      for (const m of take(node, 0)) {
        m.position.set(-at[0], -at[1], -at[2]);
        g.add(m);
      }
      v.add(g);
    };
  v.add(shadow(kind === 'tank' ? 4.2 : 3.6, kind === 'tank' ? 8.2 : 6.8), ...take('casco', 0));
  hinge('driverHatch', 'escotilla', HATCH[kind]);
  if (kind === 'ifv') {
    hinge('ramp', 'rampa', RAMP);
    // Con la rampa baja se ve el hueco entero, a oscuras: quien entra se pierde adentro.
    const dark = new T.Mesh(new T.PlaneGeometry(1.36, 0.8), new T.MeshBasicMaterial({ color: 0x07080a }));
    dark.name = 'rampDark';
    dark.position.set(0, 1.02, 2.625);
    dark.visible = false;
    v.add(dark);
  }
  for (const s of [-1, 1])
    for (const [z, y, r, node] of RUN[kind].wheels) {
      const w = group();
      w.add(...pieces(kind + 'w', node, team, null, raw, 4.4, -0.3, 1));
      w.position.set(s * RUN[kind].x, y, z);
      w.name = 'wheel';
      w.userData.r = r;
      v.add(w);
    }
  // Torreta: gira sobre el centro del casco. El cañón pivotea al frente, a la altura del eje.
  const turret = group(),
    gun = group(),
    tube = group();
  turret.name = 'turret';
  turret.position.set(0, 1.62, 0);
  turret.add(...take('torreta', -1.6, 1.62));
  gun.name = 'gun';
  gun.position.set(0, CANNON.pivot - 1.62, kind === 'tank' ? -0.9 : -0.74);
  gun.add(...take('mantelete', -1.6, 1.62));
  tube.name = 'tube';
  tube.add(...take('tubo', -1.6, 1.62));
  gun.add(tube);
  turret.add(gun);
  v.add(turret);
  const plate = label(team ? 'B2 • 08' : 'B1 • 05');
  plate.scale.set(0.44, 0.09, 1);
  plate.position.set(kind === 'tank' ? 0.6 : 0, kind === 'tank' ? 1.12 : 1.34, kind === 'tank' ? 3.262 : 2.665);
  v.add(plate);
  return v;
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
const caps = [];
export function armor(team, light = false) {
  const kind = light ? 'ifv' : 'tank',
    v = (cache[team + kind] ??= build(team, kind)).clone();
  if (!light) v.getObjectByName('turret').add((caps[team] ??= hatch(team)).clone());
  const belts = linkMesh(kind);
  for (const b of belts) {
    placeLinks(b, 0);
    v.add(b);
  }
  v.userData = { recoil: 0, belts, left: 0, right: 0 };
  return v;
}

const aimDir = new T.Vector3(),
  aimInv = new T.Quaternion();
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
    }
}
// Disparo del cañón: retroceso del tubo y sacudida del casco.
export function fireArmor(obj) {
  const u = obj.userData;
  u.recoil = 1;
  u.kv = (u.kv || 0) + 0.9;
}
