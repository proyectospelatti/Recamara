import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { height } from '../src/map.js';
import { WOUND, wrapTime, DT, isTruck, isQuad, GUNNER } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
function scene(pick, seat = 0) {
  const m = new Match();
  m.practice = true;
  const a = m.join(mock(), 'Herido', 0, { role: 0 }, 0),
    foe = m.join(mock(), 'Rival', 0, {}, 1);
  m.phase = 'playing';
  Object.assign(foe.p, { x: 150, z: -60, y: height(150, -60), protect: 0 });
  const v = m.vehicles.find((v) => v.team === 0 && pick(v));
  Object.assign(v, { x: 10, z: -60, y: height(10, -60), yaw: 0, speed: 0 });
  Object.assign(a.p, { x: 10, z: -60, y: height(10, -60), protect: 0, vehicle: v.id, seat });
  v.seats[seat] = a.p.id;
  const step = (s, input = {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) {
      m.input(a, { seq: (a.k = (a.k || 0) + 1), yaw: 0, pitch: 0, f: 0, s: 0, ...input });
      m.tick();
    }
  };
  const hurt = () => ((a.p.hp -= 60), (a.rest = 0), m.gash(a, 60, foe.p));
  return { m, a, v, step, hurt };
}
const jeep = (v) => !v.kind && !isTruck(v) && !isQuad(v);
test('Manejando: se venda con una mano y el auto acelera y dobla igual que siempre', () => {
  const free = scene(jeep),
    tied = scene(jeep);
  tied.hurt();
  tied.step(DT, { bandage: true, f: 1 });
  free.step(DT, { f: 1 });
  assert.ok(tied.a.p.wrap > 0, 'empezó');
  for (const s of [free, tied]) s.step(1.6, { f: 1, s: 0.6 });
  assert.ok(tied.a.p.wrap > 0 && tied.v.speed > 4, 'sigue vendándose a ' + tied.v.speed.toFixed(1) + ' m/s');
  for (const k of ['x', 'z', 'yaw', 'speed', 'steer']) assert.ok(Math.abs(free.v[k] - tied.v[k]) < 1e-6, 'mismo manejo: ' + k);
  tied.step(wrapTime(0, false) - 1.5, { f: 1 });
  assert.deepEqual([tied.a.p.wound, tied.a.p.bandages, tied.a.p.wrap], [0, WOUND.kits[0] - 1, 0]);
});
test('De acompañante, en el cuatri, en la ametralladora y en el tanque también se puede', () => {
  for (const [name, pick, seat] of [['acompañante', jeep, 1], ['cuatri', isQuad, 0], ['ametralladora', isTruck, GUNNER], ['tanque', (v) => v.kind === 1, 0], ['pasajero del tanque', (v) => v.kind === 1, 1]]) {
    const { a, step, hurt } = scene(pick, seat);
    hurt();
    step(DT, { bandage: true });
    assert.ok(a.p.wrap > 0, name + ': empieza');
    step(wrapTime(0, false) + 0.1);
    assert.deepEqual([a.p.wound, a.p.bandages], [0, WOUND.kits[0] - 1], name + ': termina');
  }
});
test('Disparar el cañón o la ametralladora lo corta sin gastar la venda; la tecla también', () => {
  for (const [pick, seat, input] of [[(v) => v.kind === 1, 0, { fire: true }], [(v) => v.kind === 1, 0, { coax: true }], [isTruck, GUNNER, { fire: true }], [jeep, 0, { bandage: true }]]) {
    const { a, step, hurt } = scene(pick, seat);
    hurt();
    step(DT, { bandage: true });
    step(0.5);
    assert.ok(a.p.wrap > 0);
    step(DT, input);
    assert.ok(!a.wrap && a.p.wrap === 0 && a.p.bandages === WOUND.kits[0]);
  }
});
test('Subirse a mitad del vendaje no lo corta; si destruyen el vehículo, sí', () => {
  const { m, a, v, step, hurt } = scene(jeep);
  v.seats[0] = null;
  Object.assign(a.p, { vehicle: -1, seat: -1, x: v.x + 1.8 });
  hurt();
  step(DT, { bandage: true });
  step(0.6);
  const left = a.p.wrap;
  step(DT, { use: true });
  assert.equal(a.p.vehicle, v.id, 'subió');
  step(0.3, { f: 1 });
  assert.ok(a.p.wrap > 0 && a.p.wrap < left, 'sigue');
  m.hurtVehicle(v, 99999, { id: -1, team: 1, kills: 0 });
  assert.ok(!a.wrap && a.p.wrap === 0 && a.p.hp === 0);
});
