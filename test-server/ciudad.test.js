// Ciudad Ceniza: a pie, sin vehículos, y con cada casa y cada piso donde se puede entrar de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.C17_MAPA = 'ceniza';
const { bases, points, vehicles, solids, objects, rooms, city, mapId } = await import('../src/map.js');
const { stepPlayer } = await import('../src/shared.js');
const { findPath, blockedAt } = await import('../src/nav.js');
const { houses, stepIn } = await import('../src/refugio.js');
const { Match } = await import('../src/match.js');

const { abs } = Math;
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
test('los muebles respetan puertas, pasos y paredes', async () => {
  const { medida, planta, LIBRE } = await import('../src/acomodar.js'),
    { props, doors } = await import('../src/map.js'),
    { ciudad } = await import('../src/ciudad.js');
  // Lo que no entra en ningún lado se saca: que no sea la salida fácil.
  assert.ok(ciudad.quejas.length < 8, 'no entraron: ' + ciudad.quejas.join(', '));
  const mal = [];
  const cosas = props.filter((p) => medida(p.k) && !LIBRE.has(p.k) && rooms.some((r) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && p.y > r.y0 - 0.2 && p.y < r.y1));
  for (const p of cosas) {
    const r = planta(medida(p.k), p.x, p.z, p.yaw, p.s ?? 1);
    for (const d of doors) {
      const [w, h] = d.along ? [d.w / 2 - 0.25, 0.5] : [0.5, d.w / 2 - 0.25];
      if (abs(d.y - p.y) < 1 && r[0] < d.x + w && r[1] > d.x - w && r[2] < d.z + h && r[3] > d.z - h) mal.push(`${p.k} tapa una puerta en ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    }
    if (p.k === 'inodoro' || p.k === 'lavabo' || p.k === 'heladera' || p.k === 'ropero') {
      const e = 0.07 - medida(p.k)[2], x = p.x - Math.sin(p.yaw) * e, z = p.z - Math.cos(p.yaw) * e;
      if (!solids.some((s) => s.kind === 'housewall' && abs(s.x - x) < s.w / 2 + 0.02 && abs(s.z - z) < s.d / 2 + 0.02 && s.y < p.y + 0.6 && s.y + s.h > p.y + 0.6)) mal.push(`${p.k} sin pared atrás en ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    }
  }
  assert.deepEqual(mal, []);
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
