// Matorrales para esconderse, como los de un campo de verdad: tapan la vista de los jugadores y también la de
// los bots, pero no frenan ni al que pasa ni a las balas. Salen de una semilla: servidor y jugadores tienen los mismos.
import { bounds, bases, points, vehicles, height, roadDistance, laneDistance, solids, inside, crops, seeded, desert, coast, city } from './map.js';
import { waterAt, forest, enLote } from './liberation/terreno.js';
const { abs, floor, max, min, hypot, sin, cos, PI } = Math;

const GRID = 12,
  key = (i, j) => (i + 512) * 2048 + j + 512;
export const bushes = [];
const cells = new Map();
{
  // Baldes de lo que ocupa lugar, para no plantar adentro de una casa ni contra una pared.
  const taken = new Map();
  const mark = (b, pad) => {
    for (let i = floor((b.x - b.w / 2 - pad) / GRID); i <= floor((b.x + b.w / 2 + pad) / GRID); i++)
      for (let j = floor((b.z - b.d / 2 - pad) / GRID); j <= floor((b.z + b.d / 2 + pad) / GRID); j++) {
        const k = key(i, j);
        if (!taken.has(k)) taken.set(k, []);
        taken.get(k).push([b, pad]);
      }
  };
  for (const b of solids) mark(b, b.kind === 'tree' ? 0.15 : 0.55);
  for (const b of inside) mark(b, 1.1);
  for (const b of crops) mark(b, 0.6);
  const free = (x, z, r) => !(taken.get(key(floor(x / GRID), floor(z / GRID))) || []).some(([b, p]) => abs(x - b.x) < b.w / 2 + p + r * 0.5 && abs(z - b.z) < b.d / 2 + p + r * 0.5);
  const rnd = seeded(60217),
    ok = (x, z, r) => {
      if (abs(x) > bounds.x - 4 || abs(z) > bounds.z - 4) return false;
      if (roadDistance(x, z) < 2.6 + r || (desert && laneDistance(x, z) < 2.2 + r)) return false;
      if (bases.some((b) => hypot(b.x - x, b.z - z) < (coast ? 74 : 27)) || points.some((p) => hypot(p.x - x, p.z - z) < 7) || vehicles.some((v) => hypot(v.x - x, v.z - z) < 8)) return false;
      if (coast && enLote(x, z, r + 1)) return false;
      const y = height(x, z);
      if (coast && y < waterAt(x, z) + 2.6) return false;
      if (hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) > 2.1) return false;
      return free(x, z, r);
    },
    plant = (x, z, big) => {
      const r = (0.95 + rnd() * 0.65) * big,
        h = r * (1.42 + rnd() * 0.32),
        turn = rnd() * 2 * PI,
        tone = rnd();
      if (!ok(x, z, r)) return false;
      const b = { id: bushes.length, x, z, r, h, y: height(x, z), turn, tone };
      bushes.push(b);
      const k = key(floor(x / GRID), floor(z / GRID));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(b);
      return true;
    },
    // Una mancha: de una a cinco matas pegadas, para que haya lugar donde meterse.
    clump = (x, z) => {
      const n = rnd() < 0.24 ? 1 : 2 + floor(rnd() * 4),
        a = rnd() * 2 * PI;
      for (let i = 0; i < n; i++) {
        const t = i ? 1.15 + rnd() * 0.75 : 0,
          b = a + i * 2.1 + rnd() * 0.8;
        plant(x + cos(b) * t * (1 + i * 0.22), z + sin(b) * t * (1 + i * 0.22), i ? 0.78 + rnd() * 0.3 : 1.06);
      }
    };
  // Primero alrededor de cada zona de captura: caminos tapados para acercarse por varios lados.
  for (const p of points)
    for (let i = 0; i < (coast ? 26 : 15); i++) {
      const a = ((i + rnd() * 0.8) / (coast ? 26 : 15)) * 2 * PI,
        d = (p.r || 16) * 0.55 + 6 + rnd() * (coast ? 95 : 48);
      clump(p.x + cos(a) * d, p.z + sin(a) * d);
    }
  // Y después por el campo: banquinas, orillas de bosque y manchones sueltos.
  const total = coast ? 5200 : city ? 90 : desert ? 520 : 1000;
  for (let i = 0; i < total; i++) {
    const x = (rnd() * 2 - 1) * (bounds.x - (coast ? 60 : 10)),
      z = (rnd() * 2 - 1) * (bounds.z - 6),
      road = roadDistance(x, z),
      wood = coast ? forest(x, z) : 0,
      want = coast ? (road < 14 ? 0.55 : 0.16) + 0.75 * min(1, wood * 2) * (wood < 0.75 ? 1 : 0.45) : road < 13 ? 0.62 : 0.34;
    if (rnd() < want) clump(x, z);
  }
}

