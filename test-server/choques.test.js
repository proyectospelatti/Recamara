// Las balas pegan donde se ve algo: vehículos sanos, abollados y destruidos, torreta que voló, ruedas
// arrancadas, lonas y paredes que se angostan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { height } from '../src/map.js';
import { axesOf } from '../src/shared.js';
import { vehicleHit } from '../src/targets.js';
import { popped, resting, lostWheels } from '../src/torreta.js';
import { WHEELS } from '../src/vehiculos-datos.js';
import { newVehicle } from '../src/match.js';

const put = (id, kind, x, z, yaw, more = {}) => ({ ...newVehicle({ x, z, yaw, kind }, id), y: height(x, z), ...more });
// Un tiro desde el punto a hacia el punto b, los dos en el marco del vehículo.
function shot(v, a, b) {
  const f = axesOf(v),
    at = (q) => [0, 1, 2].map((i) => f.o[i] + f.X[i] * q[0] + f.Y[i] * q[1] + f.Z[i] * q[2]),
    A = at(a),
    B = at(b),
    l = Math.hypot(...B.map((q, i) => q - A[i]));
  return vehicleHit(v, ...A, ...B.map((q, i) => (q - A[i]) / l), 0).t;
}
const SPOTS = [[0, 20, 0.3], [60, -20, 1.7], [-60, 40, 2.9], [100, 60, 4.4]];

test('el blindado frena donde está su chapa, también inclinado en una ladera', () => {
  for (const [x, z, yaw] of SPOTS) {
    const v = put(4, 1, x, z, yaw);
    assert.ok(Math.abs(shot(v, [8, 1, 0], [0, 1, 0]) - 6.45) < 0.2, 'costado del casco');
    assert.ok(shot(v, [8, 2, 0], [0, 2, 0]) < 7.2, 'torreta');
    assert.equal(shot(v, [8, 2.1, 2.9], [-8, 2.1, 2.9]), Infinity, 'arriba del motor no hay nada');
    assert.equal(shot(v, [8, 3.6, 0], [-8, 3.6, 0]), Infinity, 'por arriba pasa');
    // El caño apunta en el mundo: en una ladera se corre un poco respecto del casco.
    assert.ok(Math.min(...[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((q) => shot(v, [q, 5, -3], [q, 0, -3]))) < 3.5, 'el caño');
  }
});
test('la torreta que voló deja de frenar arriba del casco y frena donde cayó', () => {
  for (const [id, light] of [[4, false], [6, true]])
    for (const [x, z, yaw] of SPOTS) {
      const v = put(id, 1, x, z, yaw, { hp: 0, lost: 1 | (37 << 1), light });
      assert.ok(popped(v));
      assert.equal(shot(v, [8, 2.2, 0], [-8, 2.2, 0]), Infinity, 'ya no está');
      assert.ok(shot(v, [8, 1, 0], [0, 1, 0]) < 7, 'el casco sigue');
      const { o } = resting(v),
        d = Math.hypot(o[0] - x, o[2] - z);
      assert.ok(d > 2.5 && d < 16, 'cae a unos metros: ' + d.toFixed(1));
      assert.ok(o[1] - height(o[0], o[2]) < 1.4 && o[1] > height(o[0], o[2]), 'apoyada en el piso');
      assert.ok(vehicleHit(v, o[0], o[1] + 6, o[2], 0, -1, 0, 0).t < 6.6, 'y para la bala');
    }
  const whole = put(4, 1, 0, 20, 0, { hp: 0, lost: 74 });
  assert.ok(shot(whole, [8, 2, 0], [0, 2, 0]) < 7.3, 'si no voló, sigue en su lugar');
});
test('una rueda arrancada no frena; las otras sí', () => {
  const [wx, wy, wz] = WHEELS.jeep[2];
  const ray = (v) => shot(v, [wx + 3, wy - 0.25, wz], [wx, wy - 0.25, wz]);
  assert.ok(ray(put(0, 0, 0, 20, 0)) < 3);
  assert.ok(ray(put(0, 0, 0, 20, 0, { hp: 0, lost: 0 })) < 3.1);
  assert.ok(ray(put(0, 0, 0, 20, 0, { hp: 0, lost: 4 })) > 3.1);
  for (let i = 0; i < 60; i++) {
    const m = lostWheels(4),
      n = [0, 1, 2, 3].filter((k) => (m >> k) & 1).length;
    assert.ok(n >= 1 && n <= 3 && m < 16);
  }
  assert.equal(lostWheels(0), 0);
});
test('la chapa hundida frena donde quedó', () => {
  const front = (dents) => shot(put(0, 0, 0, 20, 0, { dents }), [0.3, 0.8, -8], [0.3, 0.8, 0]);
  const whole = front([0, 0, 0, 0]);
  assert.ok(front([1, 0, 0, 0]) - whole > 0.35, 'el frente chocado queda más atrás');
  assert.ok(Math.abs(front([0, 1, 0, 0]) - whole) < 0.1, 'la cola chocada no mueve el frente');
});
