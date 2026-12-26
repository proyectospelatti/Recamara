// Ciudad Ceniza: a pie, sin vehículos, y con cada casa y cada piso donde se puede entrar de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'ceniza';
const { bases, points, vehicles, solids, objects, rooms, city, mapId } = await import('../src/map.js');
const { stepPlayer } = await import('../src/shared.js');
const { findPath, blockedAt } = await import('../src/nav.js');
const { houses, stepIn } = await import('../src/refugio.js');
const { Match } = await import('../src/match.js');

test('es la ciudad y no hay vehículos', () => {
  assert.equal(mapId, 'ceniza');
  assert.ok(city);
  assert.equal(vehicles.length, 0);
  assert.equal(points.length, 3);
  assert.ok(rooms.length > 90);
  for (const s of solids) assert.ok([s.x, s.y, s.z, s.w, s.h, s.d].every(Number.isFinite) && s.w > 0 && s.h > 0 && s.d > 0);
});
test('los dos bandos llegan caminando a las tres posiciones', () => {
  for (const t of [0, 1])
    for (const q of points) {
      const e = findPath(bases[t].x, bases[t].z, q.x, q.z, t, 20000, 0)?.at(-1);
      assert.ok(e && Math.hypot(e.x - q.x, e.z - q.z) < 6, `${t} ${q.name}`);
    }
});
test('todas las escaleras se suben y se bajan', () => {
  let n = 0;
  for (const o of objects)
    for (const e of o.subidas || []) {
      n++;
      const yaw = Math.atan2(-e.dx, -e.dz),
        p = { x: e.x, z: e.z, y: e.y, vy: 0, vx: 0, vz: 0, hp: 100, vehicle: -1, ground: true, yaw },
        va = (y, pasos, fin) => {
          for (let i = 0; i < pasos && !fin?.(); i++) stepPlayer(p, { f: 1, s: 0, yaw: y, pitch: 0 }, 1 / 30, []);
        };
      va(yaw, 130, () => p.y > e.y + e.sube - 0.05);
      assert.ok(p.y > e.y + e.sube - 0.1, `no sube: ${o.x}, ${o.z}`);
      va(yaw, 12), va(yaw + Math.PI, 110);
      assert.ok(p.y < e.y + 0.6, `no baja: ${o.x}, ${o.z}`);
    }
  assert.ok(n >= 20);
});
test('las puertas están libres y las casas se cruzan', () => {
  assert.ok(houses.length > 20);
  for (const h of houses) {
    for (const d of h.doors) assert.ok(!blockedAt(d.ox, d.oz, false), `puerta tapada: ${h.x}, ${h.z}`);
    for (const b of h.doors.slice(1)) assert.ok(stepIn(h, h.doors[0].ox, h.doors[0].oz, b.ox, b.oz), `no se cruza: ${h.x}, ${h.z}`);
  }
});
test('se juega 16 contra 16 solo a pie', () => {
  const m = new Match();
  m.setRoom({ n: 16, level: 1, together: false });
  const c = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'Yo', 0, {}, 0);
  let lejos = 0, disputa = false;
  for (let i = 0; i < 30 * 45; i++) {
    m.tick();
    if (i % 90) continue;
    for (const q of m.clients.values()) {
      const p = q.p || q;
      assert.ok(p.vehicle < 0 && Number.isFinite(p.x + p.y + p.z));
      if (p !== c.p && Math.abs(p.x) < 60) lejos++;
    }
    disputa ||= m.points.some((p) => Math.abs(p.progress) > 0);
  }
  assert.equal(m.clients.size, 32);
  assert.ok(lejos > 40, 'los bots salen de la base: ' + lejos);
  assert.ok(disputa, 'disputan las posiciones');
});
