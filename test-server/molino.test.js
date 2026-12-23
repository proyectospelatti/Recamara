// El molino del Valle: se entra, se sube la escalera de caracol, se sale al balcón, se tira y se baja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mills, MILL, height, solids } from '../src/map.js';
import { stepPlayer, DT } from '../src/shared.js';
import { obstacleDistance } from '../src/collision.js';
const m = mills[0],
  S = (Math.PI * 2) / MILL.n,
  at = (r, j) => [m.x + r * Math.cos(j * S), m.z + r * Math.sin(j * S)];
const fresh = (x, z, y = height(x, z)) => ({ id: 1, team: 0, x, y, z, yaw: 0, pitch: 0, hp: 100, vehicle: -1, seat: -1, ground: true, vy: 0, pose: 0, gun: 0, kit: 0 });
// Camina hacia cada punto; devuelve si llegó a todos.
function walk(p, path, more = {}) {
  for (const [x, z] of path) {
    let n = 0;
    while (Math.hypot(x - p.x, z - p.z) > 0.22) {
      if (n++ > 240) return `trabado yendo a ${(x - m.x).toFixed(1)},${(z - m.z).toFixed(1)} en ${(p.x - m.x).toFixed(1)},${(p.z - m.z).toFixed(1)} alto ${(p.y - m.y).toFixed(2)}`;
      stepPlayer(p, { f: 1, s: 0, yaw: Math.atan2(-(x - p.x), -(z - p.z)), pitch: 0, ...more }, DT, []);
    }
  }
  return true;
}
const stairs = [];
for (let i = -1; i < MILL.steps; i += 0.5) stairs.push(at(2.85, MILL.first - i * MILL.turn));
const top = MILL.first - (MILL.steps - 1) * MILL.turn,
  up = [at(2.6, top - 2), at(1.3, top - 6), at(1.2, MILL.exit.at + 4), at(2.4, MILL.exit.at)],
  out = [at(3.6, MILL.exit.at), at(4.5, MILL.exit.at)];

test('Se entra por la puerta, se sube y se sale al balcón; y se vuelve a bajar', () => {
  assert.equal(mills.length, 1);
  for (const more of [{}, { sprint: true }]) {
    const p = fresh(...at(6.5, MILL.door.at));
    assert.equal(walk(p, [at(4.6, MILL.door.at), at(2.6, MILL.door.at)], more), true);
    assert.ok(Math.abs(p.y - m.y) < 0.1, 'parado en la planta baja: ' + (p.y - m.y));
    assert.equal(walk(p, stairs, {}), true);
    assert.equal(walk(p, up, {}), true);
    assert.ok(Math.abs(p.y - m.y - MILL.floor) < 0.05, 'piso alto: ' + (p.y - m.y));
    assert.equal(walk(p, out), true);
    assert.ok(Math.abs(p.y - m.y - MILL.floor) < 0.05, 'balcón: ' + (p.y - m.y));
    // Empujar contra el pretil no lo tira.
    for (let i = 0; i < 60; i++) stepPlayer(p, { f: 1, s: 0, sprint: true, yaw: Math.atan2(-Math.cos(MILL.exit.at * S), -Math.sin(MILL.exit.at * S)), pitch: 0 }, DT, []);
    assert.ok(p.y > m.y + MILL.floor - 0.05, 'el pretil lo frena');
    assert.equal(walk(p, [...out].reverse()), true);
    assert.equal(walk(p, [...up].reverse()), true);
    assert.equal(walk(p, [...stairs].reverse()), true);
    assert.equal(walk(p, [at(2.6, MILL.door.at), at(6.5, MILL.door.at)]), true);
    assert.ok(p.y < m.y + 0.3, 'abajo de nuevo');
  }
});
test('Las paredes frenan por todos lados, abajo y arriba', () => {
  for (let j = 0; j < 60; j++) {
    for (const y of [0, MILL.floor]) {
      if (!y && Math.abs(j - MILL.door.at) < 4) continue;
      if (y && Math.abs(j - MILL.exit.at) < 6) continue;
      const p = fresh(...at(y ? 1.6 : 1.7, j), m.y + y);
      for (let i = 0; i < 70; i++) stepPlayer(p, { f: 1, s: 0, yaw: Math.atan2(-Math.cos(j * S), -Math.sin(j * S)), pitch: 0, jump: i % 20 === 5 }, DT, []);
      assert.ok(Math.hypot(p.x - m.x, p.z - m.z) < 3.75, `sector ${j} a ${y}: salió`);
    }
  }
});
test('Desde el balcón y las ventanas se ve y se tira para afuera; la pared tapa', () => {
  const ray = (r, j, y, a) => {
    const [x, z] = at(r, j);
    return obstacleDistance(x, m.y + y, z, Math.cos(a), 0, Math.sin(a), 30);
  };
  assert.ok(ray(4.5, MILL.exit.at, MILL.floor + 1.6, MILL.exit.at * S) > 25, 'balcón parado');
  assert.ok(ray(4.5, MILL.exit.at, MILL.floor + 0.6, MILL.exit.at * S) < 1.2, 'el pretil cubre agachado');
  for (const w of MILL.high) assert.ok(ray(2.2, w.at, MILL.floor + 1.5, w.at * S) > 20, 'ventana alta ' + w.at);
  for (const w of MILL.low) assert.ok(ray(1, w.at, 1.6, w.at * S) > 3.4, 'ventana baja ' + w.at);
  assert.ok(ray(1, 25, 1.6, 25 * S) < 3.2, 'pared');
});
