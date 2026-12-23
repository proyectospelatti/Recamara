// Parte una lista de triángulos en cubitos de lado c: 1 donde el objeto es macizo o pasa una chapa, 0
// donde hay aire. Se mide con cubitos tres veces más chicos para que el borde no engorde: un cubito
// apenas rozado por una cara no cuenta, porque ahí la bala pegaría contra algo que no se ve.
const { min, max, floor, ceil, hypot, abs } = Math;
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export function cubitos(tri, c) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const f of tri) for (const q of f) for (let a = 0; a < 3; a++) (lo[a] = min(lo[a], q[a])), (hi[a] = max(hi[a], q[a]));
  const M = [0, 1, 2].map((a) => max(1, ceil((hi[a] - lo[a]) / c - 0.15))),
    s = c / 3;
  // La grilla queda centrada en el objeto.
  for (let a = 0; a < 3; a++) lo[a] = (lo[a] + hi[a]) / 2 - (M[a] * c) / 2;
  const N = M.map((q) => q * 3 + 2),
    at = (x, y, z) => (x * N[1] + y) * N[2] + z,
    cell = new Uint8Array(N[0] * N[1] * N[2]); // 0 vacío, 1 superficie, 2 aire de afuera
  for (const [A, B, C] of tri) {
    const m = max(1, ceil(max(hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]), hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])) / (s * 0.6)));
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= m - i; j++) {
        const q = [0, 1, 2].map((a) => 1 + min(N[a] - 3, max(0, floor((A[a] + ((B[a] - A[a]) * i) / m + ((C[a] - A[a]) * j) / m - lo[a]) / s))));
        cell[at(...q)] = 1;
      }
  }
  // Lo que el aire de afuera no alcanza es macizo.
  const todo = [0];
  cell[0] = 2;
  while (todo.length) {
    const h = todo.pop(),
      z = h % N[2],
      y = floor(h / N[2]) % N[1],
      x = floor(h / N[2] / N[1]);
    for (const [a, b, d] of SIDES) {
      const X = x + a,
        Y = y + b,
        Z = z + d;
      if (X < 0 || Y < 0 || Z < 0 || X >= N[0] || Y >= N[1] || Z >= N[2]) continue;
      const q = at(X, Y, Z);
      if (!cell[q]) (cell[q] = 2), todo.push(q);
    }
  }
  const id = (x, y, z) => (x * M[1] + y) * M[2] + z,
    count = new Uint8Array(M[0] * M[1] * M[2]),
    solid = new Uint8Array(count.length),
    fine = (x, y, z, i, j, k) => cell[at(1 + x * 3 + i, 1 + y * 3 + j, 1 + z * 3 + k)] !== 2;
  const each = (fn) => {
    for (let x = 0; x < M[0]; x++) for (let y = 0; y < M[1]; y++) for (let z = 0; z < M[2]; z++) fn(x, y, z, id(x, y, z));
  };
  each((x, y, z, h) => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) count[h] += fine(x, y, z, i, j, k);
    if (count[h] >= 14) solid[h] = 1;
  });
  const full = solid.slice();
  each((x, y, z, h) => {
    if (full[h] || count[h] < 3) return;
    // Pegado a algo macizo y casi todo contra esa cara: es el borde de lo macizo, no una chapa suelta.
    for (const [a, b, d] of SIDES) {
      const X = x + a,
        Y = y + b,
        Z = z + d;
      if (X < 0 || Y < 0 || Z < 0 || X >= M[0] || Y >= M[1] || Z >= M[2] || !full[id(X, Y, Z)]) continue;
      let n = 0;
      for (let u = 0; u < 3; u++)
        for (let v = 0; v < 3; v++) {
          const e = a + b + d > 0 ? 2 : 0;
          n += a ? fine(x, y, z, e, u, v) : b ? fine(x, y, z, u, e, v) : fine(x, y, z, u, v, e);
        }
      if (n >= count[h] * 0.7) return;
    }
    solid[h] = 1;
  });
  return { lo, hi, M, solid };
}
// Como se guarda: lado, esquina, cantidad de cubitos por eje y las tiras alternadas de vacío y lleno.
export function guardar(c, { lo, M, solid }) {
  const runs = [],
    bytes = [];
  let on = 0,
    len = 0;
  for (const v of solid) {
    if (v === on) len++;
    else runs.push(len), (on = v), (len = 1);
  }
  runs.push(len);
  for (let r of runs) {
    while (r > 127) bytes.push((r & 127) | 128), (r >>= 7);
    bytes.push(r);
  }
  return `[${c}, ${lo.map((q) => +q.toFixed(3)).join(', ')}, ${M.join(', ')}, '${Buffer.from(bytes).toString('base64')}']`;
}
