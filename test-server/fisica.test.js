// Física de los vehículos: suspensión, motor en las subidas, saltos, vuelcos, choques según el peso y red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height, bounds } from '../src/map.js';
import { DT, stepVehicle, clearVehicle, overturned, rightUp, RIGHT, mayBoard } from '../src/shared.js';

const KINDS = { jeep: { id: 0, kind: 0 }, quad: { id: 8, kind: 0, quad: true }, truck: { id: 10, kind: 0, truck: true }, cargo: { id: 90, kind: 0, cargo: true }, ifv: { id: 6, kind: 1, light: true }, tank: { id: 2, kind: 1 } };
// Un claro lo más llano posible: libre 30 m para adelante y 16 para atrás.
const spot = (() => {
  let best = null;
  for (let x = -260; x <= 260; x += 6)
    for (let z = -200; z <= 200; z += 6) {
      let ok = true;
      for (let b = -34; b <= 16 && ok; b += 2) ok = clearVehicle({ id: 77, kind: 0, team: 0 }, x, z + b, 0, []) && clearVehicle({ id: 77, kind: 0, team: 0 }, x + 3, z + b, 0, []) && clearVehicle({ id: 77, kind: 1, team: 0 }, x, z + b, 0, []);
      if (!ok) continue;
      const rough = Math.abs(height(x, z - 30) - height(x, z)) + Math.abs(height(x, z + 12) - height(x, z)) + Math.abs(height(x + 5, z) - height(x - 5, z));
      if (!best || rough < best.rough) best = { x, z, rough };
    }
  return best;
})();
const make = (kind, o = {}) => ({ ...KINDS[kind], team: 0, hp: 500, x: spot.x, z: spot.z, y: height(spot.x, spot.z), yaw: 0, speed: 0, steer: 0, ...o });
const run = (v, input, s, others = []) => {
  for (let i = 0; i < Math.round(s / DT); i++) stepVehicle(v, input, DT, others);
  return v;
};

test('Quieto se queda quieto: no patina, no vibra y deja de gastar cuentas', () => {
  for (const kind of Object.keys(KINDS)) {
    const v = run(make(kind), {}, 0.1);
    v.awake = true;
    const { x, y, z } = v;
    run(v, {}, 4);
    assert.ok(Math.hypot(v.x - x, v.z - z) < 0.25 && Math.abs(v.y - y) < 0.06, kind + ' se movió ' + Math.hypot(v.x - x, v.z - z).toFixed(3));
    assert.equal(v.awake, false, kind + ' no se duerme');
  }
});

test('Cada uno acelera según su motor y su peso', () => {
  const at = (kind) => run(make(kind), { f: 1 }, 2.2).speed;
  const [quad, jeep, cargo, tank] = ['quad', 'jeep', 'cargo', 'tank'].map(at);
  assert.ok(quad > jeep && jeep > cargo && cargo > tank, [quad, jeep, cargo, tank].map((q) => q.toFixed(1)).join(' '));
  assert.ok(jeep > 8 && tank > 3);
});

test('Cuesta arriba le cuesta: la misma arrancada rinde menos que en bajada', () => {
  // La ladera más pareja del mapa.
  let best = null;
  for (let x = -bounds.x + 60; x < bounds.x - 60; x += 12)
    for (let z = -bounds.z + 60; z < bounds.z - 60; z += 12) {
      const up = height(x, z - 14) - height(x, z + 14);
      if (up / 28 < 0.12 || up / 28 > 0.34) continue;
      let ok = true;
      for (let d = -26; d <= 26 && ok; d += 2) ok = clearVehicle({ id: 77, kind: 0, team: 0 }, x, z + d, 0, []);
      if (ok && (!best || up > best.up)) best = { x, z, up };
    }
  assert.ok(best, 'hay una ladera libre');
  const go = (yaw) => run(make('cargo', { x: best.x, z: best.z, yaw }), { f: 1 }, 2).speed;
  const up = go(0),
    down = go(Math.PI);
  assert.ok(up < down * 0.8, 'subiendo ' + up.toFixed(1) + ', bajando ' + down.toFixed(1));
});

test('Salta: sale disparado hacia arriba, vuela, cae y sigue sobre las ruedas', () => {
  const v = run(make('jeep', { speed: 14 }), { f: 1 }, 0.1);
  v.vy = 5;
  let air = 0,
    top = 0;
  for (let i = 0; i < 90; i++) {
    stepVehicle(v, { f: 1 }, DT, []);
    air = Math.max(air, v.air);
    top = Math.max(top, v.y - height(v.x, v.z));
  }
  assert.ok(air > 0.5 && top > 0.8, 'voló ' + air.toFixed(2) + ' s a ' + top.toFixed(2) + ' m');
  assert.ok(!overturned(v) && v.y - height(v.x, v.z) < 0.3 && Math.abs(v.speed) > 5, 'cayó bien');
});

