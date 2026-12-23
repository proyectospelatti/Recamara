// Bots en casas, giro de los acompañantes, forma de los vehículos y mira de las armas montadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { houses, postsNear, doorFor, stepIn, houseAt } from '../src/refugio.js';
import { stepPlayer, seatArc, inArc, clampSeat, hmgSight, gunYaw, gunPitch, axesOf, HMG } from '../src/shared.js';
import { tickDoors } from '../src/openings.js';
import { height } from '../src/map.js';
import { vehicleHit } from '../src/targets.js';

test('a cada ventana de planta baja se llega caminando desde la puerta, y se sale', () => {
  let seen = 0;
  for (const h of houses)
    for (const w of postsNear(h.x, h.z, 14).filter((q) => q.h === h)) {
      const d = doorFor(h, h.x, h.z + 20, w.x, w.z, false)?.door;
      assert.ok(d, 'ventana sin puerta');
      const p = { id: 1, x: d.ox, z: d.oz, y: height(d.ox, d.oz), vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, hp: 100, ground: true, gun: 0 };
      for (const [x, z] of [[w.x, w.z], [d.ox, d.oz]]) {
        for (let k = 0; k < 420 && Math.hypot(x - p.x, z - p.z) > 0.35; k++) {
          const s = stepIn(h, p.x, p.z, x, z);
          assert.ok(s, 'sin camino adentro');
          tickDoors([p], [p], 1 / 30, () => {});
          stepPlayer(p, { f: 1, s: 0, yaw: Math.atan2(-(s.x - p.x), -(s.z - p.z)), pitch: 0 }, 1 / 30);
        }
        assert.ok(Math.hypot(x - p.x, z - p.z) <= 0.35, `trabado en la casa (${h.x}, ${h.z})`);
      }
      seen++;
    }
  assert.ok(seen > 100);
  assert.equal(houseAt(houses[0].x, houses[0].z, houses[0].y), houses[0]);
});
test('el acompañante no gira el arma a través del vehículo', () => {
  const jeep = { id: 0, kind: 0, yaw: 2.9 };
  assert.equal(seatArc(jeep, 0), null);
  for (const seat of [1, 2, 3])
    for (let a = -3; a < 3; a += 0.1) {
      const yaw = clampSeat(jeep, seat, jeep.yaw + a);
      assert.ok(inArc(jeep, seat, yaw + (inArc(jeep, seat, yaw) ? 0 : 1e-9)) || inArc(jeep, seat, yaw - 1e-9));
      if (inArc(jeep, seat, jeep.yaw + a)) assert.equal(yaw, jeep.yaw + a);
    }
});
test('la bala pasa por donde el cuatriciclo se ve vacío y pega donde hay chapa', () => {
  const v = { id: 8, kind: 0, x: 0, z: 20, yaw: 0, hp: 100, y: height(0, 20) },
    f = axesOf(v),
    at = (x, y, z) => [0, 1, 2].map((i) => f.o[i] + f.X[i] * x + f.Y[i] * y + f.Z[i] * z),
    side = (y, z) => vehicleHit(v, ...at(6, y, z), -f.X[0], -f.X[1], -f.X[2], 0).t;
  assert.ok(side(0.4, 0.66) < 6 && side(0.4, -0.66) < 6, 'ruedas');
  assert.equal(side(1.75, 0), Infinity);
  assert.equal(side(0.06, 0), Infinity);
});
test('en una ladera el alza de la ametralladora coincide con la línea de tiro', () => {
  for (const [id, kind] of [[10, 0], [4, 1]])
    for (let i = 0; i < 30; i++) {
      const v = { id, kind, x: -150 + i * 9, z: 60 - i * 4, yaw: i * 0.5, ty: i * 0.9, tp: 0.05, gy: 0.7 * i, gp: -0.1, hp: 9 };
      v.y = height(v.x, v.z);
      const s = hmgSight(v), f = axesOf(v), d = [s.d.x, s.d.y, s.d.z], k = f.Y[0] * d[0] + f.Y[1] * d[1] + f.Y[2] * d[2],
        up = f.Y.map((q, j) => q - d[j] * k), l = Math.hypot(...up), e = [s.x, s.y, s.z], o = [s.pivot.x, s.pivot.y, s.pivot.z];
      const off = e.map((q, j) => q - o[j] - (up[j] / l) * HMG.up + d[j] * HMG.back);
      assert.ok(Math.hypot(...off) < 1e-6);
      assert.ok(Number.isFinite(gunYaw(v) + gunPitch(v)));
    }
});
