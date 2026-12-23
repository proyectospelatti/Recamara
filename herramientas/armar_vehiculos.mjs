// Forma con la que los vehículos livianos frenan las balas: el mismo modelo que se dibuja, partido en
// cubitos (igual que los muebles, ver armar_bultos.mjs). Donde se ve aire, la bala pasa.
//
// Uso: node --import ./test-server/binarios.mjs herramientas/armar_vehiculos.mjs
import { writeFileSync } from 'node:fs';
const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => ctx }), createElementNS: () => ({ style: {}, getContext: () => ctx, addEventListener() {}, removeEventListener() {} }) };
globalThis.ImageData ??= class { constructor(d, w, h) { Object.assign(this, { data: d, width: w, height: h }); } };
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const T = await import('three');
const { quad } = await import('../src/quad.js'),
  { jeep } = await import('../src/jeep.js'),
  { truck } = await import('../src/truck.js'),
  { camion } = await import('../src/camion.js');
const { min, max, floor, ceil, hypot } = Math;
// Lo que no frena: sombra, vidrios, antena, lona, carteles, piezas sueltas (tienen su propia caja) y el arma.
const SKIP = /shade|shadow|glass|vidrio|loose|flash|mount|glow|light|label|dust|tarp/i;
const out = {};
// El último número: de ahí para arriba solo hay antena.
for (const [k, make, c, top] of [['quad', quad, 0.045, 1.33], ['jeep', jeep, 0.07, 2.3], ['truck', truck, 0.07, 2.3], ['cargo', camion, 0.09, 2.75]]) {
  const root = make(0);
  root.updateMatrixWorld(true);
  const tri = [],
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9],
    v = new T.Vector3();
  root.traverse((m) => {
    if (!m.isMesh) return;
    for (let o = m; o; o = o.parent) if (SKIP.test(o.name) || !o.visible) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mat.transparent || mat.isMeshBasicMaterial) return;
    const p = m.geometry.attributes.position,
      ix = m.geometry.index,
      n = (ix ? ix.count : p.count) / 3;
    for (let t = 0; t < n; t++) {
      const f = [0, 1, 2].map((j) => v.fromBufferAttribute(p, ix ? ix.getX(t * 3 + j) : t * 3 + j).applyMatrix4(m.matrixWorld).toArray());
      if (f.some((q) => q[1] > top)) continue;
      tri.push(f);
      for (const q of f) for (let a = 0; a < 3; a++) (lo[a] = min(lo[a], q[a])), (hi[a] = max(hi[a], q[a]));
    }
  });
  const N = [0, 1, 2].map((a) => ceil((hi[a] - lo[a]) / c) + 2),
    at = (x, y, z) => (x * N[1] + y) * N[2] + z,
    cell = new Uint8Array(N[0] * N[1] * N[2]);
  for (const [A, B, C] of tri) {
    const m = max(1, ceil(max(hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]), hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])) / (c * 0.45)));
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= m - i; j++) {
        const q = [0, 1, 2].map((a) => A[a] + ((B[a] - A[a]) * i) / m + ((C[a] - A[a]) * j) / m);
        cell[at(...q.map((s, a) => 1 + min(N[a] - 3, floor((s - lo[a]) / c))))] = 1;
      }
  }
  const todo = [0];
  cell[0] = 2;
  while (todo.length) {
    const h = todo.pop(),
      z = h % N[2],
      y = floor(h / N[2]) % N[1],
      x = floor(h / N[2] / N[1]);
    for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const X = x + a, Y = y + b, Z = z + d;
      if (X < 0 || Y < 0 || Z < 0 || X >= N[0] || Y >= N[1] || Z >= N[2]) continue;
      const q = at(X, Y, Z);
      if (!cell[q]) (cell[q] = 2), todo.push(q);
    }
  }
  const runs = [], M = N.map((q) => q - 2);
  let on = 0, len = 0, full = 0;
  for (let x = 0; x < M[0]; x++)
    for (let y = 0; y < M[1]; y++)
      for (let z = 0; z < M[2]; z++) {
        const w = cell[at(x + 1, y + 1, z + 1)] === 2 ? 0 : 1;
        full += w;
        if (w === on) len++;
        else runs.push(len), (on = w), (len = 1);
      }
  runs.push(len);
  const bytes = [];
  for (let r of runs) {
    while (r > 127) bytes.push((r & 127) | 128), (r >>= 7);
    bytes.push(r);
  }
  out[k] = `[${c}, ${lo.map((q) => +q.toFixed(3)).join(', ')}, ${M.join(', ')}, '${Buffer.from(bytes).toString('base64')}']`;
  console.log(k, 'de', lo.map((q) => q.toFixed(2)).join(' '), 'a', hi.map((q) => q.toFixed(2)).join(' '), M.join('x'), 'lleno', ((100 * full) / (M[0] * M[1] * M[2])).toFixed(0) + '%', bytes.length, 'bytes');
}
writeFileSync(new URL('../src/vehiculos-datos.js', import.meta.url), `// Generado por herramientas/armar_vehiculos.mjs a partir de los modelos: no editar a mano.\n// Mismo formato que bultos-datos.js.\nexport const SHAPES = {\n${Object.entries(out).map(([k, v]) => `  ${k}: ${v},`).join('\n')}\n};\n`);
