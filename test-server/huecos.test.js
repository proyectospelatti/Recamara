// REGLA DEL JUEGO: por donde se ve, la bala pasa; donde se ve algo macizo, la bala frena.
// Esta prueba recorre todos los objetos que se dibujan (los moldes de siempre, los del campo y los de
// Liberation) y compara el modelo con la forma que frena las balas. Un objeto nuevo la hace fallar hasta que:
//   - se le arma su forma: herramientas/armar_bultos.mjs o herramientas/armar_bultos_liberation.mjs, o
//   - se lo anota acá abajo como algo que no frena nada (tela, planta, adorno chato).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOLDS } from '../src/molds.js';
import { fieldNames } from '../src/campo.js';
import { PROPS } from '../src/props-liberation.js';
import { GRIDS } from '../src/bultos-datos.js';
import { LIB_GRIDS } from '../src/bultos-liberation.js';
import { unpack, rayBulto } from '../src/bultos.js';
import { triangulos } from '../herramientas/armar_bultos.mjs';
import { triangulos as deLiberation, SUELTOS } from '../herramientas/armar_bultos_liberation.mjs';

const NO_FRENAN = new Set(
  ('alfombra almohadon cuadro tapiz lampara bici tendedero hoja roto ' + // chatos, telas y vidrios
    'saco fuente ' + // van sobre un macizo que ya frena
    'maiz trigo girasol vid arbusto_seco cerco tranquera palos concertina red_camuflaje carpa toldo huesos crater aspas').split(' '),
);
const { abs, max, min, hypot, sqrt } = Math;
// Primer choque de un rayo con la malla (Infinity si pasa).
function mesh(T, o, d) {
  let best = Infinity;
  for (let i = 0; i < T.length; i += 9) {
    const e1x = T[i + 3], e1y = T[i + 4], e1z = T[i + 5], e2x = T[i + 6], e2y = T[i + 7], e2z = T[i + 8],
      px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x,
      det = e1x * px + e1y * py + e1z * pz;
    if (abs(det) < 1e-12) continue;
    const iv = 1 / det, tx = o[0] - T[i], ty = o[1] - T[i + 1], tz = o[2] - T[i + 2],
      u = (tx * px + ty * py + tz * pz) * iv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x,
      v = (d[0] * qx + d[1] * qy + d[2] * qz) * iv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * iv;
    if (t > 0 && t < best) best = t;
  }
  return best;
}
// Un hueco cuenta como tal si entra una bala con un cubito de aire alrededor: se tantea con muchos rayos juntos.
const DISC = [];
for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < 6) DISC.push([i * 0.5, j * 0.5]);
function compare(tri, data, rays = 170) {
  const T = new Float64Array(tri.length * 9),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  tri.forEach((f, i) => {
    T.set([...f[0], ...f[1].map((q, a) => q - f[0][a]), ...f[2].map((q, a) => q - f[0][a])], i * 9);
    for (const q of f) for (let a = 0; a < 3; a++) (lo[a] = min(lo[a], q[a])), (hi[a] = max(hi[a], q[a]));
  });
  const g = unpack(data),
    b = { g, f: { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], s: [1, 1, 1], o: [0, 0, 0] } },
    R = hypot(...hi.map((q, a) => q - lo[a]));
  let s = 12345;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let open = 0, blocked = 0, full = 0, missed = 0;
  for (let n = 0; n < rays; n++) {
    // De costado, un poco de arriba o de abajo: como se dispara.
    const a = rnd() * 6.283, y = (rnd() - 0.45) * 0.5, k = sqrt(1 - y * y),
      d = [Math.sin(a) * k, y, Math.cos(a) * k],
      c = [0, 1, 2].map((q) => lo[q] + rnd() * (hi[q] - lo[q])),
      o = c.map((q, j) => q - d[j] * R),
      side = [d[2] / k, 0, -d[0] / k],
      up = [-(d[1] * d[0]) / k, k, -(d[1] * d[2]) / k],
      at = DISC.map(([i, j]) => mesh(T, o.map((q, m) => q + (side[m] * i + up[m] * j) * g.c), d));
    const hit = rayBulto(b, ...o, ...d, 0, 4 * R);
    if (at.every((t) => t === Infinity)) open++, (blocked += hit !== Infinity);
    else if (at.every((t) => t < Infinity) && max(...at) - min(...at) < 3 * g.c) full++, (missed += hit === Infinity || abs(hit - at[0]) > 4 * g.c);
  }
  return { open, blocked, full, missed };
}
function check(name, tri, data) {
  const r = compare(tri, data);
  assert.ok(r.blocked <= max(2, r.open * 0.13), `${name}: tapa huecos por donde se ve (${r.blocked} de ${r.open} tiros)`);
  assert.ok(r.missed <= max(2, r.full * 0.08), `${name}: deja pasar por donde se ve macizo (${r.missed} de ${r.full} tiros)`);
}
test('todo objeto tiene su forma para las balas o está anotado como algo que no frena', () => {
  for (const k of [...Object.keys(MOLDS), ...fieldNames()]) assert.ok(GRIDS[k] || NO_FRENAN.has(k), `${k}: falta armar su forma (herramientas/armar_bultos.mjs)`);
  for (const k of Object.keys(PROPS)) assert.ok(LIB_GRIDS[k] || SUELTOS.has(k), `${k}: falta armar su forma (herramientas/armar_bultos_liberation.mjs)`);
});
test('los objetos dejan pasar la bala por donde se ve y la frenan donde hay algo', () => {
  for (const k of Object.keys(GRIDS)) check(k, triangulos(k), GRIDS[k]);
});
test('los de Liberation también: autos, colectivos, paradas, torres', () => {
  for (const k of Object.keys(LIB_GRIDS)) check(k, deLiberation(k), LIB_GRIDS[k]);
});
