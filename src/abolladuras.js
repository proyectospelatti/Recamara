// Abolladuras de los livianos: adónde va a parar cada punto de la chapa según los golpes que lleva en
// cada lado (frente, cola, izquierda, derecha, de 0 a 1). La usa el dibujo (jeep.js) y también las balas
// (targets.js): lo que se hundió deja de frenar donde estaba y frena donde quedó.
const { sin, cos, max, min, round } = Math;
const sat = (x) => max(0, min(1, x));
// Los restos quedan siempre bien golpeados.
const WRECKED = [0.45, 0.3, 0.35, 0.4];
export const dentsOf = (v) => (v.hp > 0 ? v.dents : (v.dents || [0, 0, 0, 0]).map((d, i) => max(d, WRECKED[i])));
export const bent = { x: 0, y: 0, z: 0, n: 0, n2: 0, wear: 0 };
export function bend(x, y, z, [front, rear, left, right]) {
  // Ruido fijo por posición: arrugas irregulares, no un hundimiento liso.
  const n = sin(x * 23.1 + y * 17.3) * cos(z * 19.7 - y * 11.2),
    n2 = sin(x * 7.3 - z * 5.1 + y * 9.7),
    tf = sat((-z - 1.15) / 1.05) ** 1.4 * front,
    tr = sat((z - 1.35) / 0.85) ** 1.4 * rear,
    tl = sat((-x - 0.62) / 0.38) * left * (0.55 + 0.45 * sin(z * 2.3 + 1)),
    tg = sat((x - 0.62) / 0.38) * right * (0.55 + 0.45 * sin(z * 2.1 - 0.7)),
    fold = sin(z * 14 + x * 3) * 0.5 + 0.5;
  // Frente y cola se acortan; la chapa se pliega en acordeón y el capó se levanta en pico.
  bent.z = z + 0.72 * tf - 0.6 * tr;
  // Costados: cuenco hundido con arrugas.
  bent.y = y + (n * 0.08 + n2 * 0.04) * (tf + tr) + 0.16 * tf * fold * sat((y - 0.85) / 0.5) - 0.06 * tr * sat((y - 0.9) / 0.5) + n * 0.05 * (tl + tg);
  bent.x = (x + 0.34 * tl - 0.34 * tg) * (1 - 0.08 * (tf + tr));
  bent.n = n;
  bent.n2 = n2;
  bent.wear = min(1, tf + tr + tl + tg);
  return bent;
}
// La grilla de cubitos con las abolladuras. Se guardan las últimas: cambian solo con cada golpe.
const kept = new Map();
export function dented(name, g, dents) {
  if (!dents?.some((d) => d > 0.04)) return g;
  const key = name + dents.map((d) => round(d * 12)).join();
  let out = kept.get(key);
  if (out) return out;
  const { c, nx, ny, nz, cell } = g,
    to = new Uint8Array(cell.length),
    q = dents.map((d) => round(d * 12) / 12);
  for (let i = 0, h = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++, h++) {
        if (!cell[h]) continue;
        const x = g.x + (i + 0.5) * c,
          y = g.y + (j + 0.5) * c,
          z = g.z + (k + 0.5) * c;
        if (z > -1.2 && z < 1.3 && x > -0.68 && x < 0.68) {
          to[h] = 1;
          continue;
        }
        for (let s = 0; s < 8; s++) {
          bend(x + (s & 1 ? 0.25 : -0.25) * c, y + (s & 2 ? 0.25 : -0.25) * c, z + (s & 4 ? 0.25 : -0.25) * c, q);
          const I = Math.floor((bent.x - g.x) / c),
            J = Math.floor((bent.y - g.y) / c),
            K = Math.floor((bent.z - g.z) / c);
          if (I >= 0 && J >= 0 && K >= 0 && I < nx && J < ny && K < nz) to[(I * ny + J) * nz + K] = 1;
        }
      }
  out = { ...g, cell: to };
  if (kept.size > 60) kept.delete(kept.keys().next().value);
  kept.set(key, out);
  return out;
}
