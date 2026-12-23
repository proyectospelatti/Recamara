// Muebles, restos y máquinas contra las balas: cada uno frena con la forma que se dibuja (una
// grilla de cubitos sacada del molde, ver herramientas/armar_bultos.mjs) y no con los cajones que
// usa el cuerpo del soldado para caminar. Lo usan igual el servidor y los clientes.
import { props, solids, objects, library, height } from './map.js';
import { GRIDS } from './bultos-datos.js';
import { LIB_GRIDS } from './bultos-liberation.js';
const { abs, min, max, floor, sin, cos, hypot } = Math;

// Inclinación con el terreno: cada cuánto se mide la pendiente (igual que al dibujar, props.js).
export const LEAN = { auto: 1.5, escombros: 0.7, tractor: 1.1, acoplado: 1.3, arado: 1, pila_fardos: 1, crater: 2, tanque_quemado: 2, camion_quemado: 1.8, helicoptero: 2.4, carpa: 2.4, erizo: 0.6, chatarra: 1, neumaticos: 0.7, huesos: 0.6, bebedero: 1, toldo: 2.4, apacheta: 0.6, colmenas: 0.8, red_camuflaje: 2.4 };
// De qué es cada uno cuando no tiene un cuerpo propio en el mapa (para el ruido y las chispas).
const STUFF = { tinaja: 'piedra', maceta: 'piedra', cantero: 'piedra', horno: 'piedra', escombros: 'piedra', aire: 'metalbox', farol: 'metalbox', tambor: 'metalbox', balde: 'metalbox', garita: 'metalbox', auto: 'metalbox' };

