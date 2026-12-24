// Calcula cómo agarra cada mano cada arma: apoya la palma, cierra dedo por dedo hasta tocar la forma real del
// arma y busca dónde descansa el pulgar.   node --import ./test-server/binarios.mjs herramientas/manos/agarres.mjs
// Todo se resuelve como mano derecha: para la izquierda se espeja el arma en X.
import * as T from 'three';
import { writeFileSync } from 'node:fs';
import { rifle } from '../../src/rifle.js';
import { blenderModel } from '../../src/modelos.js';
import { equip } from '../../src/variants.js';
import { isShort } from '../../src/shared.js';
import { FINGERS, axes, solve, OPEN } from '../../src/huesos.js';
const V = (...a) => new T.Vector3(...a);
const STEP = 1.6;
class Cloud {
  constructor() { this.g = new Map(); this.n = 0; }
  key(x, y, z) { return Math.floor(x / 6) + ',' + Math.floor(y / 6) + ',' + Math.floor(z / 6); }
  add(p) { const k = this.key(p.x, p.y, p.z); let a = this.g.get(k); if (!a) this.g.set(k, (a = [])); a.push(p.x, p.y, p.z); this.n++; }
  tri(a, b, c, box) {
    if (box && (Math.max(a.x, b.x, c.x) < box.min.x || Math.min(a.x, b.x, c.x) > box.max.x || Math.max(a.y, b.y, c.y) < box.min.y || Math.min(a.y, b.y, c.y) > box.max.y || Math.max(a.z, b.z, c.z) < box.min.z || Math.min(a.z, b.z, c.z) > box.max.z)) return;
    const u = b.clone().sub(a), v = c.clone().sub(a), nu = Math.max(1, Math.ceil(u.length() / STEP)), nv = Math.max(1, Math.ceil(v.length() / STEP));
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) if (i / nu + j / nv <= 1.0001) this.add(a.clone().addScaledVector(u, i / nu).addScaledVector(v, j / nv));
  }
  dist(p, max = 26) {
    let best = max * max;
    const R = Math.ceil(max / 6), X = Math.floor(p.x / 6), Y = Math.floor(p.y / 6), Z = Math.floor(p.z / 6);
    for (let r = 0; r <= R; r++) {
      if ((r - 1) * 6 > Math.sqrt(best)) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        const a = this.g.get(X + i + ',' + (Y + j) + ',' + (Z + k));
        if (a) for (let m = 0; m < a.length; m += 3) { const d = (a[m] - p.x) ** 2 + (a[m + 1] - p.y) ** 2 + (a[m + 2] - p.z) ** 2; if (d < best) best = d; }
      }
    }
    return Math.sqrt(best);
  }
}
function gather(root, mirror, box, skip = () => false) {
  const c = new Cloud(), s = mirror ? -1000 : 1000;
  root.updateMatrixWorld(true);
  const walk = (o) => {
    if (!o.visible || o.name === 'flash' || skip(o)) return;
    if (o.isMesh) {
      const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
      const at = (i) => { const v = V().fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); return V(v.x * s, v.y * 1000, v.z * 1000); };
      for (let i = 0; i < n; i += 3) c.tri(at(i), at(i + 1), at(i + 2), box);
    }
    o.children.forEach(walk);
  };
  walk(root);
  return c;
}
const box = (a, b) => ({ min: V(...a), max: V(...b) });
// Puntos de la palma (superficie) que tienen que apoyar.
const PALM = [[-14, -22, -62], [0, -20, -72], [14, -20, -68], [-6, -21, -84], [10, -20, -82], [20, -23, -52], [-18, -25, -44], [22, -19, -72], [4, -17, -60]].map((a) => V(...a));
const basis = (forward, palm) => {
  const z = forward.clone().normalize().negate(), y = palm.clone().addScaledVector(z, -palm.dot(z)).normalize().negate(), x = y.clone().cross(z);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
};
const LIMIT = [88, 104, 72];
const clone = (p) => ({ dedos: p.dedos.map((d) => [...d]), pulgar: [...p.pulgar] });
const world = (root, q, p) => p.clone().applyQuaternion(q).add(root);
function clear(cloud, root, q, segs, slack = 0.93, from = 0) {
  // Holgura mínima del dedo contra el arma (negativa: la atraviesa).
  let m = 99;
  segs.forEach(([a, b, r1, r2], j) => {
    for (let k = j === 0 ? from : 0.12; k <= 1.001; k += 0.176) m = Math.min(m, cloud.dist(world(root, q, a.clone().lerp(b, k))) - (r1 + (r2 - r1) * k) * slack);
  });
  return m;
}
function curl(cloud, root, q, pose, i, start) {
  const d = pose.dedos[i];
  // Para abrazar algo ancho los dedos llegan ya curvados, por afuera.
  [d[1], d[2], d[3]] = start || [2, 6, 4];
  const lock = [false, false, false];
  const hit = (j) => clear(cloud, root, q, [axes(pose)[i][j]], 0.93, 0.35) < 0;
  for (let n = 0; n < 140 && !lock[2]; n++) {
    for (let j = 0; j < 3; j++) {
      if (lock[j]) continue;
      const add = [1.6, 2, 1.1][j], old = d[j + 1];
      d[j + 1] = Math.min(LIMIT[j], old + add);
      const reach = [0, 1, 2].filter((k) => k >= j && hit(k));
      if (reach.length || d[j + 1] >= LIMIT[j]) {
        if (reach.length) d[j + 1] = old;
        // Lo que tocó, y todo lo anterior, queda quieto; las falanges siguientes siguen cerrándose.
        for (let k = 0; k <= Math.min(...(reach.length ? reach : [j])); k++) lock[k] = true;
        if (!reach.length) lock[j] = true;
      }
    }
  }
  return d;
}
function thumb(cloud, root, q, pose, want, others = true, cross = null) {
  let best = 1e9, out = pose.pulgar;
  const rest = axes(pose);
  const near = (segs) => {
    // No atraviesa los otros dedos.
    let m = 99;
    if (others) for (const [a, b, r1, r2] of segs.slice(1)) for (let k = 0; k <= 1; k += 0.25) {
      const p = a.clone().lerp(b, k), r = r1 + (r2 - r1) * k;
      for (let f = 0; f < 4; f++) for (const [c, d, s1, s2] of rest[f]) { const l = d.clone().sub(c), t = Math.max(0, Math.min(1, p.clone().sub(c).dot(l) / l.lengthSq())); m = Math.min(m, p.distanceTo(c.clone().addScaledVector(l, t)) - (r + s1 + (s2 - s1) * t) * 0.94); }
    }
    return m;
  };
  const test = (a) => {
    const segs = axes({ ...pose, pulgar: a })[4], m = clear(cloud, root, q, segs, 0.92, 0.45), t = near(segs),
      tip = world(root, q, segs[2][1]), dir = segs[2][1].clone().sub(segs[1][0]).normalize().applyQuaternion(q), gap = Math.max(0, cloud.dist(tip) - segs[2][3]);
    return (m < 0 ? 40 - m * 30 : 0) + (t < 0 ? 40 - t * 30 : 0) + gap * 1.1 + (want ? (1 - dir.dot(want)) * 34 : 0) + (Math.abs(a[1]) + Math.abs(a[2]) * 0.8) * 0.12 + Math.abs(a[3] - 18) * 0.05 + Math.abs(a[4] - 18) * 0.07 + Math.max(0, -a[0]) * 0.2 +
      // Tiene que quedar del otro lado del mango.
      (cross === null ? 0 : Math.max(0, tip.x - cross) * 1.6);
  };
  for (let f = -20; f <= 80; f += 10) for (let a = -36; a <= 36; a += 12) for (let g = -30; g <= 30; g += 15) for (let m = 0; m <= 56; m += 14) for (let d = 0; d <= 60; d += 20) { const s = test([f, a, g, m, d]); if (s < best) (best = s), (out = [f, a, g, m, d]); }
  for (let h = 6; h > 0.7; h *= 0.6) for (let k = 0; k < 5; k++) for (const e of [h, -h]) { const c = [...out]; c[k] += e; if (c[0] > 84 || c[3] > 60 || c[4] > 70 || c[3] < -4 || c[4] < -6) continue; const s = test(c); if (s < best) (best = s), (out = c); }
  pose.pulgar = out;
  return best;
}
// Desliza la mano por `dir` desde lejos hasta que la palma apoya.
function press(cloud, root, q, dir, far = 40, depth = 1.5) {
  const r = root.clone().addScaledVector(dir, -far);
  for (let k = 0; k < far * 2.4; k += 0.5) {
    const at = r.clone().addScaledVector(dir, k);
    if (PALM.some((p) => cloud.dist(world(at, q, p), 6) < depth)) return at;
  }
  return root.clone();
}
function grip({ cloud, root, q, dir, want, skip = [], start = null, depth, others, cross }) {
  const pose = clone(OPEN);
  const at = dir ? press(cloud, root, q, dir, 40, depth) : root.clone();
  for (let i = 0; i < 4; i++) if (!skip.includes(i)) curl(cloud, at, q, pose, i, start);
  // Los vecinos acompañan: un dedo no queda mucho más abierto que el de al lado.
  thumb(cloud, at, q, pose, want, others, cross);
  return { root: at, q, pose };
}
// El índice busca el gatillo con la yema, sin atravesar el guardamonte.
function point(cloud, root, q, pose, target) {
  let best = 1e9, out = pose.dedos[0];
  const test = (d) => {
    const s = axes({ ...pose, dedos: [d, ...pose.dedos.slice(1)] })[0], tip = world(root, q, s[2][0].clone().lerp(s[2][1], 0.62)), m = clear(cloud, root, q, s.slice(0, 2), 0.8, 0.3);
    return tip.distanceTo(target) * 1 + (m < 0 ? 6 - m * 4 : 0) + Math.abs(d[0]) * 0.12 + Math.max(0, d[3] - 40) * 0.2;
  };
  for (let a = -14; a <= 14; a += 7) for (let m = -10; m <= 70; m += 8) for (let p = 5; p <= 95; p += 10) for (let d = 5; d <= 55; d += 12) { const s = test([a, m, p, d]); if (s < best) (best = s), (out = [a, m, p, d]); }
  for (let h = 5; h > 0.5; h *= 0.6) for (let k = 0; k < 4; k++) for (const e of [h, -h]) { const c = [...out]; c[k] += e; const s = test(c); if (s < best) (best = s), (out = c); }
  pose.dedos[0] = out;
  return best;
}
const gun = process.argv[2] === 'comunes' ? null : rifle(true);
const TABLE = {};
const r1 = (x) => Math.round(x * 10) / 10, r4 = (x) => Math.round(x * 1e4) / 1e4;
const pack = ({ root, q, pose }) => [root.toArray().map(r1), q.toArray().map(r4), pose.dedos.flat().map(Math.round), pose.pulgar.map(Math.round)];
// Mano ya puesta, como nube, para que la otra se cierre encima.
function solid(cloud, g, mirror) {
  for (const f of axes(g.pose)) for (const [a, b, r, s] of f) for (let k = 0; k <= 1; k += 0.08) for (let t = 0; t < 14; t++) {
    const d = b.clone().sub(a).normalize(), u = V(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u), an = (t / 14) * 6.283;
    const p = a.clone().lerp(b, k).addScaledVector(u, Math.cos(an) * (r + (s - r) * k)).addScaledVector(v, Math.sin(an) * (r + (s - r) * k)).applyQuaternion(g.q).add(g.root);
    if (mirror) p.x *= -1;
    cloud.add(p);
  }
}
function section(cloud, z, half = 4) {
  // Contorno del guardamanos en ese corte.
  const b = box([1e9, 1e9, 0], [-1e9, -1e9, 0]);
  for (const a of cloud.g.values()) for (let m = 0; m < a.length; m += 3) if (Math.abs(a[m + 2] - z) < half) { b.min.x = Math.min(b.min.x, a[m]); b.max.x = Math.max(b.max.x, a[m]); b.min.y = Math.min(b.min.y, a[m + 1]); b.max.y = Math.max(b.max.y, a[m + 1]); }
  return b;
}
// ---------- Posturas ----------
const LEAN = 0.254; // las empuñaduras se inclinan unos 14,5°
function rightGrip(slot, pistol) {
  const c = gather(gun, false, box([-120, -190, -260], [130, 170, 130])),
    // La mano queda por detrás y a la derecha del mango: nudillos afuera, muñeca apenas más baja.
    phi = pistol ? 0.4 : 0.42, pitch = LEAN - (pistol ? 0.06 : 0.13),
    f = V(Math.sin(phi), -Math.sin(pitch) * Math.cos(phi), -Math.cos(phi) * Math.cos(pitch)).normalize(),
    n = V(-Math.cos(phi), 0, -Math.sin(phi)),
    q = basis(f, n);
  // El dedo medio va pegado bajo el guardamonte; el mango cruza la palma por el pliegue de los dedos.
  const y0 = pistol ? -13 : [7, 8].includes(slot) ? -17 : -9, zc = pistol ? 24 : 19,
    center = V(0, y0, zc - y0 * 0.26), h = V(-9, -34, pistol ? -72 : -77),
    root = center.clone().sub(h.applyQuaternion(q));
  const g = grip({ cloud: c, root, q, dir: n, skip: [0], want: (pistol ? V(-0.02, 0.12, -0.99) : V(0.1, -0.38, -0.92)).normalize(), depth: 1.6, cross: -20 });
  // Contra el lomo del mango: la membrana del pulgar toca atrás.
  const e = point(c, g.root, q, g.pose, V(-2, pistol ? 14 : 13, pistol ? -13 : -17));
  g.error = e;
  return g;
}
function railGrip(slot) {
  const c = gather(gun, true, box([-90, -40, -460], [90, 190, -160])),
    s = section(c, -307, 5),
    f = V(-0.72, 0.2, -0.66).normalize(), n = V(-0.5, 0.87, 0), q = basis(f, n),
    center = V(0, 72, -300), h = V(-4, -46, -98),
    root = center.sub(h.applyQuaternion(q));
  return grip({ cloud: c, root, q, dir: n, want: V(-0.02, 0.22, -0.98).normalize(), depth: 1.5, start: [-16, 34, 20] });
}
function supportGrip(slot, right) {
  const c = gather(gun, true, box([-130, -190, -260], [130, 170, 130]));
  solid(c, right, true);
  const f = V(-0.6, -0.3, -0.74).normalize(), n = V(-0.8, 0.05, 0.6), q = basis(f, n),
    root = V(6, -24, -4).sub(V(2, -26, -78).applyQuaternion(q));
  return grip({ cloud: c, root, q, dir: n, want: V(0.02, 0.05, -1).normalize(), depth: 1 });
}
const shape = (geo, m) => { const o = new T.Mesh(geo); if (m) o.applyMatrix4(m); const r = new T.Group(); r.add(o); return gather(r, false, null); };
// Formas sueltas: cargador, empuñadura vertical, mango del cuchillo.
function fist(cloud, { phi = 0.1, pitch = 0, at = V(0, 0, 0), h = V(0, -30, -68), want = V(-0.1, -0.2, -0.97) }) {
  const f = V(Math.sin(phi), -Math.sin(pitch), -Math.cos(phi) * Math.cos(pitch)).normalize(), n = V(-Math.cos(phi), 0, -Math.sin(phi)), q = basis(f, n);
  return grip({ cloud, root: at.clone().sub(h.clone().applyQuaternion(q)), q, dir: n, want: want.normalize(), depth: 1.2 });
}
const SLOTS = process.argv[2] === 'comunes' ? [] : process.argv[2] ? process.argv[2].split(',').map(Number) : [0, 1, 2, 3, 4, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17];
for (const slot of SLOTS) {
  gun.userData.kit = 0;
  equip(gun, slot);
  if (process.env.SOLO === 'riel') { TABLE[slot] = { i: pack(railGrip(slot)) }; continue; }
  const pistol = isShort(slot), R = rightGrip(slot, pistol), L = pistol ? supportGrip(slot, R) : railGrip(slot);
  TABLE[slot] = { d: pack(R), i: pack(L) };
  console.log('arma', slot, 'gatillo a', r1(R.error), 'mm');
}
function nade() {
  const m = blenderModel('nade', false), g = new T.Group();
  g.add(m.body.clone(), m.lever.clone());
  g.position.set(-0.018, 0.014, -0.004);
  return gather(g, false, null);
}
const COMMON = {
  // El cargador queda a la derecha del origen de la mano izquierda (espejado: x negativa).
  cargador: pack(fist(shape(new T.BoxGeometry(0.026, 0.16, 0.062), new T.Matrix4().makeTranslation(-0.018, 0, 0.006)), { phi: 0.05, at: V(-14, 0, 6), h: V(0, -30, -76) })),
  vertical: pack(fist(shape(new T.CylinderGeometry(0.0165, 0.0165, 0.14, 20), new T.Matrix4().makeTranslation(0, -0.01, 0)), { phi: 0.3, h: V(0, -29, -70), want: V(-0.1, 0.5, -0.85) })),
  // La granada de verdad, con la palanca del lado de la palma: así queda apretada hasta soltarla.
  granada: pack(fist(nade(), { phi: 0.42, pitch: -0.05, at: V(-16, 13, -4), h: V(-4, -36, -72), want: V(-0.55, 0.35, -0.75) })),
  cuchillo: pack(fist(shape(new T.CylinderGeometry(0.0145, 0.0135, 0.15, 18)), { phi: 0.12, h: V(0, -28, -70), want: V(-0.3, -0.35, -0.9) })),
  // Aro del volante (X para afuera del aro, Y a lo largo hacia arriba, Z hacia el que maneja): pulgar apoyado sobre el aro.
  volante: pack(fist(shape(new T.TorusGeometry(0.177, 0.0185, 18, 160), new T.Matrix4().makeTranslation(-0.177, 0, 0)), { phi: 0.38, pitch: 0.12, h: V(0, -31, -74), want: V(-0.35, 0.8, -0.45) })),
  // Puño del manubrio, con el pulgar en el acelerador.
  manubrio: pack(fist(shape(new T.CylinderGeometry(0.0225, 0.0225, 0.16, 24)), { phi: 0.3, h: V(0, -30, -72), want: V(-0.5, 0.35, -0.75) })),
};
// Suelta: palma hacia arriba, dedos a medio cerrar (la que viaja, sostiene o empuja).
{
  const q = basis(V(-0.72, 0.2, -0.66).normalize(), V(-0.5, 0.87, 0)), h = V(-4, -46, -74);
  const root = V(0, 44, 7).sub(h.applyQuaternion(q));
  COMMON.suelta = pack({ root, q, pose: { dedos: [[2, 26, 34, 20], [0, 30, 38, 22], [0, 34, 42, 24], [-2, 38, 46, 26]], pulgar: [2, 0, 0, 12, 14] } });
}
if (!process.argv[2])
  writeFileSync(new URL('../../src/agarres.js', import.meta.url), '// Generado por herramientas/manos/agarres.mjs: cómo agarra cada mano cada arma. No se edita a mano.\n// [muñeca en mm, giro, dedos (abrir, nudillo, medio, punta) ×4, pulgar]. d: derecha. i: izquierda, espejada en X.\nexport const ARMAS = ' + JSON.stringify(TABLE).replace(/"(\w+)":/g, '$1:').replaceAll('},', '},\n  ') + ';\nexport const COMUNES = ' + JSON.stringify(COMMON).replace(/"(\w+)":/g, '$1:').replaceAll(']],', ']],\n  ') + ';\n');
else console.log(JSON.stringify(process.argv[2] === 'comunes' ? COMMON : TABLE));
