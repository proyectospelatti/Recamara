// Adentro de las casas: por dónde se entra, por dónde se camina y desde qué ventana se puede tirar.
// La grilla general de los bots (nav.js) es de 2 m y no pasa por una puerta; acá cada planta baja
// tiene la suya, de 25 cm, hecha con las mismas paredes y muebles con los que choca el soldado. Se
// arma la primera vez que un bot la necesita.
import { objects, solids, doors, panes } from './map.js';
const { abs, min, max, floor, ceil, round, hypot, sign } = Math;
const C = 0.25,
  BODY = 0.41, // radio del soldado y un dedo
  OUT = 1.5, // a qué distancia de la puerta queda el punto de afuera
  EDGE = 2;
const OVER = new Set(['door', 'houseroof', 'slab']);

export const houses = objects
  .filter((o) => o.kind === 'villa' || (o.kind === 'adobe' && (o.variant === 1 || o.variant === 2)))
  .map((o) => ({ x: o.x, z: o.z, w: o.w, d: o.d, y: o.y }));
for (const h of houses) {
  const near = (o) => abs(o.x - h.x) < h.w / 2 + 0.4 && abs(o.z - h.z) < h.d / 2 + 0.4;
  h.doors = doors
    .filter((d) => near(d) && abs(d.y - h.y) < 0.4)
    .map((d) => ({ x: d.x, z: d.z, w: d.w, along: d.along, out: d.out, ox: d.x + (d.along ? 0 : d.out * OUT), oz: d.z + (d.along ? d.out * OUT : 0) }));
}
// Casa en la que está parado este punto (o cuyo umbral está cruzando). y: solo si está en la planta baja.
export function houseAt(x, z, y) {
  for (const h of houses) {
    if (abs(x - h.x) > h.w / 2 + 1.2 || abs(z - h.z) > h.d / 2 + 1.2 || (y !== undefined && abs(y - h.y) > 1.1)) continue;
    if (abs(x - h.x) < h.w / 2 && abs(z - h.z) < h.d / 2) return h;
    if (y !== undefined && h.doors.some((d) => abs(d.along ? x - d.x : z - d.z) < 0.6 && (d.along ? z - d.z : x - d.x) * d.out > 0 && (d.along ? z - d.z : x - d.x) * d.out < 1.05)) return h;
  }
  return null;
}
function build(h) {
  if (h.free) return h;
  const nx = (h.nx = ceil((h.w + 2 * EDGE) / C)),
    nz = (h.nz = ceil((h.d + 2 * EDGE) / C));
  h.x0 = h.x - (nx * C) / 2;
  h.z0 = h.z - (nz * C) / 2;
  h.free = new Uint8Array(nx * nz);
  h.fields = new Map();
  const list = solids.filter((s) => !OVER.has(s.kind) && abs(s.x - h.x) < (h.w + s.w) / 2 + EDGE && abs(s.z - h.z) < (h.d + s.d) / 2 + EDGE && s.y + s.h > h.y + 0.34 && s.y < h.y + 1.78);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = h.x0 + (i + 0.5) * C,
        z = h.z0 + (j + 0.5) * C;
      // Afuera solo cuenta el pasillo que sale de cada puerta.
      if (!(abs(x - h.x) < h.w / 2 && abs(z - h.z) < h.d / 2) && !h.doors.some((d) => abs(d.along ? x - d.x : z - d.z) < 0.4 && (d.along ? z - d.z : x - d.x) * d.out > -0.1 && (d.along ? z - d.z : x - d.x) * d.out < OUT + 0.3)) continue;
      if (list.some((s) => abs(x - s.x) < s.w / 2 + BODY && abs(z - s.z) < s.d / 2 + BODY)) continue;
      h.free[i * nz + j] = 1;
    }
  return h;
}
const cellOf = (h, x, z) => min(h.nx - 1, max(0, floor((x - h.x0) / C))) * h.nz + min(h.nz - 1, max(0, floor((z - h.z0) / C)));
// Celda libre más cercana (el soldado puede estar rozando una pared).
function snap(h, x, z, ok = (c) => h.free[c]) {
  const c = cellOf(h, x, z);
  if (ok(c)) return c;
  const i = floor(c / h.nz),
    j = c % h.nz;
  let best = -1,
    least = 9;
  for (let a = max(0, i - 4); a <= min(h.nx - 1, i + 4); a++)
    for (let b = max(0, j - 4); b <= min(h.nz - 1, j + 4); b++) {
      const q = hypot(a - i, b - j);
      if (q < least && ok(a * h.nz + b)) (least = q), (best = a * h.nz + b);
    }
  return best;
}
// Pasos que faltan desde cada celda hasta un punto de la casa.
function field(h, x, z) {
  build(h);
  const goal = snap(h, x, z);
  if (goal < 0) return null;
  let f = h.fields.get(goal);
  if (f) return f;
  if (h.fields.size > 40) h.fields.clear();
  f = new Uint16Array(h.free.length).fill(65535);
  f[goal] = 0;
  const list = [goal];
  for (let q = 0; q < list.length; q++) {
    const c = list[q],
      j = c % h.nz;
    for (const n of [c - h.nz, c + h.nz, j ? c - 1 : -1, j < h.nz - 1 ? c + 1 : -1]) if (n >= 0 && n < f.length && h.free[n] && f[n] === 65535) (f[n] = f[c] + 1), list.push(n);
  }
  h.fields.set(goal, f);
  return f;
}
const straight = (h, ax, az, bx, bz) => {
  const n = ceil(hypot(bx - ax, bz - az) / 0.12);
  for (let i = 1; i <= n; i++) if (!h.free[cellOf(h, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)]) return false;
  return true;
};
// Próximo punto al que caminar dentro de la casa para llegar a (x, z); null si no se puede.
export function stepIn(h, px, pz, x, z) {
  const f = field(h, x, z);
  if (!f) return null;
  let c = snap(h, px, pz, (q) => h.free[q] && f[q] < 65535);
  if (c < 0) return null;
  const at = (q) => ({ x: h.x0 + (floor(q / h.nz) + 0.5) * C, z: h.z0 + ((q % h.nz) + 0.5) * C });
  if (!f[c]) return { x, z, left: 0 };
  const left = f[c] * C;
  let best = at(c);
  for (let i = 0; i < 26 && f[c]; i++) {
    const j = c % h.nz;
    c = [c - h.nz, c + h.nz, j ? c - 1 : -1, j < h.nz - 1 ? c + 1 : -1].reduce((a, n) => (n >= 0 && n < f.length && f[n] < f[a] ? n : a), c);
    const q = at(c);
    if (i && !straight(h, px, pz, q.x, q.z)) break;
    best = q;
  }
  return { ...best, left };
}
// Puerta por la que conviene salir (o entrar) para ir a (x, z). from: desde dónde.
export function doorFor(h, px, pz, x, z, inside) {
  let best = null,
    least = Infinity;
  for (const d of h.doors) {
    let s;
    if (inside) {
      const f = field(h, d.ox, d.oz),
        c = f ? snap(h, px, pz, (q) => h.free[q] && f[q] < 65535) : -1;
      if (c < 0) continue;
      s = f[c] * C + hypot(d.ox - x, d.oz - z);
    } else {
      const f = field(h, d.ox, d.oz),
        c = f ? snap(h, x, z, (q) => h.free[q] && f[q] < 65535) : -1;
      if (c < 0) continue;
      s = f[c] * C + hypot(d.ox - px, d.oz - pz);
    }
    if (s < least) (least = s), (best = d);
  }
  return best && { door: best, way: least };
}
// Ventanas de planta baja con lugar para pararse: dónde y hacia dónde miran.
function posts(h) {
  if (h.posts) return h.posts;
  build(h);
  h.posts = [];
  for (const p of panes) {
    if (abs(p.x - h.x) > h.w / 2 + 0.3 || abs(p.z - h.z) > h.d / 2 + 0.3 || p.y < h.y + 0.5 || p.y > h.y + 1.4) continue;
    const n = p.along ? [0, sign(p.z - h.z)] : [sign(p.x - h.x), 0];
    let spot = null;
    for (const back of [0.68, 0.85, 1.05, 1.3])
      for (const side of [0, 0.25, -0.25]) {
        if (spot) break;
        const x = p.x - n[0] * back + (p.along ? side : 0),
          z = p.z - n[1] * back + (p.along ? 0 : side);
        if (h.free[cellOf(h, x, z)] && h.doors.some((d) => (field(h, d.ox, d.oz)?.[cellOf(h, x, z)] ?? 65535) < 65535)) spot = { x, z };
      }
    if (spot) h.posts.push({ ...spot, nx: n[0], nz: n[1], h, id: p.i });
  }
  return h.posts;
}
export function postsNear(x, z, r) {
  const out = [];
  for (const h of houses) if (abs(h.x - x) < r + h.w / 2 && abs(h.z - z) < r + h.d / 2) for (const p of posts(h)) if (hypot(p.x - x, p.z - z) < r) out.push(p);
  return out;
}
