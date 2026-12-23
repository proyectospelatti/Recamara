import { reshaped } from './lejos.js';
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { parts, group, rad, shadow, label, camoFor } from './parts.js';
import { height } from './map.js';
import { LOOSE } from './shared.js';
import { sleeve } from './sleeve.js';
import { plate, loft, wing } from './bodywork.js';
import { cloth } from './gloves.js';
import { hull, wheel } from './livianos.js';
const black = 0x1c201f,
  tire = 0x272826,
  grey = 0x555647,
  steel = 0x797d75,
  dark = 0x383930;
let cache = [],
  wheelGeo;
// Manos del conductor (primera persona). Los guantes agarran el aro del volante y los
// antebrazos y brazos se recalculan cada cuadro, del guante hasta el hombro (que queda detrás
// de la cámara), así nunca se ve el final de una manga flotando cuando se dobla.
const GRIP = 1.0; // giro máximo de las manos; más allá el aro se desliza bajo los guantes
let driverRig;
function gloves(s) {
  let { rod, e, end } = parts();
  {
    const x = s * 0.143,
      y = 0.098;
    // Guantes en el sistema de coordenadas del volante
    e(0x3e392c, [x, y, 0.032], [0.055, 0.052, 0.036], [0.02, 0, s * 0.58]);
    e(0x2b2922, [x + s * 0.014, y + 0.006, 0.053], [0.044, 0.034, 0.02], [0, 0.15, s * -0.88]);
    for (let i = 0; i < 4; i++) {
      let a = 0.42 + i * 0.137,
        u = 0.181 * Math.cos(a),
        v = 0.181 * Math.sin(a);
      rod(0x484336, [s * u, v, 0.042], [s * u * 1.135, v * 1.135, 0.006], 0.014, 0.013, 9);
      e(0x343128, [s * u * 1.1, v * 1.1, 0.027], [0.015, 0.014, 0.016]);
      rod(0x3b362c, [s * u * 1.135, v * 1.135, 0.006], [s * u * 1.04, v * 1.04, -0.033], 0.013, 0.011, 9);
    }
    rod(0x494131, [s * 0.132, 0.07, 0.054], [s * 0.087, 0.108, 0.027], 0.02, 0.016);
    e(0x3d382e, [s * 0.087, 0.108, 0.027], [0.016, 0.017, 0.017]);
    // Muñeca: tapa el corte entre el guante y el puño de la manga.
    e(0x33312b, [s * 0.158, 0.078, 0.048], [0.045, 0.045, 0.045]);
  }
  return end('polymer');
}
export function drivingHands(helm) {
  if (!helm?.parent) return;
  if (!driverRig) {
    driverRig = group();
    // Un guante por mano: la derecha se puede soltar para vendarse.
    const grip = group();
    grip.name = 'grip';
    grip.add(gloves(-1), gloves(1));
    driverRig.add(grip);
    for (let s of [-1, 1]) {
      const arm = sleeve(cloth(), 44, 20);
      arm.userData.side = s;
      driverRig.add(arm);
    }
  }
  if (driverRig.parent !== helm.parent) helm.parent.add(driverRig);
  poseHands(helm);
}
export function hideHands() {
  driverRig?.removeFromParent();
}
// En tercera persona se ve el soldado entero al volante: las manos de primera persona se ocultan.
export function handsShown(on) {
  if (driverRig) driverRig.visible = on;
}
// Brazos del conductor, para vendarse manejando: con free la mano derecha suelta el volante.
export function wheelArms(free = false) {
  if (!driverRig?.parent) return null;
  const [grip, left, right] = driverRig.children;
  grip.children[1].visible = right.visible = !free;
  return { parent: driverRig.parent, left, right };
}
const wrist = new T.Vector3(),
  shoulder = new T.Vector3(),
  bend = new T.Vector3();
