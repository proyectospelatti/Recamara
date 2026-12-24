import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage } from '../src/codec.js';
import { height, bases } from '../src/map.js';
import { LAUNCHER, LMG, ROCKET, WEAPONS, loadoutOf, eyeHeight } from '../src/shared.js';

const mock = () => ({
  readyState: 1,
  bufferedAmount: 0,
  events: [],
  send(data) {
    this.events.push(typeof data === 'string' ? JSON.parse(data) : readMessage(new Uint8Array(data), new Map()));
  },
  close() {},
});
function arena() {
  const m = new Match();
  const a = m.join(mock(), 'A', 0, { role: 2 }),
    b = m.join(mock(), 'B', 0, { role: 0 });
  for (let i = 0; i < 2; i++) m.tick();
  return { m, a, b };
}
const place = (v, x, z, yaw) => Object.assign(v, { x, z, y: height(x, z), yaw, ty: 0, tp: 0, speed: 0 });
// Soldado a pie con el lanzacohetes, apuntando a un punto.
function shooter(m, c, x, z) {
  Object.assign(c.p, { x, z, y: height(x, z), vehicle: -1, seat: -1, hp: 100, rise: 0, reload: 0, ads: true, moving: false, ground: true, protect: 0 });
  c.switchAt = 0;
  m.changeGun(c, LAUNCHER);
  assert.equal(c.p.gun, LAUNCHER);
}
function fireAt(m, c, tx, ty, tz) {
  const p = c.p,
    ex = tx - p.x,
    ez = tz - p.z,
    flat = Math.hypot(ex, ez),
    drop = ROCKET.gravity / (2 * ROCKET.speed ** 2);
  p.yaw = Math.atan2(-ex, -ez);
  p.pitch = Math.atan2(ty - (p.y + eyeHeight(p)) + drop * flat * flat, flat);
  Object.assign(p, { reload: 0, rise: 0, ground: true, moving: false, ads: true });
  if (!p.ammo) p.ammo = 1;
  c.shot = 0;
  c.input = { ...(c.input || {}), vt: undefined };
  m.fire(c);
  for (let i = 0; i < 90; i++) m.tick();
}

test('Lanzacohetes: solo el apoyo lo lleva, con dos cohetes por vida', () => {
  assert.equal(WEAPONS[LAUNCHER].rocket, true);
  assert.ok(loadoutOf(LMG, 4, 2).includes(LAUNCHER));
  assert.ok(!loadoutOf(1, 4, 0).includes(LAUNCHER));
  assert.ok(!loadoutOf(2, 4, 1).includes(LAUNCHER));
  assert.ok(!loadoutOf(8, 4, 3).includes(LAUNCHER));
  const { m, a } = arena();
  shooter(m, a, 86, -60);
  assert.equal(a.p.ammo + a.p.reserve, 2);
});

test('Lanzacohetes: de costado perfora el tanque y con cuatro cohetes lo destruye; de frente el glacis aguanta', () => {
  const { m, a, b } = arena();
  const foe = m.vehicles.find((v) => v.kind === 1 && v.team === b.p.team && !v.light);
  shooter(m, a, 86, -60);
  place(foe, 86, -120, Math.PI / 2);
  foe.hp = 1800;
  let shots = 0;
  const results = [];
  while (foe.hp > 0 && shots < 8) {
    a.ws.events.length = 0;
    fireAt(m, a, foe.x, foe.y + 1.0, foe.z);
    shots++;
    const e = a.ws.events.find((e) => e.kind === 'plate');
    assert.ok(e, 'el cohete llega a la chapa: ' + JSON.stringify(a.ws.events.find((e) => e.kind === 'rocket')) + ' ' + JSON.stringify({ x: a.p.x, y: a.p.y, z: a.p.z, gun: a.p.gun, ammo: a.p.ammo, rise: a.p.rise, hp: a.p.hp, shots }));
    results.push(e.res);
    place(foe, 86, -120, Math.PI / 2);
  }
  assert.ok(results.every((r) => r === 2), 'de costado perfora siempre');
  // Sin detonar la munición hacen falta 4 (o 3 con suerte); detonarla lo termina antes.
  const detonated = a.ws.events.some((e) => e.kind === 'plate' && e.ammo);
  assert.ok(shots <= 4 && (shots >= 3 || detonated), 'cohetes para destruir el tanque de costado: ' + shots);
  // De frente, al glacis: nunca perfora.
  for (let i = 0; i < 12; i++) {
    place(foe, 86, -120, Math.PI);
    foe.hp = 1800;
    a.ws.events.length = 0;
    fireAt(m, a, foe.x, foe.y + 1.3, foe.z);
    const e = a.ws.events.find((e) => e.kind === 'plate');
    assert.ok(e && e.plate === 0 && e.res !== 2, 'el glacis aguanta');
    assert.ok(foe.hp >= 1800 - 60, 'apenas daña: ' + (1800 - foe.hp));
  }
});

