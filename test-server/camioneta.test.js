import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { readMessage, encodeState, decodeState } from '../src/codec.js';
import { height, solids } from '../src/map.js';
import { HMG, HMG_UP, GUNNER, isTruck, isQuad, seatCount, kindOf, hmgSight, hmgFloor, mans, stepVehicle, clearVehicle, inBase, DT } from '../src/shared.js';
import { soldierHit, vehicleHit } from '../src/targets.js';

const mock = () => ({
  readyState: 1,
  bufferedAmount: 0,
  events: [],
  send(d) {
    this.events.push(typeof d === 'string' ? JSON.parse(d) : readMessage(new Uint8Array(d), new Map()));
  },
  close() {},
});
// Un lugar llano y despejado para que ninguna pared ni loma tape los tiros de la prueba.
function clearing() {
  let best = null;
  for (let x = -300; x <= 300; x += 8)
    for (let z = -230; z <= 230; z += 8) {
      if (!clearVehicle({ id: 10, kind: 0, truck: true, team: 0 }, x, z, 0) || inBase({ x, z }, 0, 40) || inBase({ x, z }, 1, 40)) continue;
      let bad = 0;
      const h = height(x, z);
      for (let a = 0; a < 6.28; a += 0.4) for (let r = 4; r <= 44; r += 5) bad += Math.abs(height(x + Math.cos(a) * r, z + Math.sin(a) * r) - h);
      for (const b of solids) if (Math.hypot(b.x - x, b.z - z) < 46) bad += 6;
      if (!best || bad < best.bad) best = { x, z, bad };
    }
  return best;
}
const site = clearing();
function scene() {
  const m = new Match();
  m.practice = true;
  m.luck = () => 1; // sin noqueos: esta prueba mira solo la puntería
  const gunner = m.join(mock(), 'Artillero', 0, {}, 0),
    driver = m.join(mock(), 'Chofer', 0, {}, 0),
    foe = m.join(mock(), 'Rival', 0, {}, 1);
  m.phase = 'playing';
  const v = m.vehicles.find((w) => isTruck(w) && w.team === 0);
  for (const w of m.vehicles) if (w !== v && Math.hypot(w.x - site.x, w.z - site.z) < 70) (w.x = -390), (w.z = 270);
  Object.assign(v, { x: site.x, z: site.z, y: height(site.x, site.z), yaw: 0, speed: 0, seats: [driver.p.id, gunner.p.id, null] });
  Object.assign(driver.p, { vehicle: v.id, seat: 0, protect: 0 });
  Object.assign(gunner.p, { vehicle: v.id, seat: GUNNER, protect: 0 });
  let seq = 0;
  const step = (input = {}, other = {}) => {
    seq++;
    m.input(gunner, { seq, yaw: gunner.p.yaw, pitch: gunner.p.pitch, ...input });
    m.input(driver, { seq, yaw: 0, pitch: 0, ...other });
    m.input(foe, { seq, yaw: 0, pitch: 0 });
    m.tick();
  };
  const place = (p, a, r) => Object.assign(p, { x: v.x - Math.sin(a) * r, z: v.z - Math.cos(a) * r, y: height(v.x - Math.sin(a) * r, v.z - Math.cos(a) * r), hp: 100, down: false, respawn: 0, protect: 0, vehicle: -1, seat: -1 });
  const look = (p, dy = 1) => {
    const s = hmgSight(v);
    return { yaw: Math.atan2(s.x - p.x, s.z - p.z), pitch: Math.atan2(p.y + dy - s.y, Math.hypot(p.x - s.x, p.z - s.z)) };
  };
  return { m, gunner, driver, foe, v, step, place, look };
}

test('Hay una camioneta por bando, con tres asientos, y viaja entera por la red', () => {
  const { m, v, gunner, driver } = scene();
  const all = m.vehicles.filter(isTruck);
  assert.deepEqual(all.map((w) => w.team), [0, 1]);
  assert.equal(seatCount(v), 3);
  assert.ok(!isQuad(v) && kindOf(v).name === 'truck');
  v.ty = -2.1;
  v.tp = 0.3;
  const d = decodeState(encodeState(m.state()), new Map()).vehicles;
  assert.equal(d.length, 12);
  const got = d[v.id];
  assert.ok(isTruck(got));
  assert.deepEqual(got.seats, [driver.p.id, gunner.p.id, null]);
  assert.ok(Math.abs(got.ty + 2.1) < 0.01 && Math.abs(got.tp - 0.3) < 0.01);
  // Los demás no cambiaron de cantidad de asientos.
  assert.deepEqual(d.map((w) => w.seats.length), [4, 4, 4, 4, 3, 3, 2, 2, 2, 2, 3, 3]);
});