// Todo en el sistema de la carrocería. El hombro queda un poco detrás y debajo del ojo del
// conductor (la cámara va en -0.46, 1.63, 0.1).
function poseHands(helm) {
  if (!helm || !driverRig) return;
  const grip = driverRig.children[0];
  grip.position.copy(helm.position);
  grip.rotation.set(helm.rotation.x, 0, T.MathUtils.clamp(helm.rotation.z, -GRIP, GRIP));
  grip.updateMatrix();
  for (let i = 1; i < driverRig.children.length; i++) {
    const arm = driverRig.children[i],
      s = arm.userData.side;
    wrist.set(s * 0.166, 0.066, 0.052).applyMatrix4(grip.matrix);
    shoulder.set(helm.position.x + s * 0.205, 1.38, helm.position.z + 0.42);
    // El antebrazo sale de la muñeca hacia atrás, abajo y un poco afuera.
    bend.set(s * 0.32, -0.42, 0.85).normalize();
    arm.userData.pose(wrist, bend, shoulder, s);
  }
}
// --- Herrajes compartidos por los vehículos (la camioneta, el cuatriciclo y los blindados los usan).
const flatGeo = (pos, uv, nor) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (nor) g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
};
const uvBox = (pos) => {
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] + pos[i + 1] * 0.6, pos[i + 2] + pos[i + 1] * 0.8);
  return uv;
};
// Torneado alrededor de dir: perfil [avance, radio], del lado de atrás hacia adelante. Los cambios
// suaves de pendiente quedan curvos y los cantos quedan marcados.
export function turn(add, c, prof, pos, dir = [0, 1, 0], n = 16) {
  const segs = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const dh = prof[i + 1][0] - prof[i][0],
      dr = prof[i + 1][1] - prof[i][1],
      l = Math.hypot(dh, dr) || 1;
    segs.push([dh / l, -dr / l]);
  }
  const mix = (a, b) => {
      if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a;
      const x = a[0] + b[0],
        y = a[1] + b[1],
        l = Math.hypot(x, y);
      return [x / l, y / l];
    },
    P = [],
    N = [],
    U = [],
    lap = Math.max(1, Math.round(Math.max(...prof.map((q) => q[1])) * 12));
  segs.forEach((s, i) => {
    const [h0, r0] = prof[i],
      [h1, r1] = prof[i + 1],
      n0 = mix(s, segs[i - 1]),
      n1 = mix(s, segs[i + 1]);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2,
        b = ((k + 1) / n) * Math.PI * 2,
        put = (h, r, m, t, u) => (P.push(Math.cos(t) * r, h, Math.sin(t) * r), N.push(Math.cos(t) * m[0], m[1], Math.sin(t) * m[0]), U.push(u * lap, h * 2 - r * 2));
      if (r0 > 1e-5) put(h0, r0, n0, a, k / n), put(h1, r1, n1, a, k / n), put(h0, r0, n0, b, (k + 1) / n);
      if (r1 > 1e-5) put(h1, r1, n1, a, k / n), put(h1, r1, n1, b, (k + 1) / n), put(h0, r0, n0, b, (k + 1) / n);
    }
  });
  add(flatGeo(P, U, N), c, pos, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...dir).normalize()));
}
// Caño doblado: recorre los puntos con codos curvos y las puntas tapadas. closed lo cierra.
export function bent(add, c, pts, r, n = 10, corner = 0.07, closed = false, steps = 4) {
  const v = pts.map((p) => new T.Vector3(...p)),
    path = [],
    m = v.length;
  for (let i = 0; i < m; i++) {
    if (!closed && (i === 0 || i === m - 1)) {
      path.push(v[i].clone());
      continue;
    }
    const a = v[(i + m - 1) % m],
      b = v[(i + 1) % m],
      p = v[i],
      d = Math.min(corner, a.distanceTo(p) * 0.48, b.distanceTo(p) * 0.48),
      from = p.clone().add(a.clone().sub(p).setLength(d)),
      to = p.clone().add(b.clone().sub(p).setLength(d));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      path.push(from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(to, t * t));
    }
  }
  if (closed) path.push(path[0].clone());
  const L = path.length,
    tan = path.map((p, i) => {
      const a = path[i > 0 ? i - 1 : closed ? L - 2 : 0],
        b = path[i < L - 1 ? i + 1 : closed ? 1 : L - 1];
      return b.clone().sub(a).normalize();
    }),
    side = new T.Vector3(0, 1, 0);
  if (Math.abs(tan[0].y) > 0.8) side.set(1, 0, 0);
  const rings = [];
  let run = 0;
  for (let i = 0; i < L; i++) {
    side.addScaledVector(tan[i], -side.dot(tan[i])).normalize();
    const up = tan[i].clone().cross(side);
    if (i) run += path[i].distanceTo(path[i - 1]);
    const row = [];
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2,
        q = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      row.push([path[i].clone().addScaledVector(q, r), q, k / n, run]);
    }
    rings.push(row);
  }
  const P = [],
    N = [],
    U = [],
    put = ([p, q, u, w]) => (P.push(p.x, p.y, p.z), N.push(q.x, q.y, q.z), U.push(u, w * 3));
  for (let i = 0; i < L - 1; i++)
    for (let k = 0; k < n; k++) {
      const a = rings[i][k],
        b = rings[i][k + 1],
        d = rings[i + 1][k],
        e = rings[i + 1][k + 1];
      [a, b, d, b, e, d].forEach(put);
    }
  if (!closed)
    for (const [i, s] of [[0, -1], [L - 1, 1]]) {
      const q = tan[i].clone().multiplyScalar(s),
        o = [path[i], q, 0, 0];
      for (let k = 0; k < n; k++) {
        const a = [rings[i][k][0], q, 0, 0],
          b = [rings[i][k + 1][0], q, 0, 0];
        (s > 0 ? [o, a, b] : [o, b, a]).forEach(put);
      }
    }
  add(flatGeo(P, U, N), c, [0, 0, 0]);
}
// Cuerpo cerrado entre contornos con la misma cantidad de puntos; los extremos se tapan.
// caps: qué puntas se tapan (una punta metida en otra pieza no hace falta).
export function solid(add, c, loops, crease = 0.6, p = [0, 0, 0], r, caps = [1, 1]) {
  const n = loops[0].length,
    P = [],
    tri = (a, b, d) => P.push(...a, ...b, ...d),
    mid = (l) => [0, 1, 2].map((k) => l.reduce((s, q) => s + q[k], 0) / n);
  for (let i = 0; i < loops.length - 1; i++)
    for (let k = 0; k < n; k++) {
      const a = loops[i][k],
        b = loops[i][(k + 1) % n],
        d = loops[i + 1][k],
        e = loops[i + 1][(k + 1) % n];
      tri(a, b, d), tri(b, e, d);
    }
  for (const [l, s] of [[loops[0], 1], [loops[loops.length - 1], 0]]) {
    if (!caps[s ? 0 : 1]) continue;
    if (n < 7) {
      for (let k = 1; k < n - 1; k++) s ? tri(l[0], l[k + 1], l[k]) : tri(l[0], l[k], l[k + 1]);
      continue;
    }
    const o = mid(l);
    for (let k = 0; k < n; k++) s ? tri(o, l[(k + 1) % n], l[k]) : tri(o, l[k], l[(k + 1) % n]);
  }
  // Si quedó del revés (volumen negativo) se da vuelta cada cara.
  let vol = 0;
  for (let i = 0; i < P.length; i += 9) {
    const [x1, y1, z1, x2, y2, z2, x3, y3, z3] = P.slice(i, i + 9);
    vol += x1 * (y2 * z3 - y3 * z2) - y1 * (x2 * z3 - x3 * z2) + z1 * (x2 * y3 - x3 * y2);
  }
  if (vol < 0) for (let i = 0; i < P.length; i += 9) for (let k = 3; k < 6; k++) [P[i + k], P[i + k + 3]] = [P[i + k + 3], P[i + k]];
  add(toCreasedNormals(flatGeo(P, uvBox(P)), crease), c, p, r);
}
// Perfil laminado (y, z) de lado a lado en x, con las puntas recortadas y corridas hacia atrás.
export function bar(add, c, prof, hw, cut = 0.03, back = 0) {
  const cy = prof.reduce((s, q) => s + q[0], 0) / prof.length,
    cz = prof.reduce((s, q) => s + q[1], 0) / prof.length,
    at = (x, k, dz) => prof.map(([y, z]) => [x, cy + (y - cy) * k, cz + (z - cz) * k + dz]);
  solid(add, c, [at(-hw, 0.72, back), at(-hw + cut, 1, back * 0.7), at(-hw + cut * 4, 1, 0), at(hw - cut * 4, 1, 0), at(hw - cut, 1, back * 0.7), at(hw, 0.72, back)]);
}
// Chapa doblada de espesor t: recorre los puntos (y, z) y va de x0 a x1.
export function sheet(add, c, path, x0, x1, t = 0.012) {
  const off = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] + ((b[1] - a[1]) / l) * t, p[1] - ((b[0] - a[0]) / l) * t];
  });
  const P = [],
    quad = (a, b, d, e) => P.push(...a, ...b, ...d, ...a, ...d, ...e),
    at = (x, [y, z]) => [x, y, z],
    up = path[1][1] >= path[0][1] ? 1 : 0,
    lo = Math.min(x0, x1),
    hi = Math.max(x0, x1);
  const face = (...q) => quad(...(up ? q : q.reverse()));
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      b = path[i + 1],
      d = off[i],
      e = off[i + 1];
    face(at(lo, d), at(lo, e), at(hi, e), at(hi, d));
    face(at(lo, a), at(hi, a), at(hi, b), at(lo, b));
    face(at(lo, a), at(lo, b), at(lo, e), at(lo, d));
    face(at(hi, a), at(hi, d), at(hi, e), at(hi, b));
  }
  const z = path.length - 1;
  face(at(lo, path[0]), at(lo, off[0]), at(hi, off[0]), at(hi, path[0]));
  face(at(lo, path[z]), at(hi, path[z]), at(hi, off[z]), at(lo, off[z]));
  add(toCreasedNormals(flatGeo(P, uvBox(P)), 0.7), c, [0, 0, 0]);
}
// Silueta recortada con canto biselado, centrada en su espesor (mira a +Z antes de girar).
export function cut(add, c, draw, depth, bevel, p, r, seg = 3) {
  const s = new T.Shape();
  draw(s);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(1e-4, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: seg });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  add(toCreasedNormals(g, 0.6), c, p, r);
}
export const rounded = (w, h, r) => (q) => {
  const x = w / 2,
    y = h / 2;
  q.moveTo(-x + r, -y);
  q.lineTo(x - r, -y);
  q.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  q.lineTo(x, y - r);
  q.absarc(x - r, y - r, r, 0, Math.PI / 2);
  q.lineTo(-x + r, y);
  q.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  q.lineTo(-x, -y + r);
  q.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
};
// Nervio estampado en la chapa: media caña baja con las puntas redondas. out: hacia dónde sale.
export function rib(add, c, a, b, w, h, out) {
  const u = new T.Vector3(...a),
    v = new T.Vector3(...b),
    y = v.clone().sub(u),
    l = y.length(),
    z = new T.Vector3(...out).normalize();
  y.normalize();
  const x = y.clone().cross(z).normalize();
  z.copy(x).cross(y);
  const g = new T.CapsuleGeometry(w / 2, Math.max(0.001, l - w), 2, 6);
  g.scale(1, 1, h / (w / 2));
  add(g, c, u.lerp(v, 0.5).toArray(), new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)));
}
// Bulto de lona: bloque hinchado con las esquinas redondas y arrugas suaves.
export function pack(add, c, p, d, r, seed = 1, n = 14, soft = 0.55) {
  const g = new T.SphereGeometry(1, n, Math.round(n * 0.7)),
    q = g.attributes.position,
    pw = (x) => Math.sign(x) * Math.abs(x) ** soft;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      k = 1 + 0.035 * Math.sin(x * 5 + seed * 2.1 + z * 3) + 0.03 * Math.sin(y * 7 + z * 5 + seed);
    // Achata arriba y abajo más que a los costados: una bolsa apoyada, no un huevo.
    const s = 1 / Math.max(1, Math.hypot(pw(x), pw(z)) / 1.12);
    q.setXYZ(i, pw(x) * s * k * d[0] * 0.5, pw(y) * k * d[1] * 0.5, pw(z) * s * k * d[2] * 0.5);
  }
  g.computeVertexNormals();
  add(g, c, p, r);
}
// Rollo de lona de a hasta b: vueltas a la vista en las puntas, arrugas, y correas que lo aprietan.
export function bedroll(add, [c, fold, strap, buckle], a, b, r, straps = [], n = 14, up = [0, 1, 0]) {
  const u = new T.Vector3(...a),
    v = new T.Vector3(...b),
    dir = v.clone().sub(u),
    l = dir.length();
  dir.normalize();
  const y = new T.Vector3(...up).addScaledVector(dir, -dir.dot(new T.Vector3(...up))).normalize(),
    x = y.clone().cross(dir),
    m = Math.max(6, Math.round(l / 0.09)),
    rad = (t, k) => {
      const near = straps.reduce((s, q) => Math.min(s, Math.abs(q - t) * l), 9);
      return r * (1 + 0.035 * Math.sin(t * 17 + k * 1.3) + 0.03 * Math.sin(t * 41 + k * 2.1) - 0.09 * Math.exp(-((near / 0.05) ** 2)));
    },
    loops = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m,
      e = i === 0 || i === m ? 0.94 : 1,
      row = [];
    for (let k = 0; k < n; k++) {
      const w = (k / n) * Math.PI * 2,
        q = rad(t, k) * e;
      const p = u.clone().addScaledVector(dir, t * l).addScaledVector(x, Math.cos(w) * q).addScaledVector(y, Math.sin(w) * q);
      row.push([p.x, p.y, p.z]);
    }
    loops.push(row);
  }
  solid(add, c, loops, 0.9);
  // Espiral de las puntas: escalones de las vueltas
  for (const s of [-1, 1]) {
    const o = s < 0 ? u : v,
      d = dir.clone().multiplyScalar(s).toArray();
    turn(add, fold, [[-0.004, r * 0.9], [0.01, r * 0.86], [0.003, r * 0.76], [0.01, r * 0.64], [0.003, r * 0.55], [0.01, r * 0.41], [0.003, r * 0.32], [0.009, r * 0.17], [0.009, 0]], o.toArray(), d, n);
  }
  for (const t of straps) {
    const o = u.clone().addScaledVector(dir, t * l),
      q = r * 0.95;
    turn(add, strap, [[-0.015, q], [-0.013, q + 0.006], [0.013, q + 0.006], [0.015, q]], o.toArray(), dir.toArray(), n);
    const p = o.clone().addScaledVector(x, q * 0.72).addScaledVector(y, q * 0.72);
    add(new T.BoxGeometry(0.03, 0.012, 0.036), buckle, p.toArray(), new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x.clone().sub(y).normalize(), x.clone().add(y).normalize(), dir)));
  }
}
// Faro o luz: carcasa torneada, aro y lente abombada. pos: centro del aro; dir: hacia dónde alumbra.
export function lamp(add, lens, shell, pos, dir, r, deep, n = 18, rim = shell) {
  turn(add, shell, [[-deep, 0], [-deep, r * 0.55], [-deep * 0.55, r * 0.95], [-deep * 0.1, r * 1.08]], pos, dir, n);
  turn(add, rim, [[-deep * 0.1, r * 1.08], [0, r * 1.18], [r * 0.12, r * 1.18], [r * 0.18, r * 1.08], [r * 0.06, r * 0.98]], pos, dir, n);
  // Lente en dos tonos: el aro tallado más oscuro y el centro, donde está la lámpara, más claro
  turn(add, new T.Color(lens).multiplyScalar(0.62).getHex(), [[r * 0.06, r], [r * 0.17, r * 0.86], [r * 0.24, r * 0.62]], pos, dir, n);
  turn(add, lens, [[r * 0.24, r * 0.62], [r * 0.29, r * 0.4], [r * 0.31, 0]], pos, dir, n);
}
// Grillete colgado de su oreja: placa recortada que sale hacia face (±1 en z), arco en U y perno.
export function shackle(add, c, plateC, [x, y, z], face, k = 1) {
  cut(add, plateC, (q) => {
    q.moveTo(0, -0.055 * k);
    q.lineTo(0.05 * k, -0.04 * k);
    q.absarc(0.05 * k, 0, 0.04 * k, -Math.PI / 2, Math.PI / 2);
    q.lineTo(0, 0.055 * k);
  }, 0.026 * k, 0.004 * k, [x, y, z], [0, face > 0 ? -rad : rad, 0]);
  const w = 0.034 * k,
    f = z + face * 0.05 * k;
  bent(add, c, [[x - w, y, f], [x - w * 1.35, y - 0.055 * k, f + face * 0.004], [x - w * 0.9, y - 0.105 * k, f + face * 0.008], [x + w * 0.9, y - 0.105 * k, f + face * 0.008], [x + w * 1.35, y - 0.055 * k, f + face * 0.004], [x + w, y, f]], 0.011 * k, 7, 0.05 * k, false, 2);
  turn(add, c, [[0, 0], [0, 0.017 * k], [0.018 * k, 0.017 * k], [0.018 * k, 0.009 * k], [w * 2.9, 0.009 * k], [w * 2.9, 0.016 * k], [w * 2.9 + 0.012 * k, 0.016 * k], [w * 2.9 + 0.012 * k, 0]], [x - w * 1.75, y, f], [1, 0, 0], 7);
}
// Faldón de goma: colgado de una planchuela abulonada, con nervios y el borde de abajo curvado.
export function flap(add, [x, y, z], w, h, rubberC = 0x1c201f, steelC = 0x797d75) {
  sheet(add, rubberC, [[y - h, z + 0.05], [y - h * 0.8, z + 0.022], [y - h * 0.4, z + 0.004], [y, z]], x - w / 2, x + w / 2, 0.012);
  for (const q of [-0.3, 0, 0.3]) rib(add, rubberC, [x + q * w, y - h * 0.72, z + 0.027], [x + q * w, y - h * 0.22, z + 0.011], 0.022, 0.008, [0, 0.05, 1]);
  add(new T.BoxGeometry(w * 0.96, 0.03, 0.008), steelC, [x, y - 0.025, z + 0.016]);
  for (const q of [-0.36, 0, 0.36]) turn(add, steelC, [[0, 0.01], [0.008, 0.008], [0.008, 0]], [x + q * w, y - 0.025, z + 0.02], [0, 0, 1], 6);
}
// Bidón de 20 litros: cuerpo con el hombro inclinado del pico, X estampada, tres asas y tapa a palanca.
export function jerry(add, c, [x, y, z], w, h, d, yaw = 0) {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw),
    at = (dx, dy, dz) => [x + dx * cs + dz * sn, y + dy, z - dx * sn + dz * cs],
    lit = new T.Color(c).multiplyScalar(1.14).getHex(),
    low = new T.Color(c).multiplyScalar(0.7).getHex(),
    X = w / 2,
    Y = h / 2,
    r = w * 0.13;
  cut(add, c, (q) => {
    q.moveTo(-X + r, -Y);
    q.lineTo(X - r, -Y);
    q.quadraticCurveTo(X, -Y, X, -Y + r);
    q.lineTo(X, Y * 0.62);
    q.lineTo(X * 0.62, Y);
    q.lineTo(-X + r, Y);
    q.quadraticCurveTo(-X, Y, -X, Y - r);
    q.lineTo(-X, -Y + r);
    q.quadraticCurveTo(-X, -Y, -X + r, -Y);
  }, d, d * 0.16, [x, y, z], [0, yaw, 0], 3);
  for (const s of [-1, 1]) {
    const f = s * (d / 2),
      o = [sn * s, 0, cs * s];
    for (const q of [-1, 1]) rib(add, lit, at(-q * X * 0.62, -Y * 0.66, f), at(q * X * 0.62, Y * 0.52, f), 0.026, 0.009, o);
  }
  for (const s of [-1, 0, 1]) bent(add, low, [at(-X * 0.62, Y - 0.006, s * d * 0.27), at(-X * 0.55, Y + 0.042, s * d * 0.27), at(X * 0.3, Y + 0.042, s * d * 0.27), at(X * 0.42, Y - 0.006, s * d * 0.27)], 0.0085, 5, 0.03, false, 1);
  const nose = [cs * 0.62, 0.78, -sn * 0.62];
  turn(add, low, [[-0.01, 0.026], [0.02, 0.026], [0.024, 0.031], [0.04, 0.031], [0.046, 0.024], [0.046, 0]], at(X * 0.81, Y * 0.82, 0), nose, 10);
  bent(add, 0x1b1e1d, [at(X * 0.99, Y * 0.98, d * 0.12), at(X * 0.72, Y * 1.14, d * 0.12), at(X * 0.72, Y * 1.14, -d * 0.12), at(X * 0.99, Y * 0.98, -d * 0.12)], 0.005, 5, 0.02, false, 2);
}
// Cajón de munición de chapa: nervios, tapa con reborde, traba al frente y manija.
export function ammoBox(add, c, lidC, [x, y, z], [w, h, d], yaw = 0) {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw),
    at = (dx, dy, dz) => [x + dx * cs + dz * sn, y + dy, z - dx * sn + dz * cs],
    r = Math.min(w, d) * 0.09,
    tall = [-rad, 0, 0],
    q = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, 0)).multiply(new T.Quaternion().setFromEuler(new T.Euler(...tall)));
  cut(add, c, rounded(w, d, r), h - 0.02, 0.006, at(0, -0.01, 0), q, 2);
  cut(add, lidC, rounded(w + 0.014, d + 0.014, r * 1.2), 0.032, 0.007, at(0, h / 2 - 0.012, 0), q, 2);
  for (const s of [-1, 1]) {
    const o = [cs * s, 0, -sn * s];
    for (const t of [-0.28, 0.28]) rib(add, c, at((s * w) / 2, -h * 0.38, t * d), at((s * w) / 2, h * 0.2, t * d), 0.022, 0.007, o);
    rib(add, c, at(-w * 0.3, -h * 0.2, (s * d) / 2), at(w * 0.3, -h * 0.2, (s * d) / 2), 0.02, 0.006, [sn * s, 0, cs * s]);
  }
  add(new T.BoxGeometry(w * 0.26, h * 0.3, 0.01), 0x797d75, at(0, h * 0.28, d / 2 + 0.009), [0, yaw, 0]);
  bent(add, 0x1c201f, [at(0, h / 2, -d * 0.22), at(0, h / 2 + 0.026, -d * 0.17), at(0, h / 2 + 0.026, d * 0.17), at(0, h / 2, d * 0.22)], 0.006, 6, 0.02, false, 2);
}
// Malacate: placa, motor y reductora torneados, tambor con el cable enrollado, guía de rodillos y gancho.
export function winch(add, [x, y, z], face, drop, reach) {
  add(new T.BoxGeometry(0.5, 0.014, 0.15), 0x2b2e2b, [x, y - 0.07, z]);
  for (const s of [-1, 1]) {
    turn(add, s > 0 ? 0x3a3e3a : 0x33372f, [[0, 0.064], [0.012, 0.07], [0.028, 0.07], [0.034, 0.058], [0.096, 0.056], [0.108, 0.048], [0.11, 0.024], [0.116, 0.022], [0.116, 0]], [x + s * 0.115, y, z], [s, 0, 0], 13);
    for (const q of [-1, 1]) bent(add, 0x2b2e2b, [[x - 0.13, y + q * 0.056, z + 0.045], [x + 0.13, y + q * 0.056, z + 0.045]], 0.008, 6);
  }
  const coil = [[-0.115, 0.04]];
  for (let i = 0; i < 11; i++) coil.push([-0.108 + i * 0.0196, 0.045], [-0.0982 + i * 0.0196, 0.053]);
  coil.push([0.115, 0.04]);
  turn(add, 0x8c8f88, coil, [x, y, z], [1, 0, 0], 11);
  const f = z + face * reach,
    g = y - drop;
  // Guía: marco, dos rodillos parados y dos acostados
  cut(add, 0x232624, (q) => {
    rounded(0.24, 0.13, 0.02)(q);
    const o = new T.Path();
    o.moveTo(-0.07, -0.03), o.lineTo(-0.07, 0.03), o.lineTo(0.07, 0.03), o.lineTo(0.07, -0.03);
    q.holes.push(o);
  }, 0.014, 0.003, [x, g, f], null, 2);
  for (const s of [-1, 1]) {
    bent(add, 0x797d75, [[x + s * 0.078, g - 0.052, f + face * 0.02], [x + s * 0.078, g + 0.052, f + face * 0.02]], 0.014, 9);
    bent(add, 0x797d75, [[x - 0.06, g + s * 0.04, f + face * 0.022], [x + 0.06, g + s * 0.04, f + face * 0.022]], 0.012, 8);
  }
  bent(add, 0x8c8f88, [[x + 0.02, y + 0.03, z + face * 0.045], [x + 0.01, g + 0.012, f], [x, g - 0.002, f + face * 0.045]], 0.0055, 6, 0.03);
  bent(add, 0x9c3b28, [[x, g, f + face * 0.04], [x, g - 0.035, f + face * 0.052], [x + 0.034, g - 0.062, f + face * 0.052], [x + 0.03, g - 0.1, f + face * 0.052], [x - 0.026, g - 0.1, f + face * 0.052], [x - 0.03, g - 0.066, f + face * 0.052]], 0.0095, 7, 0.03, false, 3);
}
// Cubierta de campo: carcasa torneada con flancos y hombros, barras del dibujo que doblan sobre el
// hombro hasta el flanco, y llanta de acero estampada con sus agujeros, maza y tuercas.
// El molde nunca se agrega a la escena: cada rueda es una copia limpia, sin la rotación de otra.
export function rubber() {
  if (!wheelGeo) wheelGeo = wheelMold();
  return wheelGeo.clone();
}
function wheelMold() {
  const { add, rod, end } = parts(1),
    half = [[0.112, 0.236], [0.136, 0.26], [0.156, 0.292], [0.162, 0.297], [0.163, 0.305], [0.167, 0.34], [0.162, 0.372], [0.147, 0.396], [0.12, 0.406], [0.05, 0.41]],
    side = [-1, 1];
  turn(add, tire, [...half.map(([x, r]) => [-x, r]), ...half.slice().reverse()], [0, 0, 0], [1, 0, 0], 34);
  // Punto del flanco o la banda de rodamiento a la distancia x del centro, con su normal
  const skin = (x) => {
    for (let i = half.length - 1; i > 5; i--) {
      const [x1, r1] = half[i],
        [x0, r0] = half[i - 1];
      if (x <= x0 || i === 6) {
        const t = Math.max(0, Math.min(1, (x - x1) / (x0 - x1))),
          l = Math.hypot(x0 - x1, r0 - r1);
        return x < x1 ? [0.41, 0, 1] : [r1 + (r0 - r1) * t, (r1 - r0) / l, (x0 - x1) / l];
      }
    }
  };
  // Barra: [distancia al centro, corrimiento a lo largo, medio ancho, alto]
  const barra = [[0.1645, -0.002, 0.017, 0.004], [0.156, -0.002, 0.022, 0.013], [0.128, 0.001, 0.025, 0.018], [0.035, 0.022, 0.023, 0.018], [0.006, 0.04, 0.02, 0.018]],
    N = 21,
    P = [];
  for (const s of side)
    for (let k = 0; k < N; k++) {
      const a0 = ((k + (s > 0 ? 0.5 : 0)) / N) * Math.PI * 2,
        rows = barra.map(([x, dz, w, h]) => {
          const [r, nx, nr] = skin(x),
            put = (z, up) => {
              const a = a0 + (z * s) / 0.41,
                R = r + nr * up;
              return [s * (x + nx * up), R * Math.cos(a), R * Math.sin(a)];
            };
          return [put(dz - w, -0.004), put(dz - w * 0.8, h), put(dz + w * 0.8, h), put(dz + w, -0.004)];
        }),
        quad = (a, b, c, d) => (P.push(...a, ...c, ...b), P.push(...a, ...d, ...c));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 3; j++) quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
      quad(...rows[0].slice().reverse());
      quad(...rows[rows.length - 1]);
    }
  add(toCreasedNormals(flatGeo(P, uvBox(P)), 0.5), black, [0, 0, 0]);
  for (const s of side) {
    const d = [s, 0, 0];
    // Llanta: pestaña, garganta y disco abombado
    turn(add, grey, [[0.1, 0.24], [0.12, 0.262], [0.13, 0.26], [0.131, 0.25], [0.12, 0.238], [0.082, 0.23], [0.066, 0.212], [0.07, 0.196], [0.09, 0.172], [0.095, 0.15], [0.088, 0.122], [0.093, 0.108], [0.096, 0]], [0, 0, 0], d, 26);
    turn(add, dark, [[0.09, 0.066], [0.116, 0.064], [0.122, 0.058], [0.14, 0.052], [0.148, 0.043], [0.151, 0]], [0, 0, 0], d, 13); // maza
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.39,
        y = Math.cos(a),
        z = Math.sin(a);
      turn(add, black, [[0.084, 0.027], [0.0965, 0.0265], [0.0965, 0.021], [0.093, 0]], [0, 0.158 * y, 0.158 * z], d, 8);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        y = 0.088 * Math.cos(a),
        z = 0.088 * Math.sin(a);
      turn(add, steel, [[0.09, 0.013], [0.108, 0.012], [0.112, 0.007], [0.118, 0]], [0, y, z], d, 6);
    }
    rod(black, [s * 0.085, 0.214, 0.03], [s * 0.118, 0.205, 0.03], 0.005, 0.004, 5); // válvula
  }
  const mold = end('tread');
  // Cubiertas con tierra seca pegada
  const c = mold.geometry.attributes.color,
    dirt = new T.Color(0x7a6a50),
    col = new T.Color();
  for (let i = 0; i < c.count; i++) {
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(dirt, 0.3);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  return mold;
}
export function weather(geo, base = 0) {
  const p = geo.attributes.position,
    c = geo.attributes.color,
    n = geo.attributes.normal,
    mud = new T.Color(0x4a3c2c),
    dry = new T.Color(0x9a845f),
    dust = new T.Color(0xb3a079),
    col = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i) + base,
      z = p.getZ(i);
    const splash = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 4.3) * Math.cos(z * 7.7 - x * 3.1);
    const low = Math.min(1, Math.max(0, (1.02 - y) / 0.55)) * (0.55 + 0.45 * splash);
    const top = n ? Math.max(0, n.getY(i)) ** 3 * 0.22 : 0;
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    const fleck = Math.sin(x * 31 + y * 17) * Math.sin(z * 23 - y * 29) > 0.55 ? 1 : 0;
    col.lerp(dry, 0.55 * low).lerp(mud, 0.5 * low * fleck).lerp(dust, top);
    c.setXYZ(i, col.r, col.g, col.b);
  }
  c.needsUpdate = true;
}
// Malla aparte para una cosa que se puede desprender (LOOSE en shared.js), con el origen en su centro.
export function loose(v, team, list, i, build, style = 'paint') {
  const P = parts(1);
  build(P);
  const m = P.end(style);
  weather(m.geometry);
  if (style === 'paint') m.material = camoFor('paint', team);
  m.geometry.translate(...list[i].at.map((q) => -q));
  m.position.set(...list[i].at);
  m.name = 'loose';
  m.userData.loose = i;
  v.add(m);
  return m;
}
// Utilitario militar 4×4 hecho en Blender: frente angular de tres listones, faros rectangulares
// hundidos, guardabarros trapezoidales, puertas bajas de caño y jaula antivuelco.
export function jeep(team) {
  if (cache[team]) return cache[team].clone();
  const v = group(),
    { rod, ring, end } = parts(1);
  v.add(shadow(3.4, 6.9));
  hull(v, 'jeep', team, weather);
  // Pala y hacha acostadas sobre el capó, a los lados de la toma de aire
  const lie = (m) => ((m.rotation.x = -0.1), m);
  lie(loose(v, team, LOOSE.jeep, 2, ({ rod, add }) => {
    rod(0x6b5236, [-0.5, 1.232, -1.7], [-0.5, 1.232, -0.86], 0.016);
    rod(0x54402a, [-0.56, 1.232, -0.85], [-0.44, 1.232, -0.85], 0.015);
    loft(add, steel, [{ z: -1.84, p: [[-0.51, 1.226], [-0.5, 1.222], [-0.49, 1.226]] }, { z: -1.77, p: [[-0.58, 1.238], [-0.5, 1.222], [-0.42, 1.238]] }, { z: -1.65, p: [[-0.58, 1.242], [-0.5, 1.226], [-0.42, 1.242]] }, { z: -1.6, p: [[-0.52, 1.245], [-0.5, 1.246], [-0.48, 1.245]] }]);
  }, 'metal'));
  lie(loose(v, team, LOOSE.jeep, 3, ({ rod, b }) => {
    rod(0x6b5236, [0.5, 1.23, -1.68], [0.5, 1.23, -0.9], 0.015);
    b(0x8c2f22, [0.51, 1.23, -1.66], [0.09, 0.022, 0.07], null, 0.006);
    b(steel, [0.575, 1.23, -1.66], [0.05, 0.014, 0.12], null, 0.004);
  }, 'metal'));
  // Bidones a los lados de la rueda de auxilio, cada uno en su canasto
  const can = team ? 0x7d6b47 : 0x474e36;
  for (const i of [0, 7]) loose(v, team, LOOSE.jeep, i, ({ add }) => jerry(add, can, LOOSE.jeep[i].at, 0.27, 0.44, 0.155));
  const spare = wheel(team);
  spare.position.set(...LOOSE.jeep[1].at);
  spare.rotation.y = rad;
  spare.name = 'loose';
  spare.userData.loose = 1;
  v.add(spare);
  // Planchas para arena por fuera de la jaula, del lado izquierdo
  loose(v, team, LOOSE.jeep, 4, ({ add }) => {
    const p = new T.Shape();
    const [hx, hy, hw] = [0.6, 0.14, 0.03];
    p.moveTo(-hx + hw, -hy);
    p.lineTo(hx - hw, -hy);
    p.quadraticCurveTo(hx, -hy, hx, -hy + hw);
    p.lineTo(hx, hy - hw);
    p.quadraticCurveTo(hx, hy, hx - hw, hy);
    p.lineTo(-hx + hw, hy);
    p.quadraticCurveTo(-hx, hy, -hx, hy - hw);
    p.lineTo(-hx, -hy + hw);
    p.quadraticCurveTo(-hx, -hy, -hx + hw, -hy);
    for (let i = 0; i < 9; i++) for (const y of [-0.066, 0.066]) {
      const o = new T.Path();
      o.absarc(-0.51 + i * 0.1275, y, 0.036, 0, Math.PI * 2, true);
      p.holes.push(o);
    }
    const g = new T.ExtrudeGeometry(p, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 7 });
    g.rotateY(rad);
    add(g, steel, LOOSE.jeep[4].at);
  }, 'metal');
  // Red enrollada sobre la jaula y bolso en el piso de la caja
  loose(v, team, LOOSE.jeep, 5, ({ add }) => bedroll(add, [team ? 0x85754f : 0x4b5238, team ? 0x6a5c40 : 0x363c2a, black, steel], [-0.54, 2.065, 0.87], [0.54, 2.07, 0.87], 0.095, [0.2, 0.8], 16), 'canvas');
  loose(v, team, LOOSE.jeep, 6, ({ add }) => {
    const [x, y, z] = LOOSE.jeep[6].at;
    pack(add, team ? 0x7d6a48 : 0x4a4d38, [x, y, z], [0.36, 0.24, 0.5], null, 1, 18, 0.5);
    pack(add, team ? 0x6d5c3d : 0x3e4130, [x, y - 0.01, z - 0.27], [0.22, 0.15, 0.08], null, 2, 12, 0.45);
  }, 'canvas');
  for (const s of [-1, 1])
    for (const z of [-1.4, 1.4]) {
      const w = wheel(team);
      w.position.set(0.878 * s, 0.43, z);
      w.name = 'wheel';
      v.add(w);
    }
  for (const z of [2.2, -2.2]) {
    const tag = label(team ? 'V2 • 174' : 'V1 • 172');
    tag.scale.set(0.36, 0.075, 1);
    tag.position.set(z > 0 ? 0 : 0.36, z > 0 ? 0.62 : 0.6, z > 0 ? 2.256 : -2.324);
    if (z < 0) tag.rotation.y = Math.PI;
    v.add(tag);
  }
  // Vidrios del parabrisas: malla aparte, transparente.
  const glass = new T.Mesh(
    new T.BoxGeometry(0.79, 0.5, 0.008),
    new T.MeshStandardMaterial({ color: 0x9fb4b9, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false }),
  );
  for (const s of [-1, 1]) {
    const pane = glass.clone();
    pane.position.set(s * 0.43, 1.4925, -0.7);
    pane.rotation.x = 0.06;
    pane.name = 'glass';
    v.add(pane);
  }
  ring(black, [0, 0, 0], 0.177, 0.019);
  for (let i = 0; i < 3; i++)
    rod(dark, [0, 0, 0], [0.17 * Math.sin(i * 2.094), -0.17 * Math.cos(i * 2.094), 0], 0.018);
  rod(black, [0, 0, -0.028], [0, 0, 0.025], 0.054);
  let helm = end('rubber');
  helm.name = 'helm';
  helm.position.set(-0.46, 1.265, -0.296);
  v.add(helm);
  // El molde queda guardado aparte: cada 4×4 del juego es una copia limpia.
  cache[team] = v;
  return v.clone();
}
export function tilt(v, half = 1.4) {
  let { x, z, yaw } = v,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    Math.atan((height(x - s * half, z - c * half) - height(x + s * half, z + c * half)) / (half * 2)),
    Math.atan((height(x + c, z - s) - height(x - c, z + s)) / 2),
  ];
}
// Suspensión independiente: cada rueda sube o baja lo que haga falta para tocar el piso que tiene
// justo abajo, hasta el tope del recorrido.
const sole = new T.Vector3();
export function footing(obj, wheels, travel) {
  obj.updateMatrix();
  for (const w of wheels) {
    const home = (w.userData.home ??= w.position.y);
    sole.set(w.position.x, 0, w.position.z).applyMatrix4(obj.matrix);
    w.position.y = home + T.MathUtils.clamp(height(sole.x, sole.z) - sole.y, -travel, travel);
  }
}
export function updateJeep(obj, v, dt, steer = 0) {
  obj.visible = true;
  char(obj, v.hp <= 0);
  let [pitch, roll] = tilt(v),
    u = obj.userData;
  // Suspensión: la carrocería sigue al terreno con algo de retardo, se hunde al acelerar o
  // frenar y se inclina hacia afuera en las curvas.
  const speed = v.speed || 0,
    accel = u.speed === undefined || dt <= 0 ? 0 : (speed - u.speed) / dt;
  u.speed = speed;
  const lean = T.MathUtils.clamp(steer * speed * speed * 0.00042, -0.07, 0.07);
  const squat = T.MathUtils.clamp(accel * 0.0045, -0.05, 0.05);
  if (u.pitch === undefined) Object.assign(u, { pitch, roll, y: v.y });
  const k = 1 - Math.exp(-dt * 7);
  u.pitch += (pitch + squat - u.pitch) * k;
  u.roll += (roll + lean - u.roll) * k;
  u.y += (v.y - u.y) * (1 - Math.exp(-dt * 16));
  obj.position.set(v.x, u.y + 0.018 - (v.hp <= 0 ? 0.22 : 0), v.z);
  obj.rotation.set(u.pitch, v.yaw, u.roll + (v.hp <= 0 ? 0.05 : 0), 'YXZ');
  if (v.hp > 0) footing(obj, (u.wheels ??= obj.children.filter((m) => m.name === 'wheel')), 0.13);
  for (let m of obj.children) {
    if (m.name === 'wheel') {
      m.rotation.order = 'YXZ';
      // Con el freno de mano las traseras (z positivo) quedan trabadas y patinan.
      if (!(v.hand && m.position.z > 0)) m.rotation.x -= (speed * dt) / 0.46;
      // Las ruedas delanteras (z negativo) doblan con el volante.
      if (m.position.z < 0) m.rotation.y = -steer * 0.5;
    }
    if (m.name === 'helm')
      m.rotation.set(-0.39, 0, T.MathUtils.lerp(m.rotation.z, -steer * 1.9, 1 - Math.exp(-dt * 14)));
  }
  if (driverRig && driverRig.parent === obj) poseHands(obj.getObjectByName('helm'));
}

