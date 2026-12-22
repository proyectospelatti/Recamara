// Bultos: de qué forma frena las balas cada mueble, resto o máquina. Antes un helicóptero caído o
// una pila de chatarra eran tres o cuatro cajones grandes: el tiro pegaba en el aire, y lo que
// sobresalía (el rotor, la cama del catre) se atravesaba. Acá se toma el mismo molde que se dibuja,
// se lo parte en cubitos de 7 a 13 cm y se rellena lo macizo; la bala recorre esa grilla.
// El resultado (src/bultos-datos.js) lo usan igual el servidor y los clientes.
//
// Uso: node --import ./test-server/binarios.mjs herramientas/armar_bultos.mjs
import { writeFileSync } from 'node:fs';
import { mold } from '../src/molds.js';

// Lo blando, lo finito y lo que se aplasta con el pie no frena: telas, alambrados, plantas, huesos.
// tope: hasta qué altura cuenta (arriba hay hojas o toldo).
const KINDS = {
  cocina: {}, mesa: {}, silla: {}, aparador: {}, sillon: {}, estante: {}, tinaja: {}, balde: {}, barril: {}, lena: {}, cama: {}, ropero: {},
  maceta: { tope: 0.26 }, cantero: { tope: 0.26 }, banco: {}, tambor: {}, farol: {}, aljibe: {}, cajon: {}, catre: {},
  volcada: {}, ratona: {}, bolsas: {}, horno: {}, tanque: {}, aire: {}, escombros: {}, puesto: { tope: 1.15 }, frutas: {}, auto: {}, carro: {},
  tractor: {}, acoplado: {}, pila_fardos: {}, arado: {}, molino_agua: {}, espantapajaros: {}, colmenas: {}, cartel: {}, garita: {},
  tanque_quemado: {}, camion_quemado: {}, helicoptero: {}, ruina: {}, bebedero: {}, erizo: {}, neumaticos: {}, chatarra: {}, cardon: {}, apacheta: {},
};
const { min, max, floor, ceil, hypot } = Math;
const out = {};
let total = 0;
for (const [k, { tope = 1e9 }] of Object.entries(KINDS)) {
  const g = mold(k),
    p = g.attributes.position,
    ix = g.index,
    n = (ix ? ix.count : p.count) / 3,
    tri = [];
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (let t = 0; t < n; t++) {
    const v = [0, 1, 2].map((j) => {
      const i = ix ? ix.getX(t * 3 + j) : t * 3 + j;
      return [p.getX(i), min(tope, p.getY(i)), p.getZ(i)];
    });
    if (v.every((q) => q[1] >= tope)) continue;
    tri.push(v);
    for (const q of v) for (let a = 0; a < 3; a++) (lo[a] = min(lo[a], q[a])), (hi[a] = max(hi[a], q[a]));
  }
  const big = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]),
    c = big < 1.4 ? 0.07 : big < 2.6 ? 0.085 : big < 4 ? 0.1 : 0.13,
    N = [0, 1, 2].map((a) => ceil((hi[a] - lo[a]) / c) + 2),
    at = (x, y, z) => (x * N[1] + y) * N[2] + z,
    cell = new Uint8Array(N[0] * N[1] * N[2]); // 0 vacío, 1 superficie, 2 aire de afuera
  for (const [A, B, C] of tri) {
    const m = max(1, ceil(max(hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]), hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])) / (c * 0.45)));
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= m - i; j++) {
        const u = i / m,
          w = j / m,
          q = [0, 1, 2].map((a) => A[a] + (B[a] - A[a]) * u + (C[a] - A[a]) * w),
          h = at(...q.map((s, a) => 1 + min(N[a] - 3, floor((s - lo[a]) / c))));
        cell[h] = 1;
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
    for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const X = x + a,
        Y = y + b,
        Z = z + d;
      if (X < 0 || Y < 0 || Z < 0 || X >= N[0] || Y >= N[1] || Z >= N[2]) continue;
      const q = at(X, Y, Z);
      if (!cell[q]) (cell[q] = 2), todo.push(q);
    }
  }
  // Se guarda sin el borde de aire, como tiras alternadas de vacío y lleno.
  const runs = [],
    M = N.map((q) => q - 2);
  let on = 0,
    len = 0;
  for (let x = 0; x < M[0]; x++)
    for (let y = 0; y < M[1]; y++)
      for (let z = 0; z < M[2]; z++) {
        const v = cell[at(x + 1, y + 1, z + 1)] === 2 ? 0 : 1;
        if (v === on) len++;
        else runs.push(len), (on = v), (len = 1);
      }
  runs.push(len);
  const bytes = [];
  for (let r of runs) {
    while (r > 127) bytes.push((r & 127) | 128), (r >>= 7);
    bytes.push(r);
  }
  out[k] = `[${c}, ${lo.map((q) => +q.toFixed(3)).join(', ')}, ${M.join(', ')}, '${Buffer.from(bytes).toString('base64')}']`;
  total += bytes.length;
  console.log(k.padEnd(16), M.join('x').padEnd(12), 'cubitos de', c, '·', bytes.length, 'bytes');
}
const text = Object.entries(out).map(([k, v]) => `  ${k}: ${v},`).join('\n');
writeFileSync(new URL('../src/bultos-datos.js', import.meta.url), `// Generado por herramientas/armar_bultos.mjs a partir de los moldes: no editar a mano.\n// Por molde: lado del cubito, esquina (x, y, z), cantidad de cubitos en cada eje y las tiras\n// alternadas de vacío y lleno.\nexport const GRIDS = {\n${text}\n};\n`);
console.log(Math.round(text.length / 1024), 'kB');
