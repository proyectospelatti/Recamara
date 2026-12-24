// El mapa grande ya armado: que se pueda jugar de punta a punta.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'istmo';
const { bases, points, vehicles, solids, library, height, depthAt, coast } = await import('../src/map.js');
const { clearVehicle, stepPlayer, stepVehicle, WADE, FORD } = await import('../src/shared.js');
const { findPath, carFree, blockedAt } = await import('../src/nav.js');
const { roadLines } = await import('../src/liberation/terreno.js');
const { newVehicle, Match } = await import('../src/match.js');
const { encodeState, decodeState } = await import('../src/codec.js');

test('es el istmo, con los dos bandos equipados igual', () => {
  assert.ok(coast);
  assert.equal(points.length, 13);
  const kinds = (t) => vehicles.filter((v) => v.team === t).map((v) => [v.kind, !!v.light, !!v.quad, !!v.truck].join()).sort().join(' ');
  assert.equal(kinds(0), kinds(1));
  assert.ok(library.length > 600);
});
test('cada vehículo aparece libre y en seco', () => {
  const all = vehicles.map((g, i) => newVehicle(g, i));
  for (const v of all.filter((q) => !q.absent)) assert.ok(depthAt(v.x, v.z) === 0 && clearVehicle(v, v.x, v.z, v.yaw, all), 'vehículo ' + v.id + ' en ' + v.x + ',' + v.z);
});
test('las rutas quedan libres para los vehículos', () => {
  for (const r of roadLines) {
    if (r.street) continue;
    const shut = r.line.filter(([x, z]) => {
      // Alcanza con que en el ancho de la calzada quede un paso.
      for (const o of [0, -1.8, 1.8, -3, 3]) for (const [a, b] of [[o, 0], [0, o]]) if (carFree(x + a, z + b)) return false;
      return true;
    });
    assert.equal(shut.length, 0, r.name + ' cortada en ' + JSON.stringify(shut.slice(0, 3).map((q) => q.map(Math.round))));
  }
});
test('desde cada base se llega a los trece sectores, a pie y en vehículo', () => {
  for (const mode of [0, 1]) bases.forEach((b, team) => {
    for (const p of points) {
      let x = b.x + (team ? -26 : 26), z = b.z, n = 0;
      while (Math.hypot(x - p.x, z - p.z) > p.r && n++ < 40) {
        const path = findPath(x, z, p.x, p.z, team, 26000, mode), end = path?.at(-1);
        assert.ok(end && Math.hypot(end.x - x, end.z - z) > 1, `${p.name}: sin camino desde ${x | 0},${z | 0} (modo ${mode})`);
        (x = end.x), (z = end.z);
      }
      assert.ok(n < 40, p.name + ' no se alcanza');
    }
  });
});
test('nadie se mete en agua honda: ni a pie ni manejando', () => {
  const m = new Match(), c = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Yo', 0, {}, 0), p = c.p;
  for (const [x, z, yaw] of [[-860, 60, Math.PI / 2], [-150, -330, -Math.PI / 2]]) {
    Object.assign(p, { x, z, y: height(x, z), vy: 0, yaw });
    for (let i = 0; i < 30 * 40; i++) stepPlayer(p, { f: 1, s: 0, yaw, pitch: 0, sprint: true, seq: i }, 1 / 30, []);
    assert.ok(depthAt(p.x, p.z) <= WADE + 0.05, 'a pie ' + depthAt(p.x, p.z));
    const v = { ...newVehicle(vehicles[0], 0), x, z, y: height(x, z), yaw };
    for (let i = 0; i < 30 * 20; i++) stepVehicle(v, { f: 1, s: 0 }, 1 / 30, []);
    assert.ok(depthAt(v.x, v.z) <= FORD + 0.05, 'vehículo ' + depthAt(v.x, v.z));
  }
});
test('se puede caminar por el muelle sobre el agua', () => {
  const pier = library.filter((o) => o.k === 'muelle_tramo' && o.x < -800 && Math.abs(o.z - 150) < 2).sort((a, b) => a.x - b.x)[1];
  const m = new Match(), p = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Yo', 0, {}, 0).p;
  Object.assign(p, { x: pier.x, z: pier.z, y: 1.2, vy: 0 });
  for (let i = 0; i < 60; i++) stepPlayer(p, { f: 1, s: 0, yaw: -Math.PI / 2, pitch: 0, seq: i }, 1 / 30, []);
  assert.ok(p.y > 1 && p.y < 1.4 && p.x > pier.x + 4, JSON.stringify([p.x - pier.x, p.y]));
});
test('la red manda bien las posiciones de los bordes del mapa', () => {
  const m = new Match(), c = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Yo', 0, {}, 0);
  m.tick();
  Object.assign(c.p, { x: -1010.4, z: 1008.7, y: 120.3 });
  const s = decodeState ? decodeState(encodeState(m.state ? m.state() : m.snapshot())) : null;
  if (s) assert.ok(Math.abs(s.players[0].x + 1010.4) < 0.04 && Math.abs(s.players[0].z - 1008.7) < 0.04);
});
