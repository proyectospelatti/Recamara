// El suelo dibujado: cerca es exactamente el que se pisa; lejos se corre menos de lo que se nota; nunca se abre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { crearRelieve, cuerda, torsion, CERCA } from '../src/relieve.js';
const { height, ground, CELL } = await import('../src/map.js');
const cols = (2 * ground.x) / CELL + 1,
  rows = (2 * ground.z) / CELL + 1,
  H = new Float32Array(cols * rows);
for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) H[k++] = height(Math.min(i * CELL - ground.x, ground.x - 1e-4), Math.min(j * CELL - ground.z, ground.z - 1e-4));
const R = crearRelieve({ cols, rows, desvio: cuerda(H), alabeo: torsion(H), paso: CELL }),
  K = 1 / 0.001;
const mirar = (x, z) => {
  const [ix, n] = R.elegir((x + ground.x) / CELL, (z + ground.z) / CELL, K);
  return ix.slice(0, n);
};
const puntos = [[-250, 40], [0, 0], [180, -90], [-ground.x, -ground.z], [ground.x - 3, 20]];
test('la malla del suelo no tiene grietas, ni huecos, ni triángulos dados vuelta', () => {
  for (const [x, z] of puntos) {
    const ix = mirar(x, z),
      lados = new Map();
    let area = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const t = [ix[i], ix[i + 1], ix[i + 2]],
        [a, b, c] = t.map((v) => [v % cols, Math.floor(v / cols)]),
        s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      assert.ok(s < 0, 'mira para abajo');
      area -= s / 2;
      for (let q = 0; q < 3; q++) {
        const k = t[q] + '>' + t[(q + 1) % 3];
        assert.ok(!lados.has(k));
        lados.set(k, t);
      }
    }
    assert.equal(area, (cols - 1) * (rows - 1));
    // Todo lado tiene su vecino del otro lado, salvo los del borde del mapa.
    for (const k of lados.keys()) {
      const [a, b] = k.split('>').map(Number);
      if (lados.has(b + '>' + a)) continue;
      const borde = (v) => [v % cols === 0, v % cols === cols - 1, v < cols, v >= cols * (rows - 1)];
      assert.ok(borde(a).some((q, i) => q && borde(b)[i]), 'lado suelto ' + k);
    }
  }
});
test('cerca se ve exactamente el piso que se pisa; lejos se corre menos de lo que se nota', () => {
  for (const [x, z] of puntos) {
    const ix = mirar(x, z);
    let cerca = 0,
      peor = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const P = [0, 1, 2].map((q) => ({ x: (ix[i + q] % cols) * CELL - ground.x, z: Math.floor(ix[i + q] / cols) * CELL - ground.z, y: H[ix[i + q]] }));
      for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.7, 0.2, 0.1], [0.1, 0.2, 0.7]]) {
        const X = a * P[0].x + b * P[1].x + c * P[2].x,
          Z = a * P[0].z + b * P[1].z + c * P[2].z,
          off = Math.abs(a * P[0].y + b * P[1].y + c * P[2].y - height(Math.min(X, ground.x - 1e-4), Math.min(Z, ground.z - 1e-4))),
          d = Math.hypot(X - x, Z - z);
        if (d < CERCA - 10) (cerca = Math.max(cerca, off));
        else peor = Math.max(peor, off / d);
      }
    }
    assert.ok(cerca < 1e-3, 'cerca se corre ' + cerca);
    assert.ok(peor < 0.0032, 'lejos se corre ' + peor);
    console.log('#', x, z, ix.length / 3, 'triángulos de', 2 * (cols - 1) * (rows - 1), 'corrimiento', (peor * 1000).toFixed(2), 'por mil');
    assert.ok(ix.length / 3 < (cols > 400 ? 48000 : 26000));
  }
});
if (!process.env.C17_MAPA)
  for (const mapa of ['quebrada', 'ceniza', 'istmo'])
    test('lo mismo en ' + mapa, () => {
      const { NODE_TEST_CONTEXT, ...env } = process.env,
        r = spawnSync(process.execPath, ['--import', './test-server/binarios.mjs', '--test', fileURLToPath(import.meta.url)], { env: { ...env, C17_MAPA: mapa }, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout);
    });
