// Reaparición de vehículos configurable por tipo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { GARAGE, garageKind, cleanGarage, DT } from '../src/shared.js';
const mock = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
const wait = (m, kind) => {
  const v = m.vehicles.find((q) => garageKind(q) === kind);
  m.hurtVehicle(v, 1e5, { id: -1, team: 1 - v.team, kills: 0 });
  let t = 0;
  while (m.vehicles[v.id].hp <= 0 && t < 400) m.tick(), (t += DT);
  return t;
};
test('Los blindados tardan mucho más que los livianos, y se puede cambiar', () => {
  const m = new Match();
  m.practice = true;
  m.join(mock(), 'Uno', 0, {}, 0);
  m.left = 9999;
  assert.ok(Math.abs(wait(m, 'tank') - GARAGE.tank) < 1.5);
  assert.ok(GARAGE.tank >= 90 && GARAGE.tank > GARAGE.jeep * 2);
  m.setGarage({ jeep: 12 });
  assert.ok(Math.abs(wait(m, 'jeep') - 12) < 1.5);
});
test('Un tipo apagado no aparece, viaja por la red y sigue así en la partida siguiente', () => {
  const m = new Match();
  m.practice = true;
  const a = m.join(mock(), 'Uno', 0, {}, 0);
  m.setGarage({ tank: 0, ifv: 0 });
  const off = (list) => list.filter((v) => v.absent).map((v) => garageKind(v));
  assert.deepEqual(off(m.vehicles).sort(), ['ifv', 'ifv', 'tank', 'tank']);
  assert.equal(decodeState(encodeState(m.state()), new Map()).vehicles.filter((v) => v.absent).length, 4);
  for (let i = 0; i < 300; i++) m.tick();
  assert.equal(off(m.vehicles).length, 4);
  m.reset();
  assert.equal(off(m.vehicles).length, 4);
  m.setGarage({});
  assert.equal(off(m.vehicles).length, 0);
  assert.ok(a);
});
test('Valores raros quedan en límites razonables', () => {
  assert.deepEqual(cleanGarage({ jeep: 'x', quad: -4, truck: 1, tank: 9999, ifv: null }), { quad: 0, jeep: GARAGE.jeep, truck: 5, cargo: GARAGE.cargo, ifv: GARAGE.ifv, tank: 250 });
});
