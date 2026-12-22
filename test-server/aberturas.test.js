import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/match.js';
import { panes, doors, objects, solids, height, bounds, bases, points } from '../src/map.js';
import { crossed } from '../src/openings.js';
import { obstacleDistance } from '../src/collision.js';
import { findPath } from '../src/nav.js';
import { DT, stepPlayer } from '../src/shared.js';

const mock = () => ({ readyState: 1, bufferedAmount: 0, events: [], send(d) { if (typeof d === 'string') this.events.push(JSON.parse(d)); }, close() {} });
const match = () => {
  const m = new Match();
  m.practice = true;
  const a = m.join(mock(), 'Uno', 0, {}, 0),
    b = m.join(mock(), 'Dos', 0, {}, 1);
  m.phase = 'playing';
  a.p.protect = b.p.protect = 0;
  return { m, a, b };
};
const run = (m, c, s, input = {}) => {
  for (let i = 0; i < s * 30; i++) {
    m.input(c, { seq: (c.k = (c.k || 0) + 1), yaw: c.p.yaw, pitch: c.p.pitch, f: 0, s: 0, ...input });
    m.tick();
  }
};
const front = (d, dist) => ({ x: d.x + (d.along ? 0 : d.out * dist), z: d.z + (d.along ? d.out * dist : 0) });

test('Las puertas se abren y se cierran con F: cerradas frenan, tapan la vista y avisan al que entra tarde', () => {
  const { m, a } = match(),
    d = doors.find((q) => q.along && Math.abs(q.y - height(q.x, q.z + q.out * 2)) < 0.6 && obstacleDistance(q.x + 0.2, q.y + 1.4, q.z + q.out * 1.2, 0, 0, -q.out, 2) >= 2);
  const eye = d.y + 1.4,
    see = () => obstacleDistance(d.x + 0.2, eye, d.z + d.out * 1.2, 0, 0, -d.out, 2, 0, true) >= 2,
    yaw = Math.atan2(front(d, 1.2).x - d.x, front(d, 1.2).z - d.z);
  assert.ok(!see(), 'cerrada tapa la vista');
  assert.ok(obstacleDistance(d.x + 0.2, eye, d.z + d.out * 1.2, 0, 0, -d.out, 2) >= 2, 'una bala la atraviesa');
  Object.assign(a.p, front(d, 1.2), { y: d.y, vehicle: -1, yaw });
  run(m, a, 0.5);
  assert.ok(!d.solid.fallen, 'pasar cerca no la abre');
  const press = (extra) => (m.input(a, { seq: a.serial + 1, yaw, pitch: 0, f: 0, s: 0, ...extra }), m.tick());
  for (let i = 0; i < 20; i++) press({ f: 1 });
  assert.ok((a.p.z - d.z) * d.out > 0.2, 'cerrada no deja pasar');
  press({ swap: true });
  assert.ok(d.solid.fallen && see(), 'abierta');
  assert.ok(a.ws.events.some((e) => e.kind === 'door' && e.i === d.i && e.open));
  const late = m.join(mock(), 'Tarde', 0, {}, 1);
  assert.ok(late.ws.events.find((e) => e.t === 'welcome').open.includes(d.i));
  run(m, a, 3);
  assert.ok(d.solid.fallen, 'queda abierta');
  Object.assign(a.p, { x: d.x, z: d.z, y: d.y });
  press({ swap: true });
  assert.ok(d.solid.fallen, 'con alguien en el vano no se cierra');
  Object.assign(a.p, front(d, 1.2), { y: d.y });
  for (let i = 0; i < 12; i++) press({});
  press({ swap: true });
  assert.ok(!d.solid.fallen, 'se cierra');
});

test('Los vidrios se rompen con una bala, una granada o al saltar por la ventana, y vuelven en otra partida', () => {
  const { m, a } = match(),
    g = panes.find((q) => q.along && q.y - height(q.x, q.z + 2) < 2);
  assert.ok(crossed(g.x, g.y + 0.4, g.z + 5, 0, 0, -1, 20).includes(g));
  m.shatter(crossed(g.x, g.y + 0.4, g.z + 5, 0, 0, -1, 20), g.x, g.y, g.z + 5);
  assert.ok(g.broken && a.ws.events.some((e) => e.kind === 'glass' && e.i === g.i));
  assert.ok(!crossed(g.x, g.y + 0.4, g.z + 5, 0, 0, -1, 20).includes(g), 'roto no se vuelve a romper');
  const h = panes.find((q) => !q.broken);
  m.explode(h.x, h.y, h.z + 1, a.p.id, 0, 6, 100, 6, 0);
  assert.ok(h.broken);
  m.reset();
  assert.ok(panes.every((q) => !q.broken));
});

test('Se entra a cada casa por sus dos puertas', () => {
  const bad = [];
  for (const d of doors) d.solid.fallen = true; // abiertas
  for (const d of doors) {
    if (d.y > height(d.x, d.z) + 2) continue; // puertas de arriba
    const from = front(d, 1.6),
      p = { x: from.x, z: from.z, y: d.y + 0.05, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, team: 0, vehicle: -1, seat: -1, ground: true },
      to = front(d, -1.2);
    p.yaw = Math.atan2(-(to.x - p.x), -(to.z - p.z));
    const past = () => (d.along ? p.z - d.z : p.x - d.x) * d.out < -0.8;
    for (let i = 0; i < 45 && !past(); i++) stepPlayer(p, { f: 1, s: 0, yaw: p.yaw }, DT, []);
    if (!past()) bad.push([d.x, d.z, d.y - height(from.x, from.z)].map((v) => +v.toFixed(1)));
  }
  for (const d of doors) d.solid.fallen = false;
  assert.deepEqual(bad, [], 'puertas trabadas');
});

test('En las casas de dos pisos se sube caminando', () => {
  const two = objects.filter((o) => o.kind === 'villa' && o.floors === 2);
  if (!two.length) return;
  for (const o of two) {
    const sx = o.variant % 2 ? 1 : -1,
      p = { x: o.x + sx * (o.w / 2 - 0.86), z: o.z + o.d / 2 - 0.75, y: o.floorTop, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, team: 0, vehicle: -1, seat: -1, ground: true };
    for (let i = 0; i < 75; i++) stepPlayer(p, { f: 1, s: 0, yaw: 0 }, DT, []);
    assert.ok(Math.abs(p.y - (o.floorTop + 3)) < 0.2, 'llega arriba en ' + o.x + ',' + o.z + ': ' + (p.y - o.floorTop).toFixed(2));
  }
});

test('Hay camino de cada base a cada zona, a pie y en vehículo', () => {
  assert.ok(bounds.x >= 400 && bounds.z >= 280);
  for (const team of [0, 1])
    for (const pt of points)
      for (const mode of [0, 1, 2]) {
        const path = findPath(bases[team].x, team ? 6 : -6, pt.x, pt.z, team, undefined, mode),
          end = path?.at(-1);
        assert.ok(end && Math.hypot(end.x - pt.x, end.z - pt.z) < 14, `equipo ${team} a ${pt.name}, modo ${mode}`);
      }
});
