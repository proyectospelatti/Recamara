// Suministros del istmo: barcos, camión, depósitos y reaparición adelantada.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'istmo';
const { points, bases, docks, depots, piers, vehicles, height } = await import('../src/map.js');
const { isCargo, isTruck, isQuad, lightArmor, seatCount, kindOf, zoneRadius } = await import('../src/shared.js');
const { Match, newVehicle } = await import('../src/match.js');
const { SUPPLY, shipAt } = await import('../src/liberation/suministros.js');
const { encodeState, decodeState } = await import('../src/codec.js');
const { clearVehicle } = await import('../src/shared.js');
const ws = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
function game() {
  const m = new Match(),
    c = m.join(ws(), 'Uno', 0, {}, 0),
    r = m.join(ws(), 'Dos', 0, {}, 1);
  m.practice = true;
  const run = (s, f) => { for (let i = 0; i < s * 30; i++) (c.lastInput = r.lastInput = m.time), f?.(), m.tick(); };
  run(0.1);
  return { m, c, r, run };
}
const board = (m, c, v) => (Object.assign(c.p, { vehicle: v.id, seat: 0, trip: 0 }), (v.seats[0] = c.p.id));

test('el tipo de cada vehículo se reconoce solo por su número, como llega por la red', () => {
  vehicles.forEach((g, id) => {
    const v = { id, kind: g.kind };
    assert.deepEqual([isCargo(v), isTruck(v), isQuad(v), lightArmor(v)], [!!g.cargo, !!g.truck, !!g.quad, !!g.light], 'vehículo ' + id);
  });
  assert.equal(vehicles.filter((v) => v.cargo && !v.extra).length, 4);
  assert.equal(seatCount({ id: vehicles.findIndex((v) => v.cargo), kind: 0 }), 2);
});
test('los barcos traen lo mismo a los dos puertos', () => {
  const { m, run } = game();
  run(SUPPLY.every + 2);
  assert.deepEqual(m.port, [SUPPLY.start + SUPPLY.ship, SUPPLY.start + SUPPLY.ship]);
  assert.equal(shipAt(SUPPLY.dock).d, 0);
  assert.equal(shipAt(SUPPLY.every - 1), null);
});
test('un camión carga en el puerto, descarga en un sector propio y suma puntos; en uno ajeno no', () => {
  const { m, c, run } = game(),
    v = m.vehicles.find((q) => q.cargo && q.team === 0);
  run(2);
  assert.ok(!v.load, 'sin chofer no carga');
  board(m, c, v);
  run(SUPPLY.truck / SUPPLY.rate + 1);
  assert.equal(Math.round(v.load), SUPPLY.truck);
  assert.equal(Math.round(m.port[0]), SUPPLY.start - SUPPLY.truck);
  Object.assign(v, { x: points[2].x + 20, z: points[2].z, y: height(points[2].x + 20, points[2].z) });
  m.points[2].owner = 1;
  run(1);
  assert.equal(Math.round(v.load), SUPPLY.truck, 'en un sector rival no descarga');
  Object.assign(m.points[2], { owner: 0, progress: -1 });
  const score = m.scores[0];
  run(SUPPLY.truck / SUPPLY.rate + 1);
  assert.equal(v.load, 0);
  assert.equal(Math.round(m.points[2].supply), SUPPLY.truck);
  assert.ok(m.scores[0] >= score + SUPPLY.points);
});
test('se reaparece en el sector elegido, gastando suministros; sin suministros, en la base', () => {
  const { m, c, run } = game(),
    die = () => (m.kill(c, m.clients.get(c.p.id), 0), (c.p.respawn = 1 / 30), run(0.2)),
    d = (at) => Math.hypot(c.p.x - at.x, c.p.z - at.z);
  Object.assign(m.points[8], { owner: 0, progress: -1, supply: SUPPLY.spawn * 1.5 });
  m.setSpawn(c, 8);
  die();
  assert.ok(c.p.hp > 0 && d(points[8]) <= zoneRadius(points[8]), 'en el sector');
  assert.equal(m.points[8].supply, SUPPLY.spawn * 0.5);
  die();
  assert.ok(d(bases[0]) < 12, 'sin suministros, en la base');
  Object.assign(m.points[8], { owner: 1, supply: 300 });
  die();
  assert.ok(d(bases[0]) < 12, 'en un sector rival no');
  for (const bad of [99, -5, 1.5, 'x', null]) m.setSpawn(c, bad);
  assert.equal(c.spawnAt, 8);
});
test('el que captura se queda con todo el depósito', () => {
  const { m, c, r, run } = game();
  Object.assign(m.points[8], { owner: 0, progress: -0.2, supply: 200 });
  Object.assign(r.p, { x: points[8].x, z: points[8].z, y: height(points[8].x, points[8].z) });
  run(25, () => (r.p.hp = 100));
  assert.equal(m.points[8].owner, 1);
  assert.equal(m.points[8].supply, 200);
});
test('suministros, reloj y carga viajan por la red', () => {
  const { m } = game(),
    v = m.vehicles.find((q) => q.cargo);
  Object.assign(v, { load: 37.4, busy: 1 }), (m.points[5].supply = 123.4), (m.port = [812, 455]), (m.seaTime = 71.25);
  const s = decodeState(encodeState(m.state()));
  assert.deepEqual([s.port, s.points[5].supply, s.vehicles[v.id].load, s.vehicles[v.id].busy], [[812, 455], 123.4, 38, 1]);
  assert.ok(Math.abs(s.seaTime - 71.25) < 0.02);
});
test('cada sector tiene su depósito con tres pallets y cada bando su muelle, y el camión entra a cargar', () => {
  assert.equal(depots.length, points.length);
  for (const [i, d] of depots.entries()) assert.ok(d.pile.length === 3 && Math.hypot(d.x - points[i].x, d.z - points[i].z) < 48, points[i].name);
  assert.equal(piers.length, 2);
  for (const id of vehicles.keys()) if (vehicles[id].cargo && !vehicles[id].extra) assert.ok(clearVehicle(newVehicle(vehicles[id], id), docks[vehicles[id].team].x + (vehicles[id].team ? -9 : 9), docks[vehicles[id].team].z, vehicles[id].yaw, []));
});

test('con el mapa abierto se espera la orden de salir; sin tocar nada, a los 45 segundos sale igual', () => {
  const { m, c, r, run } = game();
  m.points[0].owner = 0;
  m.points[0].supply = 50;
  m.kill(c, r, 0);
  m.setSpawn(c, 0, { hold: true });
  run(24);
  assert.equal(c.p.hp, 0);
  m.setSpawn(c, 0, { go: true });
  run(0.2);
  assert.ok(c.p.hp > 0 && Math.hypot(c.p.x - points[0].x, c.p.z - points[0].z) < zoneRadius(points[0]));
  assert.equal(m.points[0].supply, 50 - SUPPLY.spawn);
  m.kill(c, r, 0);
  m.setSpawn(c, -1, { hold: true });
  run(60);
  assert.equal(c.p.hp, 0);
  run(8);
  assert.ok(c.p.hp > 0);
  // Una versión vieja, que no avisa, vuelve sola como siempre.
  m.kill(c, r, 0);
  run(21);
  assert.ok(c.p.hp > 0);
});
test('herido, DESPLEGAR lo saca a los pocos segundos en lugar de esperar a desangrarse', () => {
  const { m, c, r, run } = game();
  m.kill(c, r, 0);
  m.setSpawn(c, -1, { hold: true });
  run(1);
  m.setSpawn(c, -1, { go: true });
  run(6);
  assert.ok(c.p.hp > 0);
});
