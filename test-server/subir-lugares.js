import { vehicles } from '../src/map.js';
export { height, solids, bounds } from '../src/map.js';
// Un lugar despejado: el del 4×4 del primer bando.
export const garage = [vehicles[0].x, vehicles[0].z];
// Y otro en medio del campo, lejos de las bases y de cualquier obstáculo.
import { height as h, solids as all, bounds as lim, bases } from '../src/map.js';
export const field = (() => {
  let best = null;
  for (let x = -lim.x * 0.6; x < lim.x * 0.6; x += 6)
    for (let z = -lim.z * 0.6; z < lim.z * 0.6; z += 6) {
      if (bases.some((b) => Math.hypot(b.x - x, b.z - z) < 70)) continue;
      const free = Math.min(...all.map((b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(b.w, b.d) / 2)),
        tilt = Math.max(...[[8, 0], [-8, 0], [0, 8], [0, -8], [14, 0]].map(([a, b]) => Math.abs(h(x + a, z + b) - h(x, z)))),
        score = Math.min(free, 20) - tilt * 6;
      if (!best || score > best.score) best = { score, x, z };
    }
  return [best.x, best.z];
})();
