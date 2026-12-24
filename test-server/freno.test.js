import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { encodeState, decodeState } from '../src/codec.js';
import { height } from '../src/map.js';
import { DT, stepVehicle, clearVehicle } from '../src/shared.js';

// Recta despejada del mapa para probar sin chocar (90 m hacia -z).
function openSpot() {
  for (let x = -200; x <= 200; x += 10)
    for (let z = -200; z <= 200; z += 10) {
      let ok = true;
      for (let d = 0; d < 90 && ok; d += 1.5) ok = clearVehicle({ id: 0, kind: 0 }, x, z - d, 0, []);
      if (ok) return { x, z };
    }
  throw new Error('sin lugar libre');
}
const spot = openSpot();
const car = (o = {}) => ({ id: 0, kind: 0, x: spot.x, z: spot.z, y: height(spot.x, spot.z), yaw: 0, speed: 22, steer: 0, hp: 500, ...o });
const drive = (v, input, seconds) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) stepVehicle(v, typeof input === 'function' ? input(t) : input, DT, []);
  return v;
};

test('Freno de mano: sin tocarlo se maneja igual que antes (sin derrape)', () => {
  const v = drive(car(), (t) => ({ f: 1, s: t < 1 ? 1 : -0.4 }), 2.5);
  assert.ok(Math.abs(v.slip || 0) < 0.12, 'va derecho: ' + v.slip);
  assert.equal(v.hand, false);
});

test('Freno de mano: en recta frena con las traseras trabadas, sin girar', () => {
  const v = drive(car(), { hand: true }, 5);
  assert.ok(Math.abs(v.speed) < 0.4, 'quieto: ' + v.speed);
  assert.ok(Math.abs(v.yaw) < 0.2, 'derecho: ' + v.yaw);
  const went = spot.z - v.z;
  // Más largo que el freno de pie y más corto que dejarlo rodar.
  assert.ok(went > 25 && went < 55, 'frenó en ' + went.toFixed(1) + ' m');
  // Con el acelerador a fondo no tracciona.
  const w = drive(car({ speed: 10 }), { hand: true, f: 1 }, 1);
  assert.ok(w.speed < 7.5, 'sigue frenando: ' + w.speed);
});

test('Freno de mano: tirón doblando hace un giro cerrado con la cola suelta y se endereza al soltar', () => {
  const v = car();
  let most = 0;
  drive(v, (t) => {
    most = Math.max(most, Math.abs(v.slip || 0));
    return { s: t < 1.2 ? 1 : 0, hand: t < 1.2 };
  }, 1.2);
  const turned = Math.abs(v.yaw) * 57.3;
  assert.ok(turned > 85, 'giró ' + turned.toFixed(0) + '°');
  assert.ok(most > 0.6, 'derrapó ' + (most * 57.3).toFixed(0) + '°');
  // Al soltar las ruedas agarran de nuevo y sale acelerando derecho.
  drive(v, { f: 1 }, 4.5);
  assert.ok(Math.abs(v.slip) < 0.25, 'enderezado: ' + v.slip);
  assert.ok(v.speed > 7, 'acelera: ' + v.speed);
});

test('Freno de mano: el cuatriciclo también derrapa y el blindado se clava sin girar', () => {
  const q = drive(car({ id: 8, quad: true, speed: 25 }), (t) => ({ s: -1, hand: t < 0.8 }), 0.8);
  assert.ok(Math.abs(q.yaw) > 0.7, 'giró ' + q.yaw);
  const a = drive(car({ kind: 1, speed: 12, hp: 1800 }), { f: 1, s: 1, hand: true }, 2);
  assert.ok(Math.abs(a.speed) < 0.05, 'clavado: ' + a.speed);
  assert.ok(Math.abs(a.yaw) < 0.08, 'sin girar: ' + a.yaw);
});

test('Freno de mano: llega al servidor, se ve en la red y lo usa quien maneja', () => {
  const m = new Match();
  const mock = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
  const a = m.join(mock(), 'Chofer');
  const v = m.vehicles.find((v) => v.kind === 0 && v.team === a.p.team);
  Object.assign(a.p, { x: v.x, z: v.z + 2.8, y: height(v.x, v.z + 2.8), protect: 0 });
  m.input(a, { seq: a.serial + 1, yaw: a.p.yaw, pitch: a.p.pitch, use: true });
  m.tick();
  assert.equal(v.seats[0], a.p.id);
  while (a.p.trip > 0) m.tick();
  Object.assign(v, { x: spot.x, z: spot.z, y: height(spot.x, spot.z), yaw: 0, speed: 20 });
  for (let i = 0; i < 18; i++) {
    m.input(a, { seq: a.serial + 1, yaw: a.p.yaw, pitch: a.p.pitch, s: 1, hand: true });
    m.tick();
  }
  assert.equal(v.hand, true);
  assert.ok(Math.abs(v.slip) > 0.2);
  const back = decodeState(new Uint8Array(encodeState(m.state())), new Map()).vehicles.find((w) => w.id === v.id);
  assert.equal(back.hand, true);
  assert.ok(Math.abs(back.slip - v.slip) < 0.02);
  // Un valor que no sea true no cuenta como freno de mano.
  m.input(a, { seq: a.serial + 1, yaw: a.p.yaw, pitch: a.p.pitch, hand: 'sí' });
  m.tick();
  assert.equal(v.hand, false);
});