// ¿Hay un matorral entre los ojos y el punto? Devuelve los metros de hojas que cruza la mirada.
// El que está metido en uno ve para afuera: las matas pegadas a los ojos no cuentan.
export function leavesBetween(x, y, z, tx, ty, tz) {
  const dx = tx - x,
    dz = tz - z,
    len = hypot(dx, dz);
  if (len < 0.5) return 0;
  let sum = 0,
    last = null;
  const steps = max(1, Math.ceil(len / (GRID * 0.5))),
    seen = new Set();
  for (let s = 0; s <= steps; s++) {
    const px = x + (dx * s) / steps,
      pz = z + (dz * s) / steps,
      ci = floor(px / GRID),
      cj = floor(pz / GRID);
    if (last === ci * 4096 + cj) continue;
    last = ci * 4096 + cj;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const b of cells.get(key(ci + i, cj + j)) || []) {
          if (seen.has(b.id)) continue;
          seen.add(b.id);
          if (hypot(b.x - x, b.z - z) < b.r + 0.5) continue;
          // Tramo del rayo adentro del cilindro de la mata, y a qué altura pasa.
          const t = ((b.x - x) * dx + (b.z - z) * dz) / (len * len),
            off = hypot(x + dx * t - b.x, z + dz * t - b.z),
            R = b.r * 0.92;
          if (off >= R) continue;
          const half = Math.sqrt(R * R - off * off) / len,
            a = max(0, t - half),
            c = min(1, t + half);
          if (c <= a) continue;
          const at = y + (ty - y) * ((a + c) / 2) - b.y;
          if (at < b.h * 0.86 && at > -0.5) sum += (c - a) * len;
        }
  }
  return sum;
}
// Matas a menos de r metros (y alguna de más: por celdas).
export function bushesNear(x, z, r) {
  const out = [];
  for (let i = floor((x - r) / GRID); i <= floor((x + r) / GRID); i++) for (let j = floor((z - r) / GRID); j <= floor((z + r) / GRID); j++) out.push(...(cells.get(key(i, j)) || []));
  return out;
}
// Mata en la que está metido alguien (o nada).
export function bushAt(x, z, pad = 0) {
  const ci = floor(x / GRID),
    cj = floor(z / GRID);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) for (const b of cells.get(key(ci + i, cj + j)) || []) if (hypot(b.x - x, b.z - z) < b.r + pad) return b;
  return null;
}
// Matas que cruza una bala, hasta max puntos (para que vuelen hojas).
export function leavesOnRay(x, y, z, tx, ty, tz, most = 3) {
  const out = [],
    dx = tx - x,
    dz = tz - z,
    len = hypot(dx, dz) || 1,
    steps = min(60, Math.ceil(len / 9));
  let last = null;
  for (let s = 0; s <= steps && out.length < most; s++) {
    const f = min(1, (s * 9) / len),
      ci = floor((x + dx * f) / GRID),
      cj = floor((z + dz * f) / GRID);
    if (last === ci * 4096 + cj) continue;
    last = ci * 4096 + cj;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const b of cells.get(key(ci + i, cj + j)) || []) {
          const t = ((b.x - x) * dx + (b.z - z) * dz) / (len * len);
          if (t < 0.002 || t > 1 || hypot(x + dx * t - b.x, z + dz * t - b.z) > b.r * 0.85) continue;
          const h = y + (ty - y) * t;
          if (h > b.y + b.h || h < b.y - 0.2 || out.some((o) => o.b === b) || out.length >= most) continue;
          out.push({ b, x: x + dx * t, y: h, z: z + dz * t });
        }
  }
  return out;
}
