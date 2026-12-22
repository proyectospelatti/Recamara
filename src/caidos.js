// Cómo queda un herido en el piso: qué postura le toca y dónde está cada parte de su cuerpo. Lo usa
// el servidor para elegirla y para saber si un tiro le pega; heridos.js la dibuja.
// Todos ven la misma: viaja en un byte del estado (postura, lado y distancia a la pared de atrás).
import { obstacleDistance } from './collision.js';
import { height } from './map.js';
const { sin, cos, max, min, abs, sqrt } = Math;

export const BACK = 0, // boca arriba, agarrándose el pecho
  ELBOW = 1, // incorporado sobre un codo, con la mano en el vientre
  SIDE = 2, // de costado, encogido
  SIT = 3, // sentado: contra la pared si hay una atrás, si no apoyado en un brazo
  CRAWL = 4, // boca abajo, tratando de arrastrarse
  LEG = 5; // agarrándose la pierna
// Cuánto ocupa cada una hacia adelante y hacia atrás desde donde cayó.
const ROOM = [[0.85, 1], [0.85, 0.8], [0.6, 1], [0.95, 0.6], [1.05, 1.2], [0.85, 0.95]];
const WALL = 0.05;
export const packFall = (kind, side, wall = 0) => kind | (side ? 8 : 0) | (wall > 0 ? max(1, min(15, Math.round(wall / WALL))) << 4 : 0);
export const kindOfFall = (f) => (f || 0) & 7;
// Lado: las posturas se espejan para que no se repitan.
export const sideOfFall = (f) => ((f || 0) & 8 ? -1 : 1);
export const wallOfFall = (f) => ((f || 0) >> 4) * WALL;
const hash = (a, b) => {
  let h = (Math.imul(a + 11, 374761393) + Math.imul(b + 7, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
// p: el caído; n: cuántas veces cayó. Con una pared cerca queda sentado contra ella; si no, una de
// las que entran sin meterse en una pared.
export function chooseFall(p, n) {
  const h = hash(p.id, n),
    side = (h >> 8) & 1,
    bx = sin(p.yaw),
    bz = cos(p.yaw),
    free = (y, k, r) => obstacleDistance(p.x, p.y + y, p.z, bx * k, 0, bz * k, r);
  const back = min(1.4, free(0.35, 1, 1.4)),
    tall = min(1.4, free(0.95, 1, 1.4)),
    front = min(1.4, free(0.35, -1, 1.4));
  if (back < 0.72 && abs(tall - back) < 0.12 && front > 0.8) return packFall(SIT, side, back);
  const fit = ROOM.map(([f, b], k) => (f <= front && b <= back ? k : -1)).filter((k) => k >= 0);
  return packFall(fit.length ? fit[h % fit.length] : SIDE, side);
}
// Partes del cuerpo por postura: [x, y, z, radio], en el sistema del soldado; la primera es la cabeza.
export const PARTS = [
  [[0.14, 0.49, 0.83, 0.16], [0.05, 0.37, 0.62, 0.21], [0.03, 0.27, 0.37, 0.2], [0, 0.17, 0.12, 0.18], [-0.17, 0.33, -0.03, 0.11], [-0.24, 0.46, -0.16, 0.1], [-0.22, 0.28, -0.26, 0.09], [-0.2, 0.1, -0.36, 0.1], [0.15, 0.21, -0.11, 0.11], [0.2, 0.25, -0.29, 0.1], [0.21, 0.17, -0.48, 0.09], [0.22, 0.1, -0.68, 0.1]],
  [[0.23, 0.73, 0.59, 0.16], [0.12, 0.53, 0.48, 0.21], [0.06, 0.35, 0.29, 0.2], [0, 0.16, 0.1, 0.18], [-0.16, 0.3, -0.07, 0.11], [-0.21, 0.43, -0.21, 0.1], [-0.2, 0.27, -0.33, 0.09], [-0.19, 0.1, -0.45, 0.1], [0.15, 0.21, -0.13, 0.11], [0.2, 0.25, -0.32, 0.1], [0.21, 0.17, -0.51, 0.09], [0.21, 0.1, -0.7, 0.1]],
  [[-0.26, 0.34, 0.87, 0.16], [-0.12, 0.23, 0.67, 0.21], [-0.01, 0.21, 0.44, 0.2], [0.1, 0.19, 0.2, 0.18], [-0.14, 0.11, 0.11, 0.11], [-0.32, 0.12, 0.04, 0.1], [-0.22, 0.1, -0.14, 0.09], [-0.12, 0.09, -0.32, 0.1], [-0.06, 0.31, 0.05, 0.11], [-0.21, 0.33, -0.08, 0.1], [-0.1, 0.27, -0.24, 0.09], [0.01, 0.2, -0.4, 0.1]],
  [[0.09, 0.91, 0.32, 0.16], [-0.01, 0.65, 0.23, 0.21], [-0, 0.4, 0.15, 0.2], [0, 0.15, 0.06, 0.18], [-0.15, 0.32, -0.1, 0.11], [-0.2, 0.46, -0.23, 0.1], [-0.18, 0.28, -0.34, 0.09], [-0.17, 0.1, -0.44, 0.1], [0.13, 0.19, -0.17, 0.11], [0.17, 0.22, -0.36, 0.1], [0.17, 0.16, -0.56, 0.09], [0.18, 0.1, -0.76, 0.1]],
  [[0.05, 0.34, -0.55, 0.16], [0.02, 0.27, -0.32, 0.21], [0.01, 0.21, -0.06, 0.2], [0, 0.15, 0.19, 0.18], [-0.13, 0.17, 0.43, 0.11], [-0.16, 0.18, 0.63, 0.1], [-0.18, 0.18, 0.83, 0.09], [-0.2, 0.19, 1.04, 0.1], [0.32, 0.17, 0.27, 0.11], [0.5, 0.19, 0.33, 0.1], [0.49, 0.19, 0.54, 0.09], [0.48, 0.19, 0.74, 0.1]],
  [[0.11, 0.68, 0.72, 0.16], [0.04, 0.48, 0.56, 0.21], [0.03, 0.33, 0.34, 0.2], [0.02, 0.17, 0.12, 0.18], [-0.1, 0.38, 0.05, 0.11], [-0.12, 0.57, -0, 0.1], [-0.1, 0.46, -0.18, 0.09], [-0.09, 0.36, -0.36, 0.1], [0.17, 0.22, -0.11, 0.11], [0.22, 0.25, -0.29, 0.1], [0.23, 0.17, -0.48, 0.09], [0.24, 0.1, -0.68, 0.1]],
  [[-0.02, 0.96, 0.11, 0.16], [-0.04, 0.62, 0.16, 0.21], [-0, 0.4, 0.15, 0.2], [0, 0.15, 0.06, 0.18], [-0.15, 0.32, -0.1, 0.11], [-0.2, 0.46, -0.23, 0.1], [-0.18, 0.28, -0.34, 0.09], [-0.17, 0.1, -0.44, 0.1], [0.13, 0.19, -0.17, 0.11], [0.17, 0.22, -0.36, 0.1], [0.17, 0.16, -0.56, 0.09], [0.18, 0.1, -0.76, 0.1]], // sentado contra una pared
];
// Altura del piso debajo de una parte del cuerpo: en el campo sigue la pendiente; adentro de una
// casa el piso es plano.
export const lies = (p) => abs(p.y - height(p.x, p.z)) < 0.12;
// Inclinación del cuerpo tendido: la normal del piso medida a lo largo y a lo ancho, y cuánto sube
// en una loma (a mitad de camino entre el centro y las puntas).
const tilt = { x: 0, y: 1, z: 0, up: 0 };
export function slopeOf(p) {
  tilt.x = tilt.z = tilt.up = 0;
  tilt.y = 1;
  if (!lies(p)) return tilt;
  const a = sin(p.yaw || 0),
    b = cos(p.yaw || 0),
    at = (f, s) => height(p.x + a * f + b * s, p.z + b * f - a * s),
    back = at(0.7, 0),
    front = at(-0.7, 0),
    gz = (back - front) / 1.4,
    gx = (at(0, 0.35) - at(0, -0.35)) / 0.7,
    x = -gz * a - gx * b,
    z = -gz * b + gx * a,
    l = sqrt(x * x + 1 + z * z);
  tilt.x = x / l;
  tilt.y = 1 / l;
  tilt.z = z / l;
  tilt.up = max(0, (back + front) / 2 - height(p.x, p.z));
  return tilt;
}
// Centro de una parte del cuerpo en el mundo, girado como el cuerpo que se dibuja (del vertical a la
// normal del piso). n: lo que da slopeOf(q).
const spot = { x: 0, y: 0, z: 0, r: 0 };
export function partAt(q, i, n = slopeOf(q)) {
  const kind = kindOfFall(q.fall),
    wall = kind === SIT && wallOfFall(q.fall),
    [px, py, pz0, r] = (PARTS[wall ? 6 : kind] || PARTS[0])[i],
    a = cos(q.yaw || 0),
    b = sin(q.yaw || 0),
    lx = px * sideOfFall(q.fall),
    pz = pz0 + (wall ? wall - SEAT_BACK : 0),
    wx = lx * a + pz * b,
    wz = -lx * b + pz * a,
    k = (n.z * wx - n.x * wz) / (1 + n.y);
  spot.x = q.x + wx * n.y + n.x * py + n.z * k;
  spot.y = q.y + n.up + py * n.y - n.x * wx - n.z * wz;
  spot.z = q.z + wz * n.y + n.z * py - n.x * k;
  spot.r = r;
  return spot;
}
export function fallHit(q, x, y, z, dx, dy, dz, drop = 0) {
  const n = slopeOf(q),
    count = (PARTS[kindOfFall(q.fall)] || PARTS[0]).length;
  let body = Infinity,
    face = Infinity;
  for (let i = 0; i < count; i++) {
    const c = partAt(q, i, n),
      ux = x - c.x,
      uz = z - c.z;
    let uy = y - c.y;
    uy -= drop * (ux * dx + uy * dy + uz * dz) ** 2;
    const along = -(ux * dx + uy * dy + uz * dz),
      gap = c.r * c.r - (ux * ux + uy * uy + uz * uz - along * along);
    if (along <= 0 || gap < 0) continue;
    const t = max(0, along - sqrt(gap));
    if (i) body = min(body, t);
    else face = t;
  }
  return { face, body };
}
// Sentado contra la pared: distancia de la espalda al centro del cuerpo.
export const SEAT_BACK = 0.57;