test('Lanzacohetes: un cohete destruye el 4×4 y el daño llega cuando llega el cohete', (t) => {
  const { m, a, b } = arena();
  const jeep = m.vehicles.find((v) => v.kind === 0 && !v.quad && v.team === b.p.team);
  shooter(m, a, 86, -60);
  place(jeep, 86, -150, Math.PI / 2);
  const p = a.p,
    ex = jeep.x - p.x,
    ez = jeep.z - p.z;
  const flat = Math.hypot(ex, ez);
  p.yaw = Math.atan2(-ex, -ez);
  p.pitch = Math.atan2(jeep.y + 0.9 - (p.y + eyeHeight(p)) + (ROCKET.gravity / (2 * ROCKET.speed ** 2)) * flat * flat, flat);
  Object.assign(p, { ammo: 1, reload: 0 });
  a.shot = 0;
  // Esta prueba mide el tiempo de vuelo de un impacto directo. Sin dispersión aleatoria.
  const random = t.mock.method(Math, 'random', () => 0, { times: 2 });
  m.fire(a);
  random.mock.restore();
  const ev = a.ws.events.find((e) => e.kind === 'rocket');
  assert.ok(ev && ev.fly > 0.6, 'vuela unos ' + ev?.fly + ' s');
  m.tick();
  assert.ok(jeep.hp > 0, 'todavía en vuelo');
  for (let i = 0; i < 60; i++) m.tick();
  assert.equal(jeep.hp, 0);
});

test('Lanzacohetes: a menos de 12 m no se arma, y desde un vehículo no se puede disparar', () => {
  const { m, a, b } = arena();
  const jeep = m.vehicles.find((v) => v.kind === 0 && !v.quad && v.team === b.p.team);
  shooter(m, a, 86, -60);
  place(jeep, 86, -68, Math.PI / 2);
  jeep.hp = 450;
  a.ws.events.length = 0;
  fireAt(m, a, jeep.x, jeep.y + 0.8, jeep.z);
  const ev = a.ws.events.find((e) => e.kind === 'rocket');
  assert.equal(ev.end, 2, 'no se arma');
  assert.ok(!a.ws.events.some((e) => e.kind === 'blast'), 'no explota');
  assert.ok(jeep.hp >= 450 - ROCKET.dud, 'solo el golpe');
  // Sentado en un vehículo no dispara cohetes.
  a.p.vehicle = jeep.id;
  a.p.seat = 1;
  a.p.ammo = 1;
  a.shot = 0;
  a.ws.events.length = 0;
  m.fire(a);
  assert.ok(!a.ws.events.some((e) => e.kind === 'rocket'));
});

test('Lanzacohetes: guardado, se repone en la base', () => {
  const { m, a } = arena();
  shooter(m, a, 86, -60);
  a.p.ammo = 0;
  a.p.reserve = 0;
  a.switchAt = 0;
  m.changeGun(a, LMG);
  assert.equal(a.inventory[LAUNCHER].ammo, 0);
  // Volver a la base y esperar el reabastecimiento.
  const base = m.vehicles; // solo para no dejar sin uso
  assert.ok(base);
  a.p.x = bases[a.p.team].x;
  a.p.z = 0;
  a.p.y = height(a.p.x, a.p.z);
  for (let i = 0; i < 120; i++) m.tick();
  assert.ok(a.inventory[LAUNCHER].ammo + a.inventory[LAUNCHER].reserve >= 1);
});
