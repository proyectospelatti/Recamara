// Daño por caída y herramientas del panel de desarrollo sobre la partida local.
import test from 'node:test';
import assert from 'node:assert/strict';
import { height, bases, points, clear } from '../src/map.js';
import { fallDamage, devFly, garageKind } from '../src/shared.js';
import { Match } from '../src/match.js';
globalThis.window ??= { addEventListener() {} };
const { acts, sha } = await import('../src/dev.js');
const ws = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} });
function game() {
  const m = new Match(), c = m.join(ws(), 'Uno', 0, {}, 0);
  m.join(ws(), 'Dos', 0, {}, 1);
  m.practice = true;
  const run = (s) => { for (let i = 0; i < s * 30; i++) (c.lastInput = m.time), m.tick(); };
  run(0.1);
  let x = points[1].x, z = points[1].z;
  while (!clear(x, z, 3, 3)) x += 2;
  return { m, c, run, drop: (h) => { Object.assign(c.p, { x, z, y: height(x, z) + h, vy: 0, ground: false, hp: 100, protect: 0, wound: 0 }); c.gash = 0; run(2.5); return 100 - c.p.hp; } };
}
test('caer de poco no lastima; de más alto, cada vez más; de muy alto, mata', () => {
  const { c, drop } = game();
  assert.equal(drop(0.6), 0);
  assert.equal(drop(3), 0, 'la planta baja de una casa');
  const low = drop(5), high = drop(8);
  assert.ok(low >= 12 && low < 35, 'cinco metros: ' + low);
  assert.ok(high > 45 && high < 85, 'ocho metros: ' + high);
  drop(14);
  assert.equal(c.p.hp, 0);
  assert.equal(c.p.down, true);
  assert.equal(fallDamage(3.65), 0, 'un salto común');
});
test('sha propio igual al estándar', async () => {
  const { createHash } = await import('node:crypto');
  for (const s of ['', 'abc', 'ñandú '.repeat(30), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64)]) assert.equal(sha(s), createHash('sha256').update(s).digest('hex'));
});
test('panel: traer vehículo, viajar, volar, sectores y puntos', () => {
  const { m, c, run } = game(), g = { m, c };
  assert.equal(acts.bring(g, 'quad'), 'LISTO');
  const v = m.vehicles.find((q) => garageKind(q) === 'quad' && Math.hypot(q.x - c.p.x, q.z - c.p.z) < 18);
  assert.ok(v);
  acts.go(g, points[2].x, points[2].z);
  run(0.5);
  assert.ok(Math.hypot(c.p.x - points[2].x, c.p.z - points[2].z) < 16);
  acts.own(g, -1, 1);
  assert.ok(m.points.every((q) => q.owner === 1));
  acts.points(g, 0, 100);
  assert.ok(m.scores[0] >= 100);
  devFly.id = c.p.id;
  Object.assign(c.input, { f: 1, yaw: 0, pitch: 1 });
  const y = c.p.y;
  m.input(c, { seq: c.serial + 1, f: 1, s: 0, yaw: 0, pitch: 1.2 });
  m.tick();
  assert.ok(c.p.y > y);
  devFly.id = -1;
  c.god = true;
  m.kill(c, c.p, 0);
  assert.equal(c.p.hp, 100);
});