test('La pesada pega donde marca el alza, en todo el giro', () => {
  const { m, v, foe, step, place, look } = scene();
  for (let k = 0; k < 8; k++) {
    place(foe.p, (k * Math.PI) / 4, 30);
    v.heat = 0;
    v.hot = false;
    let n = 0;
    for (; n < 75 && foe.p.hp > 0; n++) step({ ...look(foe.p), fire: n > 18 });
    assert.ok(foe.p.hp <= 0, 'rumbo ' + k * 45 + '°');
    assert.ok(v.hp === kindOf(v).hp, 'no se lastima a sí misma');
  }
  const kill = m.clients.get(foe.p.id).ws.events.filter((e) => e.t === 'event' && e.kind === 'kill').at(-1);
  assert.equal(kill?.weapon, 5);
});

test('Cadencia, calor y enfriamiento de la pesada', () => {
  const { gunner, v, step } = scene();
  const shots = () => gunner.ws.events.filter((e) => e.kind === 'shot' && e.gun === 9).length;
  for (let i = 0; i < 60; i++) step({ yaw: 0, pitch: 0.3, fire: true });
  const rpm = shots() * 30;
  assert.ok(Math.abs(rpm - HMG.rpm) <= 45, 'tiros por minuto: ' + rpm);
  let t = 60;
  while (!v.hot && t < 400) step({ yaw: 0, pitch: 0.3, fire: true }), t++;
  assert.ok(v.hot && t * DT > 4 && t * DT < 9, 'se recalienta a los ' + (t * DT).toFixed(1) + ' s');
  const at = shots();
  for (let i = 0; i < 30; i++) step({ yaw: 0, pitch: 0.3, fire: true });
  assert.equal(shots(), at, 'recalentada no tira');
  for (let i = 0; i < 130; i++) step({ yaw: 0, pitch: 0.3 });
  assert.ok(!v.hot && v.heat < 0.2);
  assert.ok(gunner.ws.events.some((e) => e.kind === 'coaxHeat' && e.hot), 'el artillero recibe el aviso');
  for (let i = 0; i < 6; i++) step({ yaw: 0, pitch: 0.3, fire: true });
  assert.ok(shots() > at, 'vuelve a tirar');
});

test('El caño no atraviesa la cabina ni pasa sus topes', () => {
  const { v, step } = scene();
  for (let i = 0; i < 40; i++) step({ yaw: v.yaw, pitch: -1.3 });
  assert.ok(Math.abs(v.tp - hmgFloor(0)) < 0.01, 'adelante apenas baja');
  for (let i = 0; i < 40; i++) step({ yaw: v.yaw + Math.PI / 2, pitch: -1.3 });
  assert.ok(v.tp < -0.45, 'al costado baja');
  for (let i = 0; i < 40; i++) step({ yaw: v.yaw, pitch: -1.3 });
  assert.ok(v.tp > -0.12, 'al volver al frente se levanta sola');
  for (let i = 0; i < 60; i++) step({ yaw: v.yaw, pitch: 1.3 });
  assert.ok(Math.abs(v.tp - HMG_UP) < 0.01);
});

test('Al artillero se le pega en el cuerpo; a los de la cabina, solo por la ventanilla', () => {
  const { v, gunner, driver, step } = scene();
  step();
  const p = gunner.p;
  assert.ok(mans(p) && !mans(driver.p));
  const from = (q, dy, side) => [q.x + side * 20, q.y + dy, q.z, -side, 0, 0];
  for (const side of [-1, 1]) {
    const hit = soldierHit(p, ...from(p, 1.2, side), 0);
    assert.ok(hit.body < 21, 'pecho del artillero');
    assert.ok(hit.body < vehicleHit(v, ...from(p, 1.2, side), 0).t, 'y no lo tapa la chapa');
  }
  // Con la forma real del vehículo: por el hueco de la ventanilla la bala llega al pecho; más abajo pega en la puerta.
  const low = from(driver.p, 0.9, -1),
    high = from(driver.p, 1.42, -1);
  assert.ok(vehicleHit(v, ...low, 0).t < soldierHit(driver.p, ...low, 0).body, 'la puerta para la bala');
  assert.ok(soldierHit(driver.p, ...high, 0).body < vehicleHit(v, ...high, 0).t, 'por la ventanilla pasa');
});