// Abolladuras: hunde y arruga la carrocería en la zona del golpe y deja el metal raspado.
// dents = [frente, cola, izquierda, derecha], de 0 a 1.
const scratch = new T.Color(0x2e2c27),
  bare = new T.Color(0x8d8c84);
export function deformJeep(obj, dents) {
  if (!obj || !dents) return;
  const key = dents.map((d) => Math.round(d * 24)).join(',');
  if (obj.userData.dentKey === key) return;
  obj.userData.dentKey = key;
  // La carrocería, las puertas y las piezas chicas se hunden juntas.
  obj.traverse((m) => m.userData.dents && dent(m, dents));
  obj.userData.detailNow = -1;
}
function dent(body, dents) {
  if (body?.userData.fullGeo) body.geometry = body.userData.fullGeo;
  if (!body?.geometry?.attributes?.position || !body?.geometry?.attributes?.color) return;
  // Sano: se dibuja la pieza original, compartida, con sus normales exactas.
  if (!dents.some((d) => d > 0.004)) {
    if (body.userData.whole) (body.geometry = body.userData.fullGeo = body.userData.whole);
    return;
  }
  if (body.userData.bent) body.geometry = body.userData.bent;
  if (!body.userData.base) {
    // Cada vehículo necesita su propia copia para deformarse por separado. Las normales del modelo
    // vienen comprimidas en bytes: recalcularlas ahí adentro daba cero y la chapa salía blanca.
    body.userData.whole = body.geometry;
    body.geometry = body.userData.bent = body.geometry.clone();
    body.geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(body.geometry.attributes.position.count * 3), 3));
    body.userData.base = {
      pos: Float32Array.from(body.geometry.attributes.position.array),
      col: Float32Array.from(body.geometry.attributes.color.array),
    };
  }
  const P = body.geometry.attributes.position,
    C = body.geometry.attributes.color,
    { pos, col } = body.userData.base,
    c = new T.Color();
  const [front, rear, left, right] = dents;
  const sat = (x) => Math.max(0, Math.min(1, x));
  for (let i = 0; i < P.count; i++) {
    let x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    // Ruido fijo por posición: arrugas irregulares, no un hundimiento liso.
    const n = Math.sin(x * 23.1 + y * 17.3) * Math.cos(z * 19.7 - y * 11.2),
      n2 = Math.sin(x * 7.3 - z * 5.1 + y * 9.7);
    const tf = sat((-z - 1.15) / 1.05) ** 1.4 * front,
      tr = sat((z - 1.35) / 0.85) ** 1.4 * rear,
      tl = sat((-x - 0.62) / 0.38) * left * (0.55 + 0.45 * Math.sin(z * 2.3 + 1)),
      tg = sat((x - 0.62) / 0.38) * right * (0.55 + 0.45 * Math.sin(z * 2.1 - 0.7));
    // Frente y cola se acortan; la chapa se pliega en acordeón y el capó se levanta en pico.
    const fold = Math.sin(z * 14 + x * 3) * 0.5 + 0.5;
    z += 0.72 * tf - 0.6 * tr;
    y += (n * 0.08 + n2 * 0.04) * (tf + tr) + 0.16 * tf * fold * sat((y - 0.85) / 0.5) - 0.06 * tr * sat((y - 0.9) / 0.5);
    // Costados: cuenco hundido con arrugas.
    x += 0.34 * tl - 0.34 * tg;
    y += n * 0.05 * (tl + tg);
    x *= 1 - 0.08 * (tf + tr);
    P.setXYZ(i, x, y, z);
    // Raspones: chapa clara donde se pelo la pintura y pliegues oscuros.
    const wear = Math.min(1, tf + tr + tl + tg);
    c.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
    if (n2 > 0.35) c.lerp(bare, 0.7 * wear);
    else if (n < -0.3) c.lerp(scratch, 0.8 * wear);
    else c.lerp(scratch, 0.3 * wear);
    C.setXYZ(i, c.r, c.g, c.b);
  }
  P.needsUpdate = C.needsUpdate = true;
  body.geometry.computeVertexNormals();
  // Puntos sueltos o triángulos aplastados: conservan la normal del modelo.
  const N = body.geometry.attributes.normal,
    was = body.userData.whole.attributes.normal;
  for (let i = 0; i < N.count; i++) if (!(N.getX(i) ** 2 + N.getY(i) ** 2 + N.getZ(i) ** 2 > 0.25)) N.setXYZ(i, was.getX(i), was.getY(i), was.getZ(i));
  reshaped(body);
}