const grids = new Map();
function grid(k, from = GRIDS) {
  const id = (from === GRIDS ? '' : 'lib:') + k;
  let g = grids.get(id);
  if (g || !from[k]) return g;
  grids.set(id, (g = unpack(from[k])));
  return g;
}
// De las tiras guardadas a la grilla de cubitos.
export function unpack([c, x, y, z, nx, ny, nz, data]) {
  const raw = atob(data),
    cell = new Uint8Array(nx * ny * nz);
  let at = 0,
    on = 0;
  for (let i = 0; i < raw.length; ) {
    let run = 0,
      shift = 0,
      b;
    do (b = raw.charCodeAt(i++)), (run |= (b & 127) << shift), (shift += 7);
    while (b & 128);
    if (on) cell.fill(1, at, at + run);
    at += run;
    on ^= 1;
  }
  return { c, x, y, z, nx, ny, nz, cell };
}
// Marco propio de un objeto: tres ejes (columnas, con la escala) y el punto de apoyo. Es la misma
// cuenta que hace props.js al dibujarlo.
export function frameOf(p) {
  const s = Array.isArray(p.s) ? p.s : [p.s, p.s, p.s],
    c = cos(p.yaw),
    n = sin(p.yaw);
  let X = [c, 0, -n],
    Y = [0, 1, 0],
    Z = [n, 0, c],
    o = [p.x, p.y, p.z];
  const e = LEAN[p.k];
  if (e && abs(p.y - height(p.x, p.z)) < 0.6) {
    let u = [height(p.x - e, p.z) - height(p.x + e, p.z), 2 * e, height(p.x, p.z - e) - height(p.x, p.z + e)];
    const l = hypot(...u);
    u = u.map((q) => q / l);
    // Giro mínimo que lleva la vertical a la normal del terreno.
    const k = 1 / (1 + u[1]),
      turn = (v) => {
        // eje = arriba × u = (u.z, 0, -u.x)
        const ax = u[2],
          az = -u[0],
          d = ax * v[0] + az * v[2];
        return [v[0] * u[1] - az * v[1] + ax * d * k, v[1] * u[1] + az * v[0] - ax * v[2], v[2] * u[1] + ax * v[1] + az * d * k];
      };
    (X = turn(X)), (Y = turn(Y)), (Z = turn(Z));
    let gap = 0;
    const own = height(p.x, p.z),
      a = n * e * 1.6,
      b = c * e * 1.6;
    if (e > 0.9) for (const t of [-1, 1]) gap = max(gap, own - (u[0] * a * t + u[2] * b * t) / u[1] - height(p.x + a * t, p.z + b * t));
    o = [p.x, own - 0.03 - min(0.35, gap), p.z];
  }
  return { X, Y, Z, s, o };
}
// Un bulto por objeto: caja que lo envuelve en el mundo, su marco y su grilla.
function shape(p, of, g = grid(p.k)) {
  const f = frameOf(p),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const i of [0, 1])
    for (const j of [0, 1])
      for (const k of [0, 1]) {
        const a = (g.x + i * g.nx * g.c) * f.s[0],
          b = (g.y + j * g.ny * g.c) * f.s[1],
          d = (g.z + k * g.nz * g.c) * f.s[2];
        for (let q = 0; q < 3; q++) {
          const v = f.o[q] + f.X[q] * a + f.Y[q] * b + f.Z[q] * d;
          lo[q] = min(lo[q], v);
          hi[q] = max(hi[q], v);
        }
      }
  return { kind: 'bulto', of, g, f, x: (lo[0] + hi[0]) / 2, y: lo[1], z: (lo[2] + hi[2]) / 2, w: hi[0] - lo[0], h: hi[1] - lo[1], d: hi[2] - lo[2] };
}
// Rayo recto contra un bulto: parámetro t del primer cubito lleno (o Infinity). at: el cubito.
export const last = { at: 0 };
export function rayBulto(b, ox, oy, oz, dx, dy, dz, from, range) {
  const { X, Y, Z, s, o } = b.f,
    { c, nx, ny, nz, cell } = b.g,
    x = ox - o[0],
    y = oy - o[1],
    z = oz - o[2];
  // A cubitos: posición y dirección en la grilla.
  const kx = 1 / (s[0] * c),
    ky = 1 / (s[1] * c),
    kz = 1 / (s[2] * c);
  const px = (x * X[0] + y * X[1] + z * X[2]) * kx - b.g.x / c,
    py = (x * Y[0] + y * Y[1] + z * Y[2]) * ky - b.g.y / c,
    pz = (x * Z[0] + y * Z[1] + z * Z[2]) * kz - b.g.z / c,
    ux = (dx * X[0] + dy * X[1] + dz * X[2]) * kx,
    uy = (dx * Y[0] + dy * Y[1] + dz * Y[2]) * ky,
    uz = (dx * Z[0] + dy * Z[1] + dz * Z[2]) * kz;
  let t0 = max(0, from),
    t1 = range;
  for (const [p, u, n] of [[px, ux, nx], [py, uy, ny], [pz, uz, nz]]) {
    if (abs(u) < 1e-9) {
      if (p < 0 || p > n) return Infinity;
      continue;
    }
    const a = -p / u,
      e = (n - p) / u;
    t0 = max(t0, min(a, e));
    t1 = min(t1, max(a, e));
    if (t0 > t1) return Infinity;
  }
  const mid = t0 + 1e-6;
  let i = min(nx - 1, max(0, floor(px + ux * mid))),
    j = min(ny - 1, max(0, floor(py + uy * mid))),
    k = min(nz - 1, max(0, floor(pz + uz * mid)));
  const si = ux < 0 ? -1 : 1,
    sj = uy < 0 ? -1 : 1,
    sk = uz < 0 ? -1 : 1,
    di = abs(1 / ux),
    dj = abs(1 / uy),
    dk = abs(1 / uz);
  let a = ux ? (i + (si > 0) - px) / ux : Infinity,
    e = uy ? (j + (sj > 0) - py) / uy : Infinity,
    f = uz ? (k + (sk > 0) - pz) / uz : Infinity,
    t = t0;
  for (;;) {
    const h = (i * ny + j) * nz + k;
    if (cell[h]) {
      last.at = h;
      // La cara de verdad queda, en promedio, al ras del cubito.
      return t + 0.1 * c;
    }
    if (a <= e && a <= f) {
      (t = a), (a += di), (i += si);
      if (i < 0 || i >= nx) return Infinity;
    } else if (e <= f) {
      (t = e), (e += dj), (j += sj);
      if (j < 0 || j >= ny) return Infinity;
    } else {
      (t = f), (f += dk), (k += sk);
      if (k < 0 || k >= nz) return Infinity;
    }
    if (t > t1) return Infinity;
  }
}
// Normal del bulto en el cubito tocado: hacia donde hay más aire alrededor.
export function normalBulto(b, at) {
  const { nx, ny, nz, cell } = b.g,
    k = at % nz,
    j = floor(at / nz) % ny,
    i = floor(at / nz / ny);
  let x = 0,
    y = 0,
    z = 0;
  for (let u = -2; u <= 2; u++)
    for (let v = -2; v <= 2; v++)
      for (let w = -2; w <= 2; w++) {
        const I = i + u,
          J = j + v,
          K = k + w;
        if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz || !cell[(I * ny + J) * nz + K]) (x += u), (y += v), (z += w);
      }
  const { X, Y, Z } = b.f,
    n = [0, 1, 2].map((q) => X[q] * x + Y[q] * y + Z[q] * z),
    l = hypot(...n);
  return l > 1e-6 ? n.map((q) => q / l) : [0, 1, 0];
}

