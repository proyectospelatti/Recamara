// Modela la mano enguantada como un volumen (huesos con carne, palma, nudilleras, puño) y la convierte en malla.
//   node herramientas/manos/armar.mjs   →   src/manos.bin
import * as T from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { writeFileSync } from 'node:fs';
import { FINGERS, REST, solve, axes, chainOf } from '../../src/huesos.js';
const V = (...a) => new T.Vector3(...a);
const { P, Q } = solve(REST),
  AX = axes(REST);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  step = (a, b, x) => ((x = clamp((x - a) / (b - a))), x * x * (3 - 2 * x));
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * h * k * (1 / 6);
};
// Cono de puntas redondas.
function cone(p, a, b, r1, r2) {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const px = p.x - a.x, py = p.y - a.y, pz = p.z - a.z, y = px * bx + py * by + pz * bz, z = y - l2;
  const qx = px * l2 - bx * y, qy = py * l2 - by * y, qz = pz * l2 - bz * y, x2 = qx * qx + qy * qy + qz * qz, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
const ell = (p, c, r, q) => {
  const v = _e.subVectors(p, c);
  if (q) v.applyQuaternion(q);
  const k0 = Math.hypot(v.x / r.x, v.y / r.y, v.z / r.z),
    k1 = Math.hypot(v.x / (r.x * r.x), v.y / (r.y * r.y), v.z / (r.z * r.z));
  return k1 < 1e-9 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1;
};
const _e = V(), _l = V(), _m = V();
const inv = Q.map((q) => q.clone().invert());
const at = (b, x, y, z) => V(x, y, z).applyQuaternion(Q[b]).add(P[b]);
// Puño del guante: elíptico, apenas más ancho al final, con la banda de ajuste en relieve.
const CUFF_END = 47;
function cuff(p) {
  const t = clamp((p.z + 14) / (CUFF_END + 14)),
    rx = mix(27, 36.5, step(0, 1, t)) + 0.5 * Math.sin(p.z * 0.75) * step(26, 34, p.z),
    ry = mix(19, 32.5, step(0, 1, t)) + 0.5 * Math.sin(p.z * 0.75) * step(26, 34, p.z),
    k = Math.hypot(p.x / rx, (p.y + 1) / ry),
    d = (k - 1) * Math.min(rx, ry) * (k > 0.2 ? Math.hypot(p.x, p.y + 1) / Math.max(1e-6, k * Math.min(rx, ry)) * 0.85 : 1);
  return Math.max(d, p.z - CUFF_END, -14 - p.z);
}
function strap(p) {
  const t = clamp((p.z + 14) / (CUFF_END + 14)),
    rx = mix(27, 36.5, step(0, 1, t)) + 2.3,
    ry = mix(19, 32.5, step(0, 1, t)) + 2.3,
    k = Math.hypot(p.x / rx, (p.y + 1) / ry);
  return Math.max((k - 1) * ry, Math.abs(p.z - 12) - 9.5);
}
const META = [V(-15, -1, -6), V(-5, 1, -4), V(6, 0, -4), V(15, -3, -6)];
function palm(p) {
  let d = 1e9;
  FINGERS.forEach((f, i) => (d = smin(d, cone(p, META[i], P[1 + i * 3], 15.5, f.r[0] + 1.2), 9)));
  d = smin(d, ell(p, V(-17, -13, -40), V(17, 13.5, 30)), 12); // base del pulgar
  d = smin(d, ell(p, V(21, -11, -40), V(14, 13, 32)), 12); // borde del meñique
  d = smin(d, cone(p, V(-16, -7, -84), V(20, -9, -76), 9.5, 9), 8); // almohadilla bajo los dedos
  return d;
}
function digit(i, p) {
  let d = 1e9;
  for (const [a, b, r1, r2] of AX[i]) d = smin(d, cone(p, a, b, r1, r2), 3);
  return d;
}
// Relieves del guante: nudilleras de goma y placas sobre las falanges.
const GUARD = FINGERS.map((f, i) => ({ c: at(1 + i * 3, 0, f.r[0] - 1.6, 2), q: inv[1 + i * 3], r: V(10.2, 5, 13) }));
const PLATES = [];
FINGERS.forEach((f, i) => {
  PLATES.push({ c: at(1 + i * 3, 0, f.r[1] - 1.6, -f.len[0] * 0.56), q: inv[1 + i * 3], r: V(6.6, 3.6, 10.5) });
  PLATES.push({ c: at(2 + i * 3, 0, f.r[2] - 1.2, -f.len[1] * 0.5), q: inv[2 + i * 3], r: V(6, 3.2, 7.5) });
});
PLATES.push({ c: at(14, 0, 11, -17), q: inv[14], r: V(7, 3.6, 10) });
const guard = (p) => GUARD.reduce((d, g) => smin(d, ell(p, g.c, g.r, g.q), 7), 1e9),
  plates = (p) => PLATES.reduce((d, g) => Math.min(d, ell(p, g.c, g.r, g.q)), 1e9);
function field(p) {
  const h = smin(palm(p), cuff(p), 9);
  let d = 1e9;
  // Cada dedo nace de la palma con carne, pero no se funde con el de al lado.
  for (let i = 0; i < 4; i++) d = Math.min(d, smin(h, digit(i, p), 7));
  d = smin(d, Math.max(digit(4, p), -1e9), 11);
  // La membrana entre el pulgar y el índice.
  d = smin(d, cone(p, V(-26, -4, -52), V(-30, -3, -70), 9, 6), 12);
  // Pliegues del cuero en las articulaciones.
  for (let i = 0; i < 5; i++)
    for (let j = 1; j < 3; j++) {
      const b = 1 + i * 3 + j;
      _l.subVectors(p, P[b]).applyQuaternion(inv[b]);
      if (Math.abs(_l.z) < 8 && _l.lengthSq() < 260) d += 0.42 * Math.cos(_l.z * 1.55) * (1 - Math.abs(_l.z) / 8);
    }
  d = Math.min(d, strap(p));
  return smin(d, Math.min(guard(p), plates(p)), 1.4);
}
// ---------- Volumen → malla (surface nets) ----------
const H = 1.9,
  LO = V(-86, -84, -168),
  HI = V(56, 46, CUFF_END + 5),
  nx = Math.ceil((HI.x - LO.x) / H),
  ny = Math.ceil((HI.y - LO.y) / H),
  nz = Math.ceil((HI.z - LO.z) / H),
  F = new Float32Array(nx * ny * nz),
  ix = (i, j, k) => i + nx * (j + ny * k);
const q = V();
for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[ix(i, j, k)] = field(q.set(LO.x + i * H, LO.y + j * H, LO.z + k * H));
const cell = new Int32Array(nx * ny * nz).fill(-1),
  pos = [],
  tri = [];
const C = [];
for (let c = 0; c < 8; c++) C.push([c & 1, (c >> 1) & 1, c >> 2]);
const ED = [];
for (let a = 0; a < 8; a++) for (const s of [1, 2, 4]) if (!(a & s)) ED.push([a, a | s]);
for (let k = 0; k < nz - 1; k++)
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of ED) {
        const fa = F[ix(i + C[a][0], j + C[a][1], k + C[a][2])], fb = F[ix(i + C[b][0], j + C[b][1], k + C[b][2])];
        if (fa < 0 === fb < 0) continue;
        const t = fa / (fa - fb);
        x += C[a][0] + t * (C[b][0] - C[a][0]); y += C[a][1] + t * (C[b][1] - C[a][1]); z += C[a][2] + t * (C[b][2] - C[a][2]);
        n++;
      }
      if (n) (cell[ix(i, j, k)] = pos.length / 3), pos.push(LO.x + (i + x / n) * H, LO.y + (j + y / n) * H, LO.z + (k + z / n) * H);
    }