test('Se vuelca, nadie se puede subir así, y se lo da vuelta', () => {
  const v = run(make('jeep'), {}, 0.1);
  Object.assign(v, { vy: 4.2, wz: 3.4, awake: true });
  run(v, {}, 5);
  if (!overturned(v)) Object.assign(v, { roll: Math.PI, y: height(v.x, v.z) + 1.8, awake: true }), run(v, {}, 3);
  assert.ok(overturned(v), 'quedó volcado: ' + v.roll.toFixed(2));
  assert.equal(mayBoard({ team: 0 }, { ...v, seats: [null, null] }), false);
  assert.ok(rightUp(v));
  run(v, {}, RIGHT + 1.5);
  assert.ok(!overturned(v) && Math.abs(v.y - height(v.x, v.z)) < 0.3, 'otra vez sobre las ruedas');
});

test('En un choque manda el peso: el tanque corre al jeep, el jeep casi no mueve al tanque', () => {
  const hit = (a, b) => {
    const one = make(a, { speed: 10 }),
      two = make(b, { id: 5, z: spot.z - 12, yaw: Math.PI / 2, ...(b === 'tank' ? { id: 3 } : {}) });
    const z = two.z;
    for (let i = 0; i < 45; i++) {
      stepVehicle(one, { f: 1 }, DT, [two]);
      stepVehicle(two, {}, DT, [one]);
    }
    return { moved: Math.abs(two.z - z), left: Math.abs(one.speed), one, two };
  };
  const big = hit('tank', 'jeep'),
    small = hit('jeep', 'tank');
  assert.ok(big.moved > 2, 'el jeep se corrió ' + big.moved.toFixed(2) + ' m');
  assert.ok(small.moved < 0.6, 'el tanque se corrió ' + small.moved.toFixed(2) + ' m');
  assert.ok(big.left > small.left, 'el tanque sigue de largo');
});

test('Una explosión al lado sacude a un liviano y apenas toca al tanque', () => {
  const m = new Match();
  const jeep = m.vehicles.find((v) => v.kind === 0 && v.id < 4),
    tank = m.vehicles.find((v) => v.kind === 1 && !v.light && v.id !== 6 && v.id !== 7);
  m.shove(jeep, jeep.x + 2, jeep.y, jeep.z, 4);
  m.shove(tank, tank.x + 3, tank.y, tank.z, 4);
  assert.ok(jeep.vy > 2 && jeep.awake, 'el jeep salta: ' + jeep.vy);
  assert.ok((tank.vy || 0) < 0.6, 'el tanque ni se entera: ' + tank.vy);
});

test('Inclinación y velocidad viajan por la red y el que maneja sigue la misma cuenta', () => {
  const m = new Match();
  const v = m.vehicles.find((q) => q.kind === 0 && q.id < 4);
  Object.assign(v, { x: spot.x, z: spot.z, y: height(spot.x, spot.z), yaw: 0.4, speed: 9 });
  run(v, { f: 1, s: 0.5 }, 0.8);
  assert.ok(v.awake);
  const back = decodeState(encodeState(m.state())).vehicles.find((q) => q.id === v.id);
  assert.ok(Math.abs(back.pitch - v.pitch) < 1e-3 && Math.abs(back.roll - v.roll) < 1e-3 && Math.abs(back.vz - v.vz) < 0.01 && Math.abs(back.wy - v.wy) < 0.001);
  // Medio segundo más de cada lado: tienen que terminar en el mismo lugar.
  const mine = { ...back };
  run(mine, { f: 1, s: 0.5 }, 0.5);
  run(v, { f: 1, s: 0.5 }, 0.5);
  assert.ok(Math.hypot(mine.x - v.x, mine.y - v.y, mine.z - v.z) < 0.06, 'se separaron ' + Math.hypot(mine.x - v.x, mine.z - v.z).toFixed(3) + ' m');
  // Dormidos ocupan poco y no traen velocidad.
  const other = decodeState(encodeState(m.state())).vehicles.find((q) => q.id !== v.id && !q.absent);
  assert.equal(other.awake, false);
  assert.equal(other.vx, 0);
});