// Arma los bultos del mapa. hollow: los cajones de caminar que quedan reemplazados para las balas.
const LOOSE = new Set(['housecover', 'metalbox', 'piedra', 'fardo', 'case']);
export function bultos() {
  const list = [],
    hollow = new Set(),
    near = new Map(),
    key = (x, z) => floor(x / 8) * 4096 + floor(z / 8);
  for (const s of solids) {
    if (!LOOSE.has(s.kind) || s.firm) continue;
    for (let i = floor((s.x - s.w / 2) / 8); i <= floor((s.x + s.w / 2) / 8); i++)
      for (let j = floor((s.z - s.d / 2) / 8); j <= floor((s.z + s.d / 2) / 8); j++) {
        const k = i * 4096 + j;
        if (!near.has(k)) near.set(k, []);
        near.get(k).push(s);
      }
  }
  const all = props.slice();
  for (const o of objects) if (o.kind === 'case') all.push({ k: 'cajon', x: o.x, y: o.y + 0.03, z: o.z, yaw: 0, s: [o.w, o.h - 0.03, o.d] });
  for (const p of all) {
    if (!GRIDS[p.k]) continue;
    const b = shape(p, null);
    // Los cajones que caen dentro de lo que se dibuja son los suyos.
    let own = null,
      top = Infinity;
    const seen = new Set();
    for (let i = floor((b.x - b.w / 2) / 8); i <= floor((b.x + b.w / 2) / 8); i++)
      for (let j = floor((b.z - b.d / 2) / 8); j <= floor((b.z + b.d / 2) / 8); j++)
        for (const s of near.get(i * 4096 + j) || []) {
          if (seen.has(s)) continue;
          seen.add(s);
          const e = 0.12;
          if (abs(s.x - b.x) > b.w / 2 + e || abs(s.z - b.z) > b.d / 2 + e || s.y > b.y + b.h || s.y + s.h < b.y) continue;
          hollow.add(s);
          const d = hypot(s.x - p.x, s.z - p.z);
          if (d < top) (top = d), (own = s);
        }
    b.of = own || { kind: STUFF[p.k] || 'housecover', x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, d: b.d };
    b.house = own?.house;
    list.push(b);
  }
  // Los de Liberation (autos y colectivos quemados, paradas, torres...): cada uno trae sus propios cajones,
  // que sirven para caminar; para las balas manda el modelo, con sus ventanas y sus huecos.
  for (const it of library) {
    const g = grid(it.k, LIB_GRIDS);
    if (!g || !it.solids.length) continue;
    const b = shape({ k: '', x: it.x, y: it.y, z: it.z, yaw: it.giro, s: 1 }, null, g);
    b.of = it.solids.reduce((a, q) => (q.w * q.h * q.d > a.w * a.h * a.d ? q : a));
    for (const s of it.solids) hollow.add(s);
    list.push(b);
  }
  return { list, hollow };
}