for (let k = 1; k < nz - 1; k++)
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const f = F[ix(i, j, k)] < 0;
      const quad = (a, b, c, d, flip) => (flip ? tri.push(a, c, b, a, d, c) : tri.push(a, b, c, a, c, d));
      if (f !== F[ix(i + 1, j, k)] < 0) quad(cell[ix(i, j - 1, k - 1)], cell[ix(i, j, k - 1)], cell[ix(i, j, k)], cell[ix(i, j - 1, k)], !f);
      if (f !== F[ix(i, j + 1, k)] < 0) quad(cell[ix(i - 1, j, k - 1)], cell[ix(i - 1, j, k)], cell[ix(i, j, k)], cell[ix(i, j, k - 1)], !f);
      if (f !== F[ix(i, j, k + 1)] < 0) quad(cell[ix(i - 1, j - 1, k)], cell[ix(i, j - 1, k)], cell[ix(i, j, k)], cell[ix(i - 1, j, k)], !f);
    }
const grad = (p, h = 0.7) => V(field(V(p.x + h, p.y, p.z)) - field(V(p.x - h, p.y, p.z)), field(V(p.x, p.y + h, p.z)) - field(V(p.x, p.y - h, p.z)), field(V(p.x, p.y, p.z + h)) - field(V(p.x, p.y, p.z - h))).normalize();
// Pegar los vértices a la superficie exacta.
for (let i = 0; i < pos.length; i += 3) {
  const p = V(pos[i], pos[i + 1], pos[i + 2]);
  for (let k = 0; k < 2; k++) p.addScaledVector(grad(p), -clamp(field(p), -1.2, 1.2));
  if (p.z < CUFF_END - 1) (pos[i] = p.x), (pos[i + 1] = p.y), (pos[i + 2] = p.z);
}
console.log('volumen', nx, ny, nz, 'vértices', pos.length / 3, 'triángulos', tri.length / 3);
// ---------- Color, hueso y sombra propia de cada vértice ----------
const TELA = 0x83765a, CUERO = 0x3f392d, GOMA = 0x22231f, PLACA = 0x2c2d28, PUNO = 0x6d6449;
function dress(p, n) {
  // Dedo más cercano y tramo.
  let best = 1e9, finger = -1;
  for (let i = 0; i < 5; i++) { const d = digit(i, p); if (d < best) (best = d), (finger = i); }
  const inPalm = Math.min(palm(p), cuff(p));
  let c;
  const g = guard(p), pl = plates(p), st = strap(p), here = 0.8;
  const b = 1 + finger * 3;
  let dorsal = n.y;
  if (best < inPalm + 2) {
    let bone = b, s = 1e9;
    AX[finger].forEach(([a, e2, r1, r2], j) => { const d = cone(p, a, e2, r1, r2); if (d < s) (s = d), (bone = b + j); });
    dorsal = _l.copy(n).applyQuaternion(inv[bone]).y;
  }
  if (st < here && st < g) c = Math.abs(p.z - 12) > 7.6 ? CUERO : GOMA;
  else if (g < here) c = GOMA;
  else if (pl < here) c = PLACA;
  else if (p.z > 26) c = Math.abs(p.z - 40) < 1.6 ? CUERO : PUNO;
  else {
    // Punta reforzada, palma de cuero y tela en el dorso.
    const tip = finger >= 0 && best < inPalm + 2 && _m.subVectors(p, P[b + 2]).applyQuaternion(inv[b + 2]).z < -chainOf(finger).len[2] * 0.3;
    c = dorsal < -0.12 || tip ? CUERO : TELA;
  }
  const col = new T.Color(c);
  // Costura clara donde se juntan cuero y tela.
  if (c === TELA && dorsal < 0.02 && dorsal > -0.12) col.set(0x9c8d6b);
  let ao = 0;
  for (const [h, w] of [[3, 0.5], [7, 0.3], [13, 0.2]]) ao += w * clamp(field(V(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h)) / h);
  const shade = 0.42 + 0.58 * clamp(ao * 1.08);
  return [col.r * shade, col.g * shade, col.b * shade];
}
function skin(p) {
  // Peso por tramo de cada dedo; cerca del nudillo se reparte con la palma.
  const w = new Float32Array(16);
  let best = 1e9, f = -1;
  const near = [];
  for (let i = 0; i < 5; i++) { const d = digit(i, p); near.push(d); if (d < best) (best = d), (f = i); }
  const b = 1 + f * 3, c = chainOf(f);
  const z0 = _l.subVectors(p, P[b]).applyQuaternion(inv[b]).z,
    z1 = _m.subVectors(p, P[b + 1]).applyQuaternion(inv[b + 1]).z,
    z2 = _l.subVectors(p, P[b + 2]).applyQuaternion(inv[b + 2]).z;
  const out = f === 4 ? step(16, -13, z0) : step(9, -12, z0),
    close = f === 4 ? step(16, 2, best) : step(13, 1, best),
    j1 = step(7, -7, z1),
    j2 = step(6, -6, z2),
    a = out * close;
  w[0] = 1 - a;
  w[b] = a * (1 - j1);
  w[b + 1] = a * j1 * (1 - j2);
  w[b + 2] = a * j1 * j2;
  return w;
}
await MeshoptSimplifier.ready;
const P32 = new Float32Array(pos),
  I32 = new Uint32Array(tri),
  LOOK = new Float32Array(pos.length * 2);