test('Cambiar de asiento: libres, ocupados por bots y en movimiento', () => {
  const { v, gunner, driver, step } = scene();
  step({ swap: true });
  assert.equal(gunner.p.seat, 2);
  assert.deepEqual(v.seats, [driver.p.id, null, gunner.p.id]);
  for (let i = 0; i < 15; i++) step();
  // El volante lo tiene una persona: salta ese lugar.
  step({ swap: true });
  assert.equal(gunner.p.seat, 1);
  for (let i = 0; i < 15; i++) step();
  // Con un bot al volante se cambian los lugares.
  driver.bot = { fake: true };
  step({ swap: true });
  for (let i = 0; i < 15; i++) step();
  step({ swap: true });
  assert.equal(gunner.p.seat, 0);
  assert.equal(driver.p.seat, 2);
  assert.deepEqual(v.seats, [gunner.p.id, null, driver.p.id]);
  for (let i = 0; i < 15; i++) step();
  // Lanzada no se puede soltar el volante.
  v.speed = 15;
  step({ swap: true, f: 1 });
  assert.equal(gunner.p.seat, 0);
  delete driver.bot;
});

test('Daña al 4×4 y al blindado liviano, pero no al pesado como un cañón', () => {
  const need = (id) => {
    const { m, v, step, foe } = scene();
    const t = m.vehicles[id];
    Object.assign(t, { x: v.x - 28, z: v.z, y: height(v.x - 28, v.z), yaw: Math.PI / 2, speed: 0 });
    Object.assign(foe.p, { x: 200, z: 180 });
    const full = t.hp;
    let n = 0;
    for (; n < 45; n++) {
      v.heat = 0;
      const s = hmgSight(v);
      step({ yaw: Math.atan2(s.x - t.x, s.z - t.z), pitch: Math.atan2(t.y + 0.85 - s.y, 28), fire: n > 15 });
    }
    return (full - t.hp) / full;
  };
  const jeep = need(2),
    light = need(7),
    heavy = need(5);
  assert.ok(jeep > 0.5, '4×4 ' + jeep);
  assert.ok(light > 0.02 && light < jeep, 'liviano ' + light);
  assert.ok(heavy < light, 'pesado ' + heavy);
});

test('Destruida baja a todos, y reaparece vacía, fría y con el arma al frente', () => {
  const { m, v, gunner, driver, foe, step } = scene();
  v.heat = 0.9;
  v.ty = 2;
  m.hurtVehicle(v, 9999, foe.p, 0, true);
  assert.equal(v.hp, 0);
  assert.ok(gunner.p.vehicle < 0 && driver.p.vehicle < 0);
  for (let i = 0; i < 30 * 60 && m.vehicles[v.id].hp <= 0; i++) step({ giveup: true });
  const w = m.vehicles[v.id];
  assert.equal(w.hp, kindOf(w).hp);
  assert.deepEqual(w.seats, [null, null, null]);
  assert.ok(!w.hot && !(w.heat > 0.01) && !w.ty, JSON.stringify([w.hot, w.heat, w.ty]));
});

test('Es más rápida que el 4×4 y más lenta que el cuatriciclo', () => {
  const top = (extra) => {
    const v = { x: 0, z: 0, y: 0, yaw: 0, speed: 0, steer: 0, hp: 400, team: 0, dents: [0, 0, 0, 0], seats: [], ...extra };
    let best = 0;
    for (let i = 0; i < 1500; i++) {
      Object.assign(v, { x: site.x, z: site.z, yaw: 0 });
      stepVehicle(v, { f: 1, s: 0 }, DT, []);
      best = Math.max(best, v.speed);
    }
    return best;
  };
  const jeep = top({ id: 0, kind: 0 }),
    truck = top({ id: 10, kind: 0, truck: true }),
    quad = top({ id: 8, kind: 0, quad: true });
  assert.ok(jeep < truck && truck < quad, [jeep, truck, quad].join(' '));
});
