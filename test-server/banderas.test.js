import test from 'node:test';
import assert from 'node:assert/strict';
import { Cloth, windAt, hoist } from '../src/banderas.js';

const PASO = 1 / 120,
  mastil = { x: 0, z: 0, r: 0.085 };
function flamear(viento, segundos, nu = 19, nv = 11) {
  const c = new Cloth(3, 1.88, nu, nv);
  c.lay(0.1, 7.5, 0, 1, 0);
  for (let i = 0; i < segundos / PASO; i++) c.step(PASO, 0.1, 7.5, 0, viento, 0, mastil);
  return c;
}
const punta = (c) => [c.p[(c.nu - 1) * 3], c.p[(c.nu - 1) * 3 + 1]];

test('la bandera cuelga sin viento y se estira con viento fuerte', () => {
  const calma = punta(flamear(0.5, 8)),
    fuerte = punta(flamear(11, 8));
  assert.ok(calma[0] < 1.2, 'con calma cae al lado del mástil: ' + calma[0]);
  assert.ok(calma[1] < 5.3, 'y para abajo: ' + calma[1]);
  assert.ok(fuerte[0] > 2.6, 'con viento se abre: ' + fuerte[0]);
});
test('la tela no se estira ni se rompe, tampoco con una explosión al lado', () => {
  const c = flamear(8, 3);
  c.blow(1, 6, 1.5, 34, 26);
  for (let i = 0; i < 240; i++) {
    c.step(PASO, 0.1, 7.5, 0, 8, 0, mastil);
    for (let k = 0; k < c.n; k++) {
      const d = Math.hypot(c.p[k * 3] - 0.1, c.p[k * 3 + 1] - 7.5, c.p[k * 3 + 2]);
      assert.ok(d < 4.1, 'una punta se fue a ' + d);
    }
  }
});
test('una bala la cruza donde corresponde, y si pasa lejos no', () => {
  const c = new Cloth(3, 1.88, 19, 11);
  c.lay(0.1, 7.5, 0, 1, 0);
  const k = (5 * 19 + 9) * 3,
    m = { x: c.p[k], y: c.p[k + 1], z: c.p[k + 2] },
    h = c.pierce({ x: m.x, y: m.y, z: 20 }, { x: m.x, y: m.y, z: -20 });
  assert.ok(h && Math.abs(h.u - 0.5) < 0.04 && Math.abs(h.v - 0.5) < 0.04, JSON.stringify(h));
  assert.equal(c.pierce({ x: m.x, y: 12, z: 20 }, { x: m.x, y: 12, z: -20 }), null);
});
test('la bandera sale del avance de la captura: baja la de nadie y sube la del bando', () => {
  assert.deepEqual(hoist(0), { side: -1, up: 1 });
  assert.deepEqual(hoist(1), { side: 1, up: 1 });
  assert.deepEqual(hoist(-1), { side: 0, up: 1 });
  assert.equal(hoist(-0.25).side, -1);
  assert.equal(hoist(-0.75).side, 0);
  assert.ok(Math.abs(hoist(0.5001).up) < 0.01 && Math.abs(hoist(0.4999).up) < 0.01);
});
test('el viento tiene calmas y ráfagas dentro de lo razonable', () => {
  let min = 99,
    max = 0;
  for (let t = 0; t < 900; t += 0.1) {
    const { speed } = windAt(t);
    min = Math.min(min, speed);
    max = Math.max(max, speed);
  }
  assert.ok(min > 0.5 && min < 2.5 && max > 8 && max < 14, min + ' a ' + max);
});