// La simplificación respeta los bordes entre telas y las curvas: el color no se corre.
for (let i = 0; i < pos.length; i += 3) {
  const p = V().fromArray(P32, i), n = p.z > CUFF_END - 1.2 ? V(0, 0, 1) : grad(p);
  LOOK.set([...dress(p, n), n.x, n.y, n.z], i * 2);
}
const levels = [];
for (const [target, err] of [[8200, 0.05], [1100, 0.4]]) {
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(I32, P32, 3, LOOK, 6, target > 2000 ? [2.4, 2.4, 2.4, 0.35, 0.35, 0.35] : [0.7, 0.7, 0.7, 0.2, 0.2, 0.2], null, target * 3, err, []);
  const used = new Map(), verts = [], out = [];
  // Mapa de tela por cara dominante: el dibujo no se estira y la costura no se nota.
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V().fromArray(P32, idx[t + k] * 3));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x) > Math.abs(n.z) ? 0 : Math.abs(n.y) > Math.abs(n.z) ? 1 : 2;
    for (let k = 0; k < 3; k++) {
      const id = idx[t + k], key = id * 3 + ax;
      if (!used.has(key)) {
        const p = V().fromArray(P32, id * 3), nn = p.z > CUFF_END - 1.2 ? V(0, 0, 1) : grad(p);
        const uv = ax === 0 ? [p.z, p.y] : ax === 1 ? [p.x, p.z] : [p.x, p.y];
        const w = [...skin(p)].map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 4), s = w.reduce((x, y) => x + y[0], 0);
        used.set(key, verts.length);
        verts.push({ p, n: nn, c: dress(p, nn), uv: uv.map((v) => v / 60), w: w.map((x) => x[0] / s), b: w.map((x) => x[1]) });
      }
      out.push(used.get(key));
    }
  }
  levels.push({ verts, idx: out });
  console.log('nivel', out.length / 3, 'triángulos', verts.length, 'vértices');
}
// Formato: por nivel, [vértices, índices]; después posiciones (int16, 1/64 mm), normales, color (8 bits, lineal^½), uv, pesos y huesos.
const parts = [new Uint8Array(new Uint32Array(levels.flatMap((l) => [l.verts.length, l.idx.length])).buffer)];
for (const { verts, idx } of levels) {
  const n = verts.length,
    p = new Int16Array(n * 4), u = new Int16Array(n * 2), m = new Int8Array(n * 4), c = new Uint8Array(n * 4), w = new Uint8Array(n * 4), b = new Uint8Array(n * 4);
  verts.forEach((v, i) => {
    p.set([v.p.x * 64, v.p.y * 64, v.p.z * 64].map(Math.round), i * 4);
    u.set(v.uv.map((x) => Math.round(x * 4096)), i * 2);
    m.set([v.n.x * 127, v.n.y * 127, v.n.z * 127].map(Math.round), i * 4);
    c.set(v.c.map((x) => Math.round(Math.sqrt(clamp(x)) * 255)), i * 4);
    const ws = v.w.map((x) => Math.round(x * 255));
    ws[0] += 255 - ws.reduce((x, y) => x + y, 0);
    w.set(ws, i * 4);
    b.set(v.b, i * 4);
  });
  const id = new Uint16Array(idx.length + (idx.length % 2));
  id.set(idx);
  for (const a of [p, u, m, c, w, b, id]) parts.push(new Uint8Array(a.buffer));
}
const bin = Buffer.concat(parts);
writeFileSync(new URL('../../src/manos.bin', import.meta.url), bin);
console.log('manos.bin', Math.round(bin.length / 1024), 'kB');