// Restos quemados: oscurece el material de cada pieza (sin tocar los colores de las abolladuras),
// esconde los vidrios y apoya el casco sobre las llantas reventadas.
export function char(obj, on) {
  if (!!obj.userData.burnt === on) return;
  obj.userData.burnt = on;
  obj.traverse((m) => {
    if (!m.isMesh) return;
    if (m.name === 'glass') {
      m.visible = !on;
      return;
    }
    if (!m.material?.color) return;
    if (!m.userData.ownMat) {
      const from = m.material;
      m.material = from.clone();
      // clone() no copia el camuflaje, que vive en el sombreador.
      m.material.onBeforeCompile = from.onBeforeCompile;
      m.material.customProgramCacheKey = from.customProgramCacheKey;
      m.userData.ownMat = true;
      m.userData.tint = m.material.color.getHex();
    }
    m.material.color.setHex(on ? 0x2b2723 : m.userData.tint);
    if (on && m.material.roughness !== undefined) m.material.roughness = 1;
  });
}

// De lejos no se dibujan los bulones, costuras y nervios de los vehículos.
export function trimDetail(obj, distance, limit) {
  const fine = (obj.userData.fine ??= (() => {
    const list = [];
    obj.traverse((m) => m.name === 'detail' && list.push(m));
    return list;
  })());
  for (const m of fine) m.visible = distance < limit;
}
