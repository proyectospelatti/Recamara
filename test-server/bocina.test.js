import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { attend } from '../src/portero.js';
import { heavyArmor } from '../src/shared.js';
test('la bocina la toca quien maneja, la oyen todos, no se puede repetir sin parar y el tanque también tiene', () => {
  const m = new Match(),
    got = [],
    ws = () => ({ readyState: 1, bufferedAmount: 0, send: (t) => typeof t === 'string' && got.push(t), close() {} }),
    a = attend(m, ws()),
    b = attend(m, ws());
  a.hear('{"t":"join","name":"Ana","kit":0}');
  b.hear('{"t":"join","name":"Beto","kit":0}');
  const horns = () => got.splice(0).filter((t) => t.includes('"bocina"')).length,
    p = a.client.p,
    car = m.vehicles.find((v) => !v.kind),
    tank = m.vehicles.find((v) => heavyArmor(v)),
    hit = () => (a.hear('{"t":"bocina"}'), horns());
  p.hp = 100;
  assert.equal(hit(), 0, 'a pie no');
  Object.assign(p, { vehicle: car.id, seat: 0 });
  assert.equal(hit(), 2, 'les llega a los dos');
  assert.equal(hit(), 0, 'enseguida no');
  m.time += 1;
  p.seat = 1;
  assert.equal(hit(), 0, 'el acompañante no');
  if (tank) Object.assign(p, { vehicle: tank.id, seat: 0 }), assert.equal(hit(), 2, 'el tanque también');
  m.time += 1;
  car.hp = 0;
  Object.assign(p, { vehicle: car.id, seat: 0 });
  assert.equal(hit(), 0, 'roto no');
});
