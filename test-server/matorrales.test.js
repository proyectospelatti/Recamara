import test from 'node:test';
import assert from 'node:assert/strict';
import { bushes, leavesBetween, bushAt, leavesOnRay } from '../src/matorrales.js';
import { solids, bases, points, roadDistance } from '../src/map.js';
import { Match } from '../src/match.js';

test('Hay matorrales de sobra, fuera de los caminos, las bases y las paredes', () => {
  assert.ok(bushes.length > 400, 'son ' + bushes.length);
  for (const b of bushes) {
    assert.ok(roadDistance(b.x, b.z) > 2.6, 'en el camino');
    assert.ok(!bases.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 27), 'en la base');
    assert.ok(!solids.some((s) => s.kind !== 'tree' && Math.abs(s.x - b.x) < s.w / 2 && Math.abs(s.z - b.z) < s.d / 2), 'adentro de algo');
  }
  for (const p of points) assert.ok(bushes.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < 70).length >= 6, 'cerca de ' + p.name);
});
test('Metido en la mata no se lo ve de afuera, pero él ve para afuera', () => {
  const b = bushes.find((q) => q.r > 1.2 && q.h > 1.7);
  const out = leavesBetween(b.x + 30, b.y + 1.6, b.z, b.x, b.y + 1, b.z);
  assert.ok(out > 0.7, 'tapa ' + out);
  assert.equal(bushAt(b.x, b.z), b);
  // La propia mata no le tapa la vista al que está adentro (otra que haya en el medio, sí).
  const alone = bushes.find((q) => q.r > 1.1 && !bushes.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 14));
  if (alone) assert.equal(leavesBetween(alone.x, alone.y + 1.2, alone.z, alone.x + 9, alone.y + 1.2, alone.z), 0);
  assert.ok(leavesOnRay(b.x + 20, b.y + 0.8, b.z, b.x - 20, b.y + 0.8, b.z).length > 0);
});
test('Los bots no descubren al que está agachado en un matorral, salvo muy cerca o si dispara', () => {
  const m = new Match(),
    a = m.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }, 'A', 0, { role: 0, primary: 0, secondary: 3 }, 0);
  m.addBots({ allies: 0, enemies: 1, level: 1 }, a);
  const b = bushes.filter((q) => q.r > 1.2 && q.h > 1.7).find((q) => { const p = { x: q.x + 12, y: q.y, z: q.z }; return m.bots.visible(p.x, p.y + 1.6, p.z, q.x, q.y + 1, q.z, 12); });
  assert.ok(b);
  const bot = { x: b.x + 12, y: b.y, z: b.z, id: 90, vehicle: -1 },
    hid = { x: b.x, y: b.y, z: b.z, id: 91, vehicle: -1, crouch: true };
  assert.equal(m.bots.sees(bot, b.y + 1.6, hid), null);
  assert.ok(m.bots.sees(bot, b.y + 1.6, hid, true), 'el fogonazo lo delata');
  assert.ok(m.bots.sees({ ...bot, x: b.x + 3 }, b.y + 1.6, hid), 'a tres metros lo ve');
});
